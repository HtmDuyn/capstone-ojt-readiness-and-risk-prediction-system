import type { PoolClient } from 'pg';
import { recruitmentAccessSql } from '../../eligibility/recruitment-roster/recruitment-roster.repository';
import { hasPendingJobApplicationSql } from '../../students/applications/ojt-application.repository';
import { coordinationSlotsSql } from './placement-slots.repository';

const currentCompanyPositionSql = `p."DeletedAt" IS NULL AND p."ArchivedAt" IS NULL
  AND e."Status"='ACTIVE' AND e."DeletedAt" IS NULL`;
const coordinationPositionStatusSql = `p."Status"<>'ARCHIVED'`;
const openRecruitmentRoundSql = `"Status"='OPEN' AND "StartsAt"<=statement_timestamp() AND COALESCE("ResultsEndsAt","EndsAt")>statement_timestamp()`;
const rejectionFromDeadlineSql = (applicationId: string) => `EXISTS (
  SELECT 1 FROM "ApplicationEvents" ev WHERE ev."ApplicationID"=${applicationId} AND ev."Action"='AUTO_REJECT_RESPONSE_DEADLINE'
)`;

export async function placementSchemaReady(c:PoolClient){
 const ready=(await c.query(`SELECT to_regclass('public."OJTActualReceipts"') IS NOT NULL AS ready`)).rows[0].ready;
 return ready;
}

export async function findPlacementContext(c:PoolClient,semesterId:number){
 return (await c.query(`SELECT count(*)::int AS "roundCount",max("EndsAt") AS "lastEndAt",
  count(*) FILTER(WHERE "EndsAt">clock_timestamp() OR "ResultsFinalizedAt" IS NULL)::int AS unfinished,
  COALESCE(bool_or(COALESCE("ResultsEndsAt","EndsAt")<=statement_timestamp()) FILTER (WHERE "RoundNumber"=1 AND "Status" IN ('OPEN','CLOSED')),false) AS "firstRoundEnded",
  COALESCE(bool_or(${openRecruitmentRoundSql}) FILTER (WHERE "RoundNumber"=1),false) AS "firstRoundOpen",
  COALESCE(bool_or(${openRecruitmentRoundSql}),false) AS "hasOpenRecruitmentRound"
  ,((count(*)>0 AND bool_and(COALESCE("ApplicationEndsAt","EndsAt")<=clock_timestamp()))
   OR (EXISTS(SELECT 1 FROM "OJTRegistrationWindows" rw WHERE rw."OJTSemesterID"=$1 AND rw."EndsAt"<=clock_timestamp())
    AND NOT EXISTS(SELECT 1 FROM "OJTRegistrationWindows" rw WHERE rw."OJTSemesterID"=$1 AND rw."EndsAt">clock_timestamp()))) AS "applicationDeadlinePassed"
  FROM "RecruitmentWindows" WHERE "OJTSemesterID"=$1 AND "CampaignID" IS NOT NULL`,[semesterId])).rows[0];
}

