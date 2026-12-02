import { recruitmentAccessSql } from '../eligibility/recruitment-roster.repository';
import type { PoolClient } from 'pg';
import { academicTransaction, audit } from '../academic/academic.repository';
import { readTransaction } from './read.repository';
import { invalid, inputObject, positiveId, requiredText, enumValue } from '../students/student.validation';
import { requireStudentAdmission } from '../student-portal/admission.service';
import { assertOjtPathway } from '../academic/workflow-policy';
import { recordOjt202InProgress } from '../academic/ojt-course-enrollment';
import { staff, record } from './catalog.service';
import type { Actor, Row } from '../ojt-registration/window.service';
import { bulkCoordinationBlockedReason, coordinationAvailability } from './placement.policy';
import { coordinationSlotsSql,coordinationCompanies } from './placement-slots';

export async function requirePlacementSchema(c:PoolClient){
 const ready=(await c.query(`SELECT to_regclass('public."OJTActualReceipts"') IS NOT NULL AS ready`)).rows[0].ready;
 if(!ready)throw invalid('Database chưa đồng bộ schema OJT placement. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.',503,'PLACEMENT_MIGRATION_REQUIRED');
}
export async function placementContext(c:PoolClient,semesterId:number){
 return (await c.query(`SELECT count(*)::int AS "roundCount",max("EndsAt") AS "lastEndAt",
  count(*) FILTER(WHERE "EndsAt">clock_timestamp() OR "ResultsFinalizedAt" IS NULL)::int AS unfinished,
  COALESCE(bool_or(COALESCE("ResultsEndsAt","EndsAt")<=clock_timestamp()) FILTER (WHERE "RoundNumber"=1),false) AS "firstRoundEnded"
  ,((count(*)>0 AND bool_and(COALESCE("ApplicationEndsAt","EndsAt")<=clock_timestamp()))
   OR (EXISTS(SELECT 1 FROM "OJTRegistrationWindows" rw WHERE rw."OJTSemesterID"=$1 AND rw."EndsAt"<=clock_timestamp())
    AND NOT EXISTS(SELECT 1 FROM "OJTRegistrationWindows" rw WHERE rw."OJTSemesterID"=$1 AND rw."EndsAt">clock_timestamp()))) AS "applicationDeadlinePassed"
  FROM "RecruitmentWindows" WHERE "OJTSemesterID"=$1 AND "CampaignID" IS NOT NULL`,[semesterId])).rows[0];
}
export async function placementBoard(params:Row,actor:Actor){
 staff(actor);const semesterId=positiveId(params.ojtSemesterId,'ojtSemesterId');
 return readTransaction(async c=>{
  await requirePlacementSchema(c);
  const context=await placementContext(c,semesterId);
  const items=(await c.query(`SELECT s."StudentID" AS id,s."StudentCode" AS "studentCode",u."FullName" AS "fullName",r."RegistrationID" AS "registrationId",r."Status" AS "registrationStatus",
   latest."CoordinationID" AS "coordinationId",latest."Decision" AS decision,latest."RejectReason" AS "rejectReason",
   application."ApplicationID" AS "applicationId",application."Status" AS "applicationStatus",
   (s."Status"='ACTIVE' AND u."Status"='ACTIVE') AS "isActive",
   (EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" reg USING("RegistrationID") WHERE reg."StudentID"=s."StudentID" AND co."OJTSemesterID"=$1 AND UPPER(COALESCE(co."Decision",'')) IN ('ACCEPTED','ACCEPT','APPROVED'))
    OR EXISTS(SELECT 1 FROM "JobApplications" app WHERE app."StudentID"=s."StudentID" AND app."OJTSemesterID"=$1 AND app."Status"='ACCEPTED')) AS "hasConfirmedPlace",
   (UPPER(COALESCE(latest."Decision",'')) IN ('REJECTED','REJECT') AND EXISTS(SELECT 1 FROM "ApplicationEvents" ev WHERE ev."ApplicationID"=latest."ApplicationID" AND ev."Action"='AUTO_REJECT_RESPONSE_DEADLINE')) AS "needsFollowUp",latest."Source" AS source,latest."PositionID" AS "positionId",
   p."Title" AS "positionTitle",latest."EnterpriseID" AS "companyId",e."Name" AS "companyName",receipt."ReceivedAt" AS "receivedAt",receipt."Reason" AS "receiptReason",receipt."ExceededCapacity" AS "exceededCapacity",(SELECT "FullName" FROM "Users" WHERE "UserID"=receipt."ReceivedBy") AS "receivedByName",
   EXISTS(SELECT 1 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" ac ON ac."CoordinationID"=a."CoordinationID"
    WHERE a."StudentID"=s."StudentID" AND ac."OJTSemesterID"=$1 AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')) AS "hasAssignment",
   COALESCE((SELECT jsonb_agg(jsonb_build_object('id',h."CoordinationID",'source',h."Source",'decision',h."Decision",'company',he."Name",'position',hp."Title",'at',h."CoordinatedAt",'reason',h."CoordinationReason",'decisionAt',h."DecisionAt",'rejectReason',h."RejectReason",
    'coordinatedByStaff',h."Source"='STUDENT_APPLICATION' AND EXISTS(
      SELECT 1 FROM "AuditLogs" log WHERE log."EntityType"='StudentEnterpriseCoordination'
        AND log."EntityID"=h."CoordinationID" AND log."Action" IN ('COORDINATE','REASSIGN')
    )) ORDER BY h."CoordinationID" DESC)
    FROM "StudentEnterpriseCoordination" h JOIN "Enterprises" he ON he."EnterpriseID"=h."EnterpriseID" JOIN "InternshipPositions" hp ON hp."PositionID"=h."PositionID" WHERE h."RegistrationID"=r."RegistrationID"),'[]'::jsonb) AS history
   FROM "Students" s JOIN "Users" u USING("UserID")
   LEFT JOIN "OJTRegistrations" r ON r."StudentID"=s."StudentID" AND r."OJTSemesterID"=$1
   LEFT JOIN LATERAL(SELECT * FROM "StudentEnterpriseCoordination" co WHERE co."RegistrationID"=r."RegistrationID" ORDER BY co."CoordinationID" DESC LIMIT 1) latest ON true
   LEFT JOIN LATERAL(SELECT app."ApplicationID",app."Status" FROM "JobApplications" app
    WHERE app."StudentID"=s."StudentID" AND app."OJTSemesterID"=$1
    ORDER BY CASE WHEN app."ApplicationID"=latest."ApplicationID" THEN 0 ELSE 1 END,app."ApplicationID" DESC LIMIT 1) application ON true
   LEFT JOIN "InternshipPositions" p ON p."PositionID"=latest."PositionID" LEFT JOIN "Enterprises" e ON e."EnterpriseID"=latest."EnterpriseID"
   LEFT JOIN "OJTActualReceipts" receipt ON receipt."StudentID"=s."StudentID" AND receipt."OJTSemesterID"=$1
   WHERE s."DeletedAt" IS NULL AND (r."RegistrationID" IS NOT NULL OR EXISTS(SELECT 1 FROM (${recruitmentAccessSql}) hi WHERE hi."StudentID"=s."StudentID" AND hi."OJTSemesterID"=$1))
   ORDER BY s."StudentCode"`,[semesterId])).rows;
  const positions=(await c.query(`SELECT p."PositionID" AS id,p."Title" AS title,p."EnterpriseID" AS "companyId",e."Name" AS "companyName",e."IsPriorityPartner" AS "isPriorityPartner",p."Capacity" AS capacity,
   CASE WHEN p."Status"='ARCHIVED' THEN 0 ELSE ${coordinationSlotsSql} END AS "coordinationSlots",
   public."RecruitmentOccupiedSlots"(p."PositionID") AS "actualCount"
   FROM "InternshipPositions" p JOIN "Enterprises" e USING("EnterpriseID") WHERE p."OJTSemesterID"=$1 AND p."DeletedAt" IS NULL AND p."ArchivedAt" IS NULL AND e."Status"='ACTIVE' AND e."DeletedAt" IS NULL ORDER BY e."Name",p."Title"`,[semesterId])).rows;
  const confirmedCounts=(await c.query(`SELECT confirmed."EnterpriseID" AS id,e."Name" AS name,e."IsPriorityPartner" AS "isPriorityPartner",count(DISTINCT confirmed."StudentID")::int AS "actualCount" FROM (
   SELECT co."EnterpriseID",r."StudentID" FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r USING("RegistrationID") WHERE co."OJTSemesterID"=$1 AND co."Decision"='ACCEPTED'
   UNION SELECT a."EnterpriseID",a."StudentID" FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE co."OJTSemesterID"=$1 AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')
   UNION SELECT co."EnterpriseID",receipt."StudentID" FROM "OJTActualReceipts" receipt JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE receipt."OJTSemesterID"=$1
   ) confirmed JOIN "Enterprises" e USING("EnterpriseID") WHERE e."DeletedAt" IS NULL GROUP BY confirmed."EnterpriseID",e."Name",e."IsPriorityPartner"`,[semesterId])).rows;
  const students=items.map(student=>({...student,...coordinationAvailability(student,context)}));
  return {canCoordinate:students.some(student=>student.canCoordinate),summaryReady:context.roundCount>0&&context.unfinished===0,context,companies:coordinationCompanies(positions,confirmedCounts),positions,items:students};
 });
}

