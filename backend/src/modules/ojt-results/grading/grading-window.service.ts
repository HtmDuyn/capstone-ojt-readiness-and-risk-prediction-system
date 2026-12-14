import type { PoolClient } from 'pg';
import { query } from '../../../config/database';
import { readTransaction } from '../../../database/read-transaction';
import { writeTransaction } from '../../../database/write-transaction';
import type { Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject, positiveId, requiredText } from '../../../shared/validation/primitives';
import { academicPeriodStatusSql } from '../../academic/calendar/period-status';
import { ensureOjtSemesterForPeriod } from '../../academic/calendar/ojt-semester-link';
import { timestamp } from '../../combo-registration/combo.validation';
import { staff } from '../../ojt-catalog/staff.policy';
import { gradingProgressSql } from '../../qhdn/reports/report.repository';
import { audit } from '../../system/audit.repository';
import { gradingCloseSql } from './grading-deadline.sql';

const calendarLock = { advisoryLock: 'academic-calendar' };

const assignmentFrom = `
  FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING ("CoordinationID")
  JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"`;
const assignmentFilter = `
  WHERE COALESCE(a."OfficialOJTSemesterID",r."OJTSemesterID")=$1
    AND UPPER(a."Status") NOT IN ('CANCELLED','CANCELED')`;
const assignmentScope = assignmentFrom + assignmentFilter;

async function semester(c: PoolClient, id: number) {
  const { rows: [row] } = await c.query(`
    SELECT term."StartDate"::text AS "StartDate", term."EndDate"::text AS "EndDate",
      (${academicPeriodStatusSql('period')}) AS status
    FROM "OJTSemesters" term JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
    WHERE term."OJTSemesterID"=$1 AND period."Kind"='SEMESTER'`, [id]);
  if (!row) throw invalid('Không tìm thấy kỳ OJT chính thức.', 404, 'OJT_SEMESTER_NOT_FOUND');
  return row;
}

const windowConfigFields = `${gradingCloseSql('w."ClosesAt"', 'term."EndDate"')} AS "closesAt",
      COALESCE((SELECT jsonb_object_agg(x."EnterpriseID",${gradingCloseSql('x."ClosesAt"', 'term."EndDate"')})
        FROM "OJTGradingExtensions" x WHERE x."OJTSemesterID"=w."OJTSemesterID"),'{}'::jsonb) AS extensions`;

async function windowConfig(c: PoolClient, id: number) {
  const { rows: [row] } = await c.query(`
    SELECT ${windowConfigFields}
    FROM "OJTGradingWindows" w JOIN "OJTSemesters" term USING ("OJTSemesterID") WHERE w."OJTSemesterID"=$1`, [id]);
  return row ?? { closesAt: null, extensions: {} };
}

const activeCoordinationSql = `
    SELECT 1 ${assignmentScope}
    AND EXISTS (SELECT 1 FROM "OJTSemesters" source JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
      WHERE source."OJTSemesterID"=r."OJTSemesterID" AND (${academicPeriodStatusSql('period')})='ACTIVE')
    UNION ALL
    SELECT 1 FROM "RecruitmentWindows" round JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
    WHERE round."OfficialOJTSemesterID"=$1 AND round."Status"='OPEN'
      AND (${academicPeriodStatusSql('period')})='ACTIVE'
    UNION ALL
    SELECT 1 FROM "OJTRegistrationWindows" intake JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
    WHERE intake."OfficialOJTSemesterID"=$1 AND intake."Status"='OPEN'
      AND (${academicPeriodStatusSql('period')})='ACTIVE'
  `;

async function canConfigure(c: PoolClient, id: number, status: string) {
  if (status === 'ACTIVE') return true;
  if (status === 'ARCHIVED') return false;
  const { rows: [row] } = await c.query<{ allowed: boolean }>(
    `SELECT EXISTS (${activeCoordinationSql}) AS allowed`, [id],
  );
  return row.allowed;
}