export async function findPlacementBoard(c:PoolClient,semesterId:number){
  const items=(await c.query(`SELECT s."StudentID" AS id,s."StudentCode" AS "studentCode",u."FullName" AS "fullName",r."RegistrationID" AS "registrationId",r."Status" AS "registrationStatus",
   latest."CoordinationID" AS "coordinationId",latest."Decision" AS decision,latest."RejectReason" AS "rejectReason",
   latest."ApplicationID" AS "linkedApplicationId",${hasPendingJobApplicationSql('s."StudentID"', '$1')} AS "hasPendingJobApplication",
   ${rejectionFromDeadlineSql('COALESCE(latest."ApplicationID", CASE WHEN latest."Decision" IS NULL THEN application."ApplicationID" END)')} AS "rejectionFromDeadline",
   application."ApplicationID" AS "applicationId",application."Status" AS "applicationStatus",
   (s."Status"='ACTIVE' AND u."Status"='ACTIVE') AS "isActive",
   (EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" reg USING("RegistrationID") WHERE reg."StudentID"=s."StudentID" AND co."OJTSemesterID"=$1 AND UPPER(COALESCE(co."Decision",'')) IN ('ACCEPTED','ACCEPT','APPROVED'))
    OR EXISTS(SELECT 1 FROM "JobApplications" app WHERE app."StudentID"=s."StudentID" AND app."OJTSemesterID"=$1 AND app."Status"='ACCEPTED')) AS "hasConfirmedPlace",
   (${hasPendingJobApplicationSql('s."StudentID"', '$1', 'expired')}
    OR (UPPER(COALESCE(latest."Decision",'')) IN ('REJECTED','REJECT') AND ${rejectionFromDeadlineSql('latest."ApplicationID"')})) AS "needsFollowUp",latest."Source" AS source,latest."PositionID" AS "positionId",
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
   ${coordinationPositionStatusSql} AS "canReceiveCoordination",
   CASE WHEN p."Status"='ARCHIVED' THEN 0 ELSE ${coordinationSlotsSql} END AS "coordinationSlots",
   public."RecruitmentOccupiedSlots"(p."PositionID") AS "actualCount"
   FROM "InternshipPositions" p JOIN "Enterprises" e USING("EnterpriseID") WHERE p."OJTSemesterID"=$1 AND ${currentCompanyPositionSql} ORDER BY e."Name",p."Title"`,[semesterId])).rows;
  const confirmedCounts=(await c.query(`SELECT confirmed."EnterpriseID" AS id,e."Name" AS name,e."IsPriorityPartner" AS "isPriorityPartner",count(DISTINCT confirmed."StudentID")::int AS "actualCount" FROM (
   SELECT co."EnterpriseID",r."StudentID" FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r USING("RegistrationID") WHERE co."OJTSemesterID"=$1 AND co."Decision"='ACCEPTED'
   UNION SELECT a."EnterpriseID",a."StudentID" FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE co."OJTSemesterID"=$1 AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')
   UNION SELECT co."EnterpriseID",receipt."StudentID" FROM "OJTActualReceipts" receipt JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE receipt."OJTSemesterID"=$1
   ) confirmed JOIN "Enterprises" e USING("EnterpriseID") WHERE e."DeletedAt" IS NULL GROUP BY confirmed."EnterpriseID",e."Name",e."IsPriorityPartner"`,[semesterId])).rows;
 return {items,positions,confirmedCounts};
}

export async function findPlacementDashboardSummary(c:PoolClient,semesterId:number){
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
 return {roster,companies};
}

export const findPlacementSemester = (c:PoolClient, params: any[]) =>
  c.query('SELECT "Status" FROM "OJTSemesters" WHERE "OJTSemesterID"=$1 FOR SHARE', params);

export const lockPlacementStudent = (c:PoolClient, params: any[]) =>
  c.query(`SELECT s.* FROM "Students" s JOIN "Users" u USING("UserID") WHERE s."StudentID"=$1 AND s."Status"='ACTIVE' AND u."Status"='ACTIVE' AND s."DeletedAt" IS NULL FOR UPDATE OF s`, params);

export const hasExistingStudentPlacement = (c:PoolClient, params: any[]) =>
  c.query(`SELECT 1 FROM "OJTActualReceipts" WHERE "StudentID"=$1 AND "OJTSemesterID"=$2 UNION ALL
    SELECT 1 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE a."StudentID"=$1 AND co."OJTSemesterID"=$2 AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')
    UNION ALL SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" reg USING("RegistrationID") WHERE reg."StudentID"=$1 AND co."OJTSemesterID"=$2 AND UPPER(co."Decision") IN ('ACCEPTED','ACCEPT','APPROVED')
    UNION ALL SELECT 1 FROM "JobApplications" app WHERE app."StudentID"=$1 AND app."OJTSemesterID"=$2 AND app."Status"='ACCEPTED'`, params);