/** Dashboard projection: aggregate roster and company totals without loading the full placement board. */
export async function placementDashboardSummary(params:Row,actor:Actor){
 staff(actor);const semesterId=positiveId(params.ojtSemesterId,'ojtSemesterId');
 return readTransaction(async c=>{
  await requirePlacementSchema(c);
  const [roster,companies]=await Promise.all([
   c.query(`WITH roster AS MATERIALIZED (
     SELECT DISTINCT ON (s."StudentID") s."StudentID" AS id,r."RegistrationID"
     FROM "Students" s JOIN "Users" u USING("UserID")
     LEFT JOIN "OJTRegistrations" r ON r."StudentID"=s."StudentID" AND r."OJTSemesterID"=$1
     WHERE s."DeletedAt" IS NULL AND (r."RegistrationID" IS NOT NULL OR EXISTS(
       SELECT 1 FROM (${recruitmentAccessSql}) access WHERE access."StudentID"=s."StudentID" AND access."OJTSemesterID"=$1))
     ORDER BY s."StudentID",r."RegistrationID" DESC NULLS LAST
   ), student_status AS (
     SELECT roster.id,
       latest."Decision" AS decision,
       EXISTS(SELECT 1 FROM "OJTActualReceipts" receipt WHERE receipt."StudentID"=roster.id AND receipt."OJTSemesterID"=$1) AS received,
       EXISTS(SELECT 1 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID")
         WHERE a."StudentID"=roster.id AND co."OJTSemesterID"=$1 AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')) AS assigned
     FROM roster
     LEFT JOIN LATERAL (SELECT co."Decision" FROM "StudentEnterpriseCoordination" co
       WHERE co."RegistrationID"=roster."RegistrationID" ORDER BY co."CoordinationID" DESC LIMIT 1) latest ON true
   )
   SELECT count(*)::int AS "handedOff",
     count(*) FILTER(WHERE UPPER(COALESCE(decision,'')) IN ('ACCEPTED','ACCEPT','APPROVED') OR received OR assigned)::int AS assigned,
     count(*) FILTER(WHERE NOT (UPPER(COALESCE(decision,'')) IN ('ACCEPTED','ACCEPT','APPROVED') OR received OR assigned) AND UPPER(COALESCE(decision,'PENDING'))='PENDING')::int AS waiting,
     count(*) FILTER(WHERE NOT (UPPER(COALESCE(decision,'')) IN ('ACCEPTED','ACCEPT','APPROVED') OR received OR assigned) AND UPPER(COALESCE(decision,'')) IN ('REJECTED','REJECT'))::int AS rejected
   FROM student_status`,[semesterId]),
   c.query(`SELECT e."EnterpriseID" AS id,e."Name" AS name,e."EnterpriseCode" AS code,e."Industry" AS industry,
     count(DISTINCT confirmed."StudentID")::int AS "actualCount"
     FROM (
       SELECT co."EnterpriseID",r."StudentID" FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r USING("RegistrationID") WHERE co."OJTSemesterID"=$1 AND co."Decision"='ACCEPTED'
       UNION SELECT a."EnterpriseID",a."StudentID" FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE co."OJTSemesterID"=$1 AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')
       UNION SELECT co."EnterpriseID",receipt."StudentID" FROM "OJTActualReceipts" receipt JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE receipt."OJTSemesterID"=$1
     ) confirmed JOIN "Enterprises" e USING("EnterpriseID") WHERE e."DeletedAt" IS NULL GROUP BY e."EnterpriseID"`,[semesterId]),
  ]);
  const counts=roster.rows[0]??{handedOff:0,assigned:0,waiting:0,rejected:0};
  const handedOff=Number(counts.handedOff),assigned=Number(counts.assigned),waiting=Number(counts.waiting),rejected=Number(counts.rejected);
  return {stats:{handedOff,assigned,waiting,rejected,acceptanceRate:handedOff?Math.round(assigned/handedOff*1000)/10:0},companies:companies.rows};
 });
}