export async function gradingTargets(actor: Actor) {
  staff(actor);
  return (await query<{ periodId: number; semesterId: number }>(`
    WITH active_periods AS (
      SELECT p."AcademicPeriodID", p."StartDate", p."EndDate", term."OJTSemesterID"
      FROM "AcademicPeriods" p LEFT JOIN "OJTSemesters" term USING ("AcademicPeriodID")
      WHERE p."Kind"='SEMESTER' AND (${academicPeriodStatusSql('p')})='ACTIVE'
    )
    SELECT p."AcademicPeriodID" AS "periodId", round."OfficialOJTSemesterID" AS "semesterId"
    FROM active_periods p JOIN "RecruitmentWindows" round
      ON (round."StartsAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN p."StartDate" AND p."EndDate"
    WHERE round."Status"='OPEN' AND round."OfficialOJTSemesterID" IS NOT NULL
    UNION
    SELECT p."AcademicPeriodID", COALESCE(round."OfficialOJTSemesterID", intake."OfficialOJTSemesterID")
    FROM active_periods p JOIN "OJTRegistrationWindows" intake USING ("OJTSemesterID")
    LEFT JOIN "RecruitmentWindows" round ON round."WindowID"=intake."RecruitmentRoundID"
    WHERE intake."Status"='OPEN'
      AND COALESCE(round."OfficialOJTSemesterID", intake."OfficialOJTSemesterID") IS NOT NULL
  `)).rows;
}

async function readGradingWindow(c: PoolClient, id: number) {
  const term = await semester(c, id);
  return { ...await windowConfig(c, id), canConfigure: await canConfigure(c, id, term.status) };
}

export async function gradingWindow(id: number, actor: Actor) {
  staff(actor);
  return readTransaction(c => readGradingWindow(c, id));
}

export async function gradingOverview(id: number, actor: Actor) {
  staff(actor);
  const { rows: [row] } = await query(`
    SELECT ${windowConfigFields},
      CASE (${academicPeriodStatusSql('period')})
        WHEN 'ACTIVE' THEN true
        WHEN 'ARCHIVED' THEN false
        ELSE EXISTS (${activeCoordinationSql})
      END AS "canConfigure",
      (SELECT COALESCE(jsonb_agg(progress ORDER BY progress."companyId"), '[]'::jsonb)
        FROM (${gradingProgressSql}) progress) AS companies
    FROM "OJTSemesters" term JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
    LEFT JOIN "OJTGradingWindows" w ON w."OJTSemesterID"=term."OJTSemesterID"
    WHERE term."OJTSemesterID"=$1 AND period."Kind"='SEMESTER'`, [id, null]);
  if (!row) throw invalid('Không tìm thấy kỳ OJT chính thức.', 404, 'OJT_SEMESTER_NOT_FOUND');
  const { companies, ...window } = row;
  return { window, companies };
}

export async function saveGradingWindow(id: number, body: unknown, actor: Actor) {
  staff(actor);
  const input = inputObject(body, ['closesAt']);
  const closesAt = closingMinute(input.closesAt);
  return writeTransaction(async c => {
    const term = await semester(c, id);
    if (!await canConfigure(c, id, term.status))
      throw invalid('Chỉ thiết lập hạn khi kỳ điều phối liên quan đang diễn ra.', 409, 'OJT_GRADING_COORDINATION_CLOSED');
    const { rows: [check] } = await c.query(`
      SELECT $1::timestamptz + interval '1 minute' > clock_timestamp() AS future,
        ($1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= $2::date AS "withinTerm"`,
      [closesAt, term.EndDate]);
    if (!check.future) throw invalid('Mốc đóng chấm điểm đã qua.');
    if (!check.withinTerm) throw invalid('Hạn chấm điểm không được vượt ngày kết thúc kỳ OJT chính thức.', 409, 'OJT_GRADING_AFTER_TERM_END');
    const before = await windowConfig(c, id);
    await c.query(`INSERT INTO "OJTGradingWindows" ("OJTSemesterID","ClosesAt") VALUES ($1,$2)
      ON CONFLICT ("OJTSemesterID") DO UPDATE SET "ClosesAt"=EXCLUDED."ClosesAt"`, [id, closesAt]);
    const after = await windowConfig(c, id);
    await audit(c, actor.userId, 'OJTSemesters', id, 'SET_OJT_GRADING_WINDOW', before, after);
    return { ...after, canConfigure: true };
  }, undefined, calendarLock);
}