export const lockStudentRegistration = (c:PoolClient, params: any[]) =>
  c.query('SELECT * FROM "OJTRegistrations" WHERE "StudentID"=$1 AND "OJTSemesterID"=$2 FOR UPDATE', params);

export const lockLatestStudentCoordination = (c:PoolClient, params: any[]) =>
  c.query(`SELECT co.*,${rejectionFromDeadlineSql('co."ApplicationID"')} AS "rejectionFromDeadline"
    FROM "StudentEnterpriseCoordination" co WHERE "RegistrationID"=$1 ORDER BY "CoordinationID" DESC LIMIT 1 FOR UPDATE OF co`, params);

export async function findLatestPlacementApplication(c: PoolClient, studentId: number, semesterId: number, linkedApplicationId?: number | null) {
  const { rows } = await c.query(`SELECT app."Status" AS "applicationStatus",${rejectionFromDeadlineSql('app."ApplicationID"')} AS "rejectionFromDeadline"
    FROM "JobApplications" app WHERE app."StudentID"=$1 AND app."OJTSemesterID"=$2
    ORDER BY CASE WHEN app."ApplicationID"=$3 THEN 0 ELSE 1 END,app."ApplicationID" DESC LIMIT 1`, [studentId, semesterId, linkedApplicationId ?? null]);
  return rows[0];
}

export const findAvailableCompanyPosition = (c:PoolClient, params: any[]) =>
  c.query(`SELECT p."PositionID" AS id FROM "InternshipPositions" p JOIN "Enterprises" e USING("EnterpriseID")
    WHERE p."EnterpriseID"=$1 AND p."OJTSemesterID"=$2 AND ${currentCompanyPositionSql} AND ${coordinationPositionStatusSql}
    ORDER BY ${coordinationSlotsSql} DESC,p."PositionID" LIMIT 1 FOR UPDATE OF p,e`, params);

export async function findPlacementApplicationProgress(c: PoolClient, studentId: number, semesterId: number, includeExpired: boolean) {
  const { rows } = await c.query<{ pending: boolean; expired: boolean }>(`SELECT
    ${hasPendingJobApplicationSql('$1', '$2')} AS pending,
    CASE WHEN $3 THEN ${hasPendingJobApplicationSql('$1', '$2', 'expired')} ELSE false END AS expired`, [studentId, semesterId, includeExpired]);
  return rows[0];
}

export const insertPlacementRegistration = (c:PoolClient, params: any[]) =>
  c.query(`INSERT INTO "OJTRegistrations" ("StudentID","OJTSemesterID","ProgramID","Application","Status","SubmittedBy","PathwaySnapshot") VALUES ($1,$2,$3,'{}','SUBMITTED',$4,$5) RETURNING *`, params);

export const supersedeCoordination = (c:PoolClient, params: any[]) =>
  c.query(`UPDATE "StudentEnterpriseCoordination" SET "Decision"='SUPERSEDED',"DecisionAt"=now() WHERE "CoordinationID"=$1`, params);

export const withdrawPlacementApplication = (c:PoolClient, params: any[]) =>
  c.query(`
   UPDATE "JobApplications" SET "Status"='WITHDRAWN',"ReviewNote"=$2,"ReviewedBy"=$3,"UpdatedAt"=now()
   WHERE "ApplicationID"=$1 AND "Status" IN ('SUBMITTED','REVIEWING','INTERVIEW','OFFERED')
  `, params);

export const insertPlacementCoordination = (c:PoolClient, params: any[]) =>
  c.query(`INSERT INTO "StudentEnterpriseCoordination" ("RegistrationID","OJTSemesterID","EnterpriseID","PositionID","CoordinatedBy","Decision","PreviousCoordinationID","Source","CoordinationReason")
   VALUES ($1,$2,$3,$4,$5,'PENDING',$6,$7,$8) RETURNING *`, params);
