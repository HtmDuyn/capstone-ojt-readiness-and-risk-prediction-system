import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { enumValue,inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { assertOjtPathway } from '../../academic/calendar/pathway.service';
import { recordOjt202InProgress } from '../../academic/ojt-enrollment/ojt-course-enrollment.service';
import { record } from '../../ojt-catalog/catalog-record.service';
import { staff } from '../../ojt-catalog/staff.policy';
import { notifyCoordination } from '../../ojt-coordination/coordination-notification.repository';
import type { Row } from "../../ojt-registration/windows/window.types";
import { expireRecruitmentResponses } from '../../recruitment/windows/round-policy';
import { requireStudentAdmission } from '../../student-portal/admission.service';
import { audit } from '../../system/audit.repository';
import { coordinationCompanies } from './placement-slots';
import { bulkCoordinationBlockedReason,coordinationAvailability,isPendingCoordination } from './placement.policy';
import { findAvailableCompanyPosition,findLatestPlacementApplication,findPlacementApplicationProgress,findPlacementBoard,findPlacementContext,findPlacementDashboardSummary,findPlacementSemester,hasExistingStudentPlacement,insertPlacementCoordination,insertPlacementRegistration,lockLatestStudentCoordination,lockPlacementStudent,lockStudentRegistration,placementSchemaReady,supersedeCoordination,withdrawPlacementApplication } from './placement.repository';

export async function requirePlacementSchema(c:PoolClient){
 const ready=await placementSchemaReady(c);
 if(!ready)throw invalid('Database chưa đồng bộ schema OJT placement. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.',503,'PLACEMENT_MIGRATION_REQUIRED');
}

export async function placementContext(c:PoolClient,semesterId:number){
 return findPlacementContext(c,semesterId);
}

export async function placementBoard(params:Row,actor:Actor){
 staff(actor);const semesterId=positiveId(params.ojtSemesterId,'ojtSemesterId');
 return readTransaction(async c=>{
  await requirePlacementSchema(c);
  const context=await placementContext(c,semesterId);
  const {items,positions,confirmedCounts}=await findPlacementBoard(c,semesterId);
  const students=items.map(student=>({...student,...coordinationAvailability(student,context)}));
  return {canCoordinate:students.some(student=>student.canCoordinate),summaryReady:context.roundCount>0&&context.unfinished===0,context,companies:coordinationCompanies(positions,confirmedCounts),positions,items:students};
 });
}

/** Dashboard projection: aggregate roster and company totals without loading the full placement board. */
export async function placementDashboardSummary(params:Row,actor:Actor){
 staff(actor);const semesterId=positiveId(params.ojtSemesterId,'ojtSemesterId');
 return readTransaction(async c=>{
  await requirePlacementSchema(c);
  const {roster,companies}=await findPlacementDashboardSummary(c,semesterId);
  const counts=roster.rows[0]??{handedOff:0,assigned:0,waiting:0,rejected:0};
  const handedOff=Number(counts.handedOff),assigned=Number(counts.assigned),waiting=Number(counts.waiting),rejected=Number(counts.rejected);
  return {stats:{handedOff,assigned,waiting,rejected,acceptanceRate:handedOff?Math.round(assigned/handedOff*1000)/10:0},companies:companies.rows};
 });
}

type PlacementDestination = { companyId: number; positionId: null } | { companyId: null; positionId: number };

async function placementWriteScope(c: PoolClient, semesterId: number) {
  await requirePlacementSchema(c);
  const term = (await findPlacementSemester(c, [semesterId])).rows[0];
  if (!term) throw invalid('Không tìm thấy kỳ OJT.', 404);
  if (['CLOSED', 'ARCHIVED'].includes(term.Status)) {
    throw invalid('Kỳ OJT đã đóng; chỉ có thể xem hồ sơ.', 409, 'OJT_SEMESTER_CLOSED');
  }
  return { semesterId, termStatus: term.Status, context: await placementContext(c, semesterId) };
}

async function placeStudent(c: PoolClient, actor: Actor, studentId: number, destination: PlacementDestination,
  scope: Awaited<ReturnType<typeof placementWriteScope>>, source: string, reason: string) {
  const { semesterId, termStatus, context } = scope;
  const { companyId } = destination;
  const student = (await lockPlacementStudent(c, [studentId])).rows[0];
  if (!student) throw invalid('Sinh viên không còn hoạt động.', 409);
  const admission = await requireStudentAdmission(c, studentId, semesterId);
  const activeCoordination = source === 'QHDN_COORDINATION' && ['ACTIVE', 'OPEN'].includes(termStatus);
  if (!activeCoordination) await assertOjtPathway(c, studentId, semesterId);
  if ((await hasExistingStudentPlacement(c, [studentId, semesterId])).rowCount) {
    throw invalid('Sinh viên đã có nơi thực tập trong kỳ này.', 409, 'ASSIGNMENT_EXISTS');
  }
  let registration = (await lockStudentRegistration(c, [studentId, semesterId])).rows[0];
  let previous = registration && (await lockLatestStudentCoordination(c, [registration.RegistrationID])).rows[0];
  let pending = isPendingCoordination(previous?.Decision);
  if (pending && previous.Source?.startsWith('QHDN_')) {
    const sameDestination = companyId === null ? previous.PositionID === destination.positionId : previous.EnterpriseID === companyId;
    if (sameDestination && previous.Source === source && previous.CoordinationReason === reason) return { ...previous, replayed: true };
    if (companyId === null) throw invalid('Sinh viên đang chờ doanh nghiệp phản hồi điều phối trước.', 409, 'COORDINATION_PENDING');
  }

  const application = context.hasOpenRecruitmentRound && !previous?.Decision
    ? await findLatestPlacementApplication(c, studentId, semesterId, previous?.ApplicationID) : undefined;
  const progress = companyId !== null || context.hasOpenRecruitmentRound
    ? await findPlacementApplicationProgress(c, studentId, semesterId, companyId !== null) : undefined;
  const state = { decision: previous?.Decision, source: previous?.Source, rejectionFromDeadline: previous?.rejectionFromDeadline,
    ...application, hasPendingJobApplication: progress?.pending };
  const blockedReason = companyId !== null
    ? bulkCoordinationBlockedReason({ ...state, linkedApplicationId: previous?.ApplicationID, isFreshEligible: true }, context)
    : coordinationAvailability({ ...state,
      isFreshEligible: source === 'QHDN_COORDINATION' && (activeCoordination || admission.source === 'SAVED_ELIGIBILITY')
        && admission.status === 'ELIGIBLE' && !admission.isStale,
    }, context).coordinationBlockedReason;
  if (blockedReason) throw invalid(blockedReason, 409, 'COORDINATION_NOT_READY');

  let positionId: number;
  let enterpriseId: number;
  if (companyId !== null) {
    // Truy vấn này kiểm tra và khóa cả vị trí lẫn doanh nghiệp. Mỗi hồ sơ chọn lại vị trí theo slot hiện tại.
    const position = (await findAvailableCompanyPosition(c, [companyId, semesterId])).rows[0];
    if (!position) throw invalid('Doanh nghiệp chưa có dữ liệu tiếp nhận khả dụng trong kỳ OJT này.', 409, 'COORDINATION_COMPANY_UNAVAILABLE');
    positionId = position.id;
    enterpriseId = companyId;
  } else {
    positionId = destination.positionId;
    const position = await record(c, 'positions', positionId);
    enterpriseId = position.EnterpriseID;
    const company = await record(c, 'companies', enterpriseId);
    if (position.OJTSemesterID !== semesterId || position.DeletedAt || position.ArchivedAt ||
        position.Status === 'ARCHIVED' || company.Status !== 'ACTIVE' || company.DeletedAt) {
      throw invalid('Vị trí hoặc doanh nghiệp không phù hợp với kỳ OJT.', 409);
    }
  }

  if (progress?.expired) {
    await expireRecruitmentResponses(c);
    previous = registration && (await lockLatestStudentCoordination(c, [registration.RegistrationID])).rows[0];
    pending = isPendingCoordination(previous?.Decision);
  }
  if (!registration) {
    const snapshot = activeCoordination ? { activeQhdnCoordination: true } : null;
    registration = (await insertPlacementRegistration(c, [studentId, semesterId, student.ProgramID, actor.userId, snapshot])).rows[0];
  }
  await recordOjt202InProgress(c, studentId, semesterId, actor.userId);
  if (pending) {
    await supersedeCoordination(c, [previous.CoordinationID]);
    await audit(c, actor.userId, 'StudentEnterpriseCoordination', previous.CoordinationID, 'SUPERSEDE_FOR_COORDINATION', previous, { reason }, reason);
    if (companyId === null && previous.ApplicationID) {
      await withdrawPlacementApplication(c, [previous.ApplicationID, reason, actor.userId]);
    }
  }
  const row = (await insertPlacementCoordination(c, [registration.RegistrationID, semesterId, enterpriseId, positionId,
    actor.userId, previous?.CoordinationID ?? null, source, reason])).rows[0];
  await audit(c, actor.userId, 'StudentEnterpriseCoordination', row.CoordinationID, 'QHDN_SUPPLEMENT', null, row, reason);
  return row;
}

export async function supplementPlacement(body: unknown, actor: Actor) {
  staff(actor);
  const input = inputObject(body, ['studentId', 'ojtSemesterId', 'positionId', 'companyId', 'source', 'reason']);
  const studentId = positiveId(input.studentId, 'studentId');
  const semesterId = positiveId(input.ojtSemesterId, 'ojtSemesterId');
  if ((input.companyId === undefined) === (input.positionId === undefined)) throw invalid('Chọn một doanh nghiệp hoặc một vị trí tiếp nhận.');
  const destination: PlacementDestination = input.companyId === undefined
    ? { companyId: null, positionId: positiveId(input.positionId, 'positionId') }
    : { companyId: positiveId(input.companyId, 'companyId'), positionId: null };
  const source = enumValue(input.source, ['QHDN_APPLICATION', 'QHDN_COORDINATION'], 'source');
  const reason = requiredText(input.reason, 'reason', 2000);
  return academicTransaction(async c => {
    const row = await placeStudent(c, actor, studentId, destination, await placementWriteScope(c, semesterId), source, reason);
    if (!row.replayed) await notifyCoordination(c, [row.CoordinationID], 'COORDINATED');
    return row;
  });
}

const placementBatchLimit = 10;
type PlacementBatchItem = { studentId: number; success: true } | { studentId: number; success: false; message: string };

export async function supplementPlacements(body: unknown, actor: Actor) {
  staff(actor);
  const input = inputObject(body, ['studentIds', 'ojtSemesterId', 'companyId', 'reason']);
  if (!Array.isArray(input.studentIds) || input.studentIds.length < 1 || input.studentIds.length > placementBatchLimit) {
    throw invalid(`Mỗi lượt gửi từ 1 đến ${placementBatchLimit} sinh viên.`);
  }
  const studentIds = [...new Set(input.studentIds.map(id => positiveId(id, 'studentIds')))];
  const semesterId = positiveId(input.ojtSemesterId, 'ojtSemesterId');
  const destination = { companyId: positiveId(input.companyId, 'companyId'), positionId: null };
  const reason = requiredText(input.reason, 'reason', 2000);

  return academicTransaction(async c => {
    // Kiểm tra schema, học kỳ và lịch tuyển dụng một lần cho cả nhóm dưới cùng khóa học vụ.
    const scope = await placementWriteScope(c, semesterId);
    const items: PlacementBatchItem[] = [];
    const notificationIds: number[] = [];
    for (const studentId of studentIds) {
      // Điểm lưu giúp hoàn tác riêng hồ sơ lỗi nghiệp vụ và giữ các hồ sơ gửi được.
      await c.query('SAVEPOINT placement_item');
      try {
        const row = await academicTransaction(client => placeStudent(client, actor, studentId, destination, scope, 'QHDN_COORDINATION', reason), c);
        if (!row.replayed) notificationIds.push(row.CoordinationID);
        items.push({ studentId, success: true });
      } catch (error) {
        const status = (error as { statusCode?: number } | null)?.statusCode;
        if (!(error instanceof Error) || !status || status < 400 || status >= 500) throw error;
        await c.query('ROLLBACK TO SAVEPOINT placement_item');
        items.push({ studentId, success: false, message: error.message });
      }
      await c.query('RELEASE SAVEPOINT placement_item');
    }
    await notifyCoordination(c, notificationIds, 'COORDINATED');
    return { items };
  });
}