export async function extendGradingWindow(id: number, companyId: number, body: unknown, actor: Actor) {
  staff(actor);
  const input = inputObject(body, ['closesAt', 'reason']);
  const closesAt = closingMinute(input.closesAt);
  const reason = requiredText(input.reason, 'reason', 2000);
  return writeTransaction(async c => {
    const term = await semester(c, id);
    if (term.status === 'ARCHIVED') throw invalid('Kỳ OJT đã lưu trữ.', 409);
    const before = await windowConfig(c, id);
    if (!before.closesAt) throw invalid('Hãy thiết lập hạn chung của kỳ OJT trước khi gia hạn.', 409);
    const { rows: [check] } = await c.query(`
      SELECT EXISTS (SELECT 1 ${assignmentScope} AND a."EnterpriseID"=$2) AS assigned,
        $3::timestamptz > GREATEST(clock_timestamp(),$4::timestamptz,$5::timestamptz) AS later,
        ($3::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= $6::date AS "withinTerm"`,
      [id, companyId, closesAt, before.closesAt, before.extensions[companyId] ?? null, term.EndDate]);
    if (!check.assigned) throw invalid('Doanh nghiệp chưa có hồ sơ thực tập trong kỳ này.', 404);
    if (!check.withinTerm) throw invalid('Hạn gia hạn không được vượt ngày kết thúc kỳ OJT chính thức.', 409, 'OJT_GRADING_AFTER_TERM_END');
    if (!check.later) throw invalid('Hạn gia hạn phải sau hạn đang áp dụng và thời điểm hiện tại.');
    await c.query(`INSERT INTO "OJTGradingExtensions" VALUES ($1,$2,$3)
      ON CONFLICT ("OJTSemesterID","EnterpriseID") DO UPDATE SET "ClosesAt"=EXCLUDED."ClosesAt"`, [id, companyId, closesAt]);
    const after = await windowConfig(c, id);
    await audit(c, actor.userId, 'OJTSemesters', id, 'EXTEND_OJT_GRADING_WINDOW', { companyId, ...before }, { companyId, ...after }, reason);
    return { ...after, canConfigure: await canConfigure(c, id, term.status) };
  }, undefined, calendarLock);
}

export async function gradingAssignments(id: number, companyId: number, actor: Actor) {
  staff(actor);
  return readTransaction(async c => (await c.query(`
    SELECT a."AssignmentID" AS id,s."StudentCode" AS "studentCode",u."FullName" AS "fullName",
      r."OJTSemesterID" AS "coordinationSemesterId",
      COALESCE(a."OfficialOJTSemesterID",r."OJTSemesterID") AS "officialSemesterId",
      (a."Status"='ASSIGNED' AND NOT EXISTS (SELECT 1 FROM "InternshipEvaluations" ev WHERE ev."AssignmentID"=a."AssignmentID")
        AND NOT EXISTS (SELECT 1 FROM "OJTResults" result WHERE result."AssignmentID"=a."AssignmentID")) AS editable
    ${assignmentFrom} JOIN "Students" s ON s."StudentID"=a."StudentID" JOIN "Users" u ON u."UserID"=s."UserID"
    ${assignmentFilter}
    AND a."EnterpriseID"=$2 ORDER BY s."StudentCode",a."AssignmentID"`, [id, companyId])).rows);
}