export async function supplementPlacement(body:unknown,actor:Actor){
 staff(actor);const b=inputObject(body,['studentId','ojtSemesterId','positionId','companyId','source','reason']);
 const studentId=positiveId(b.studentId,'studentId'),semesterId=positiveId(b.ojtSemesterId,'ojtSemesterId');
 if((b.companyId===undefined)===(b.positionId===undefined))throw invalid('Chọn một doanh nghiệp hoặc một vị trí tiếp nhận.');
 const companyId=b.companyId===undefined?null:positiveId(b.companyId,'companyId');
 let positionId=b.positionId===undefined?null:positiveId(b.positionId,'positionId');
 const source=enumValue(b.source,['QHDN_APPLICATION','QHDN_COORDINATION'],'source'),reason=requiredText(b.reason,'reason',2000);
 return academicTransaction(async c=>{
  await requirePlacementSchema(c);
  const term=(await c.query('SELECT "Status" FROM "OJTSemesters" WHERE "OJTSemesterID"=$1 FOR SHARE',[semesterId])).rows[0];
  if(!term)throw invalid('Không tìm thấy kỳ OJT.',404);
  if(['CLOSED','ARCHIVED'].includes(term.Status))throw invalid('Kỳ OJT đã đóng; chỉ có thể xem hồ sơ.',409,'OJT_SEMESTER_CLOSED');
  const s=(await c.query(`SELECT s.* FROM "Students" s JOIN "Users" u USING("UserID") WHERE s."StudentID"=$1 AND s."Status"='ACTIVE' AND u."Status"='ACTIVE' AND s."DeletedAt" IS NULL FOR UPDATE OF s`,[studentId])).rows[0];
  if(!s)throw invalid('Sinh viên không còn hoạt động.',409);
  const admission=await requireStudentAdmission(c,studentId,semesterId);
  const activeCoordination = source === 'QHDN_COORDINATION' && ['ACTIVE','OPEN'].includes(term.Status);
  if (!activeCoordination) await assertOjtPathway(c,studentId,semesterId);
  if((await c.query(`SELECT 1 FROM "OJTActualReceipts" WHERE "StudentID"=$1 AND "OJTSemesterID"=$2 UNION ALL
    SELECT 1 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE a."StudentID"=$1 AND co."OJTSemesterID"=$2 AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')
    UNION ALL SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" reg USING("RegistrationID") WHERE reg."StudentID"=$1 AND co."OJTSemesterID"=$2 AND UPPER(co."Decision") IN ('ACCEPTED','ACCEPT','APPROVED')
    UNION ALL SELECT 1 FROM "JobApplications" app WHERE app."StudentID"=$1 AND app."OJTSemesterID"=$2 AND app."Status"='ACCEPTED'`,[studentId,semesterId])).rowCount)throw invalid('Sinh viên đã có nơi thực tập trong kỳ này.',409,'ASSIGNMENT_EXISTS');
  let r=(await c.query('SELECT * FROM "OJTRegistrations" WHERE "StudentID"=$1 AND "OJTSemesterID"=$2 FOR UPDATE',[studentId,semesterId])).rows[0];
  const previous = r && (await c.query('SELECT * FROM "StudentEnterpriseCoordination" WHERE "RegistrationID"=$1 ORDER BY "CoordinationID" DESC LIMIT 1 FOR UPDATE',[r.RegistrationID])).rows[0];
  const pending = ['PENDING', 'WAITING', 'WAITING_RESPONSE'].includes(previous?.Decision?.trim().toUpperCase());
  if(pending && previous.Source?.startsWith('QHDN_')){
   if((companyId!==null?previous.EnterpriseID===companyId:previous.PositionID===positionId)&&previous.Source===source&&previous.CoordinationReason===reason)return {...previous,replayed:true};
   if(companyId===null)throw invalid('Sinh viên đang chờ doanh nghiệp phản hồi điều phối trước.',409,'COORDINATION_PENDING');
  }
  const context = await placementContext(c,semesterId);
  const application = companyId === null ? null : (await c.query(`
    SELECT "ApplicationID", "Status" FROM "JobApplications" WHERE "StudentID"=$1 AND "OJTSemesterID"=$2
    ORDER BY CASE WHEN "ApplicationID"=$3 THEN 0 ELSE 1 END, "ApplicationID" DESC LIMIT 1
  `, [studentId, semesterId, previous?.ApplicationID ?? null])).rows[0];
  const state = { decision: previous?.Decision, source: previous?.Source };
  const blockedReason = companyId !== null
    ? bulkCoordinationBlockedReason({ ...state, applicationStatus: application?.Status, isFreshEligible: true }, context)
    : coordinationAvailability({ ...state,
      isFreshEligible:source==='QHDN_COORDINATION'&&(activeCoordination||admission.source==='SAVED_ELIGIBILITY')&&admission.status==='ELIGIBLE'&&!admission.isStale,
    }, context).coordinationBlockedReason;
  if(blockedReason)throw invalid(blockedReason,409,'COORDINATION_NOT_READY');
  if(companyId!==null){
   const available=(await c.query(`SELECT p."PositionID" AS id FROM "InternshipPositions" p JOIN "Enterprises" e USING("EnterpriseID")
    WHERE p."EnterpriseID"=$1 AND p."OJTSemesterID"=$2 AND p."DeletedAt" IS NULL AND p."ArchivedAt" IS NULL AND p."Status"<>'ARCHIVED'
     AND e."Status"='ACTIVE' AND e."DeletedAt" IS NULL
    ORDER BY ${coordinationSlotsSql} DESC,p."PositionID" LIMIT 1 FOR UPDATE OF p`,[companyId,semesterId])).rows[0];
   if(!available)throw invalid('Doanh nghiệp chưa có dữ liệu tiếp nhận khả dụng trong kỳ OJT này.',409,'COORDINATION_COMPANY_UNAVAILABLE');
   positionId=available.id;
  }
  const p=await record(c,'positions',positionId!),company=await record(c,'companies',p.EnterpriseID);
  if(p.OJTSemesterID!==semesterId||p.DeletedAt||p.ArchivedAt||company.Status!=='ACTIVE'||company.DeletedAt||p.Status==='ARCHIVED')throw invalid('Vị trí hoặc doanh nghiệp không phù hợp với kỳ OJT.',409);
  if(!r)r=(await c.query(`INSERT INTO "OJTRegistrations" ("StudentID","OJTSemesterID","ProgramID","Application","Status","SubmittedBy","PathwaySnapshot") VALUES ($1,$2,$3,'{}','SUBMITTED',$4,$5) RETURNING *`,[studentId,semesterId,s.ProgramID,actor.userId,activeCoordination ? {activeQhdnCoordination:true} : null])).rows[0];
  await recordOjt202InProgress(c,studentId,semesterId,actor.userId);
  if(pending){
   await c.query(`UPDATE "StudentEnterpriseCoordination" SET "Decision"='SUPERSEDED',"DecisionAt"=now() WHERE "CoordinationID"=$1`,[previous.CoordinationID]);
   await audit(c,actor.userId,'StudentEnterpriseCoordination',previous.CoordinationID,'SUPERSEDE_FOR_COORDINATION',previous,{reason},reason);
  }
  const previousApplicationId = (pending ? previous.ApplicationID : null) ?? application?.ApplicationID;
  if(previousApplicationId)await c.query(`
   UPDATE "JobApplications" SET "Status"='WITHDRAWN',"ReviewNote"=$2,"ReviewedBy"=$3,"UpdatedAt"=now()
   WHERE "ApplicationID"=$1 AND "Status" IN ('SUBMITTED','REVIEWING','INTERVIEW','OFFERED')
  `,[previousApplicationId,reason,actor.userId]);
  const row=(await c.query(`INSERT INTO "StudentEnterpriseCoordination" ("RegistrationID","OJTSemesterID","EnterpriseID","PositionID","CoordinatedBy","Decision","PreviousCoordinationID","Source","CoordinationReason")
   VALUES ($1,$2,$3,$4,$5,'PENDING',$6,$7,$8) RETURNING *`,[r.RegistrationID,semesterId,p.EnterpriseID,positionId,actor.userId,previous?.CoordinationID??null,source,reason])).rows[0];
  await audit(c,actor.userId,'StudentEnterpriseCoordination',row.CoordinationID,'QHDN_SUPPLEMENT',null,row,reason);
  return row;
 });
}
