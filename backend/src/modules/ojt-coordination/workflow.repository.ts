import type { PoolClient } from 'pg';
import { calculatedEligibilitySql } from '../eligibility/official-results/frontend-results.repository';

export const findRegistrationHandoff = (c:PoolClient, params: any[]) =>
  c.query(`SELECT "RegistrationID","CheckID","CalculatedBatchID" FROM ojt_history."StudentEligibilityItems"
    WHERE "StudentID"=$1 AND "OJTSemesterID"=$2 AND ("RegistrationID" IS NULL OR "RegistrationID"=$3)
    ORDER BY ("RegistrationID"=$3) DESC LIMIT 1`, params);

export const findCurrentEligibility = (c:PoolClient, params: any[]) =>
  c.query(`SELECT ${calculatedEligibilitySql()} AS result FROM "Students" s WHERE s."StudentID"=$1`, params);

export const findLatestCoordinationId = (c:PoolClient, params: any[]) =>
  c.query('SELECT "CoordinationID" FROM "StudentEnterpriseCoordination" WHERE "RegistrationID"=$1 ORDER BY "CoordinationID" DESC LIMIT 1', params);

export const hasActiveAssignment = (c:PoolClient, params: any[]) =>
  c.query(`SELECT 1 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID" JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID" WHERE a."StudentID"=$1 AND r."OJTSemesterID"=$2 AND COALESCE(UPPER(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED') LIMIT 1`, params);

export const hasOfficialResult = (c:PoolClient, params: any[]) =>
  c.query('SELECT 1 FROM "OJTResults" WHERE "AssignmentID"=$1', params);

export const findCoordinationReplay = (c:PoolClient, params: any[]) =>
  c.query(`SELECT "UserID","Detail"::jsonb AS detail FROM "AuditLogs" WHERE "EntityType"='StudentEnterpriseCoordination' AND "Detail"::jsonb->'after'->>'idempotencyKey'=$1 ORDER BY "LogID" LIMIT 1`, params);

export const hasCoordination = (c:PoolClient, params: any[]) =>
  c.query('SELECT 1 FROM "StudentEnterpriseCoordination" WHERE "RegistrationID"=$1', params);

export const findMatchingJobApplication = (c:PoolClient, params: any[]) =>
  c.query(`SELECT * FROM "JobApplications" WHERE "RegistrationID"=$1 AND "PositionID"=$2 AND ($3::int IS NULL OR "ApplicationID"=$3) AND "Status" NOT IN ('REJECTED','WITHDRAWN') ORDER BY "ApplicationID" DESC LIMIT 1`, params);

export const hasJobApplication = (c:PoolClient, params: any[]) =>
  c.query('SELECT 1 FROM "JobApplications" WHERE "RegistrationID"=$1', params);

export const lockCoordinationDecision = (c:PoolClient, params: any[]) =>
  c.query(`SELECT co.*,application."PostID" AS "ApplicationPostID",
      NOT EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."CoordinationID">co."CoordinationID") AS "IsLatest",
      EXISTS(SELECT 1 FROM "InternshipAssignments" assignment WHERE assignment."CoordinationID"=co."CoordinationID") AS "HasAssignment"
      FROM "StudentEnterpriseCoordination" co LEFT JOIN "JobApplications" application ON application."ApplicationID"=co."ApplicationID"
      WHERE co."CoordinationID"=$1 FOR UPDATE OF co`, params);

export const lockDecisionPosition = (c:PoolClient, params: any[]) =>
  c.query(`SELECT p.*,company."Status" AS "CompanyStatus",
        EXISTS(SELECT 1 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
          JOIN "OJTRegistrations" reg ON reg."RegistrationID"=co."RegistrationID"
          WHERE a."StudentID"=$3 AND reg."OJTSemesterID"=$4 AND COALESCE(UPPER(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')) AS "HasStudentAssignment",
        EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" reg USING("RegistrationID")
          WHERE reg."StudentID"=$3 AND co."OJTSemesterID"=$4 AND co."Decision"='ACCEPTED' AND co."CoordinationID"<>$5) AS "HasAcceptedCoordination"
        FROM "InternshipPositions" p JOIN "Enterprises" company ON company."EnterpriseID"=$2
        WHERE p."PositionID"=$1 FOR UPDATE OF p,company`, params);

export const saveCoordinationDecision = (c:PoolClient, params: any[]) =>
  c.query('UPDATE "StudentEnterpriseCoordination" SET "Decision"=$2,"DecisionAt"=now(),"RejectReason"=$3 WHERE "CoordinationID"=$1 RETURNING *', params);

export const createInternshipAssignment = (c:PoolClient, params: any[]) =>
  c.query(`INSERT INTO "InternshipAssignments"
        ("CoordinationID","StudentID","EnterpriseID","PositionID","StartDate","EndDate","Status")
        SELECT $1,$2,$3,$4,"StartDate","EndDate",'ASSIGNED' FROM "OJTSemesters" WHERE "OJTSemesterID"=$5`, params);

export const saveJobApplicationDecision = (c:PoolClient, params: any[]) =>
  c.query('UPDATE "JobApplications" SET "Status"=$2,"ReviewedBy"=$3,"ReviewNote"=$4 WHERE "ApplicationID"=$1', params);

export const notifyRejectedStudent = (c:PoolClient, params: any[]) =>
  c.query(`INSERT INTO "Notifications" ("UserID","Title","Content","Channel","RelatedEntityType","RelatedEntityID","SentAt")
      SELECT staff."UserID",'Sinh viên bị doanh nghiệp từ chối',student."FullName"||' đã bị doanh nghiệp từ chối. QHDN có thể điều phối ngay hoặc chờ tổng hợp cuối đợt. Lý do: '||$3::text,'IN_APP','StudentEnterpriseCoordination',$1::int,now()
      FROM "Users" staff JOIN "Roles" role ON role."RoleID"=staff."RoleID"
      CROSS JOIN "Students" s JOIN "Users" student ON student."UserID"=s."UserID"
      WHERE s."StudentID"=$2 AND staff."Status"='ACTIVE' AND role."RoleCode" IN ('ADMIN','OJT_COORD')`, params);

export const hasSubmittedEvaluation = (c:PoolClient, params: any[]) =>
  c.query('SELECT 1 FROM "InternshipEvaluations" WHERE "AssignmentID"=$1 AND "Status"=\'SUBMITTED\' AND "OverallScore" IS NOT NULL', params);

export const hasAssignmentResult = (c:PoolClient, params: any[]) =>
  c.query('SELECT 1 FROM "OJTResults" WHERE "AssignmentID"=$1 UNION ALL SELECT 1 FROM "InternshipEvaluations" WHERE "AssignmentID"=$1 AND "Status"=\'SUBMITTED\'', params);