export async function setOfficialGradingSemester(assignmentId: number, body: unknown, actor: Actor) {
  staff(actor);
  const input = inputObject(body, ['academicPeriodId', 'reason']);
  const periodId = positiveId(input.academicPeriodId, 'academicPeriodId');
  const reason = requiredText(input.reason, 'reason', 2000);
  return writeTransaction(async c => {
    const { rows: [row] } = await c.query(`
      SELECT a.*,r."OJTSemesterID" AS "CoordinationSemesterID"
      FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING ("CoordinationID")
      JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
      WHERE a."AssignmentID"=$1 FOR UPDATE OF a`, [assignmentId]);
    if (!row) throw invalid('Không tìm thấy phân công thực tập.', 404);
    const targetId = await ensureOjtSemesterForPeriod(c, periodId);
    if ((row.OfficialOJTSemesterID ?? row.CoordinationSemesterID) === targetId) return;
    const { rows: [check] } = await c.query(`
      SELECT EXISTS (SELECT 1 FROM "InternshipEvaluations" WHERE "AssignmentID"=$1
        UNION ALL SELECT 1 FROM "OJTResults" WHERE "AssignmentID"=$1) AS graded,
        EXISTS (SELECT 1 FROM "InternshipAssignments" other JOIN "StudentEnterpriseCoordination" co USING ("CoordinationID")
          JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
          WHERE other."AssignmentID"<>$1 AND other."StudentID"=$2 AND UPPER(other."Status") NOT IN ('CANCELLED','CANCELED')
            AND COALESCE(other."OfficialOJTSemesterID",r."OJTSemesterID")=$3) AS duplicate`,
      [assignmentId, row.StudentID, targetId]);
    if (row.Status !== 'ASSIGNED' || check.graded)
      throw invalid('Chỉ đổi kỳ cho hồ sơ đã phân công và chưa có đánh giá.', 409);
    if (check.duplicate) throw invalid('Sinh viên đã có phân công ở kỳ OJT được chọn.', 409);
    const target = await semester(c, targetId);
    if (!['ACTIVE','PLANNED'].includes(target.status)) throw invalid('Chọn kỳ OJT đang diễn ra hoặc đã lên lịch.', 409);
    await c.query(`UPDATE "InternshipAssignments" SET "OfficialOJTSemesterID"=$2,"StartDate"=$3,"EndDate"=$4
      WHERE "AssignmentID"=$1`, [assignmentId, targetId, target.StartDate, target.EndDate]);
    await audit(c, actor.userId, 'InternshipAssignments', assignmentId, 'SET_OFFICIAL_OJT_SEMESTER',
      { ojtSemesterId: row.OfficialOJTSemesterID ?? row.CoordinationSemesterID },
      { ojtSemesterId: targetId }, reason);
  }, undefined, calendarLock);
}

export async function gradingSubmissionTime(c: PoolClient, assignmentId: number) {
  const { rows: [row] } = await c.query(`
    SELECT w."ClosesAt" IS NOT NULL AS configured,
      stamp.instant < ${gradingCloseSql('GREATEST(w."ClosesAt",x."ClosesAt")', 'term."EndDate"')} + interval '1 minute' AS allowed,
      to_char(stamp.instant AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD"T"HH24:MI:SS.US') AS evaluated_at
    FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING ("CoordinationID")
    JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
    JOIN "OJTSemesters" term ON term."OJTSemesterID"=COALESCE(a."OfficialOJTSemesterID",r."OJTSemesterID")
    LEFT JOIN "OJTGradingWindows" w ON w."OJTSemesterID"=term."OJTSemesterID"
    LEFT JOIN "OJTGradingExtensions" x ON x."OJTSemesterID"=w."OJTSemesterID" AND x."EnterpriseID"=a."EnterpriseID"
    CROSS JOIN (SELECT clock_timestamp() AS instant) stamp WHERE a."AssignmentID"=$1`, [assignmentId]);
  if (!row?.configured) throw invalid('QHDN chưa thiết lập hạn chấm điểm cho kỳ OJT chính thức.', 409, 'OJT_GRADING_WINDOW_REQUIRED');
  if (!row.allowed) throw invalid('Đã hết hạn gửi điểm. Liên hệ QHDN để được gia hạn.', 409, 'OJT_GRADING_CLOSED');
  return row.evaluated_at as string;
}

function closingMinute(value: unknown) {
  const date = timestamp(value, 'closesAt');
  if (!date.endsWith(':00.000Z')) throw invalid('Hạn chấm điểm được nhập đến phút.');
  return date;
}
