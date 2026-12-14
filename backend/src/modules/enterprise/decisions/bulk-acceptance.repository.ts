import type { PoolClient } from 'pg';
import { officialInternshipPeriodSql } from '../../ojt-coordination/official-internship-period.repository';

export const findBulkCandidates = (c:PoolClient, params:any[]) => c.query(`SELECT co.*,r."StudentID",application."PostID" AS "ApplicationPostID",
  official."AcademicPeriodID" AS "OfficialAcademicPeriodID",
  EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."CoordinationID">co."CoordinationID") AS "IsSuperseded"
  FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r USING("RegistrationID")
  LEFT JOIN "JobApplications" application ON application."ApplicationID"=co."ApplicationID"
  LEFT JOIN LATERAL (${officialInternshipPeriodSql('r."StudentID"','r."OJTSemesterID"','co."CoordinationID"')}) official ON true
  WHERE co."CoordinationID"=ANY($1::int[]) AND co."EnterpriseID"=$2 ORDER BY co."CoordinationID" FOR UPDATE OF co`, params);

// Chỉ tiêu và số thực nhận dùng chung cho mọi đợt trong cùng kỳ OJT.
export const companySemesterCapacitySql = (companyId: string, semesterId: string) => `SELECT
   (SELECT COALESCE(sum(p."Capacity"),0)::int FROM "InternshipPositions" p WHERE p."EnterpriseID"=${companyId} AND p."OJTSemesterID"=${semesterId} AND p."DeletedAt" IS NULL AND p."ArchivedAt" IS NULL) AS capacity,
   (SELECT count(DISTINCT placed.student)::int FROM (
    SELECT r."StudentID" AS student FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r USING("RegistrationID") WHERE co."EnterpriseID"=${companyId} AND co."OJTSemesterID"=${semesterId} AND co."Decision"='ACCEPTED'
    UNION SELECT a."StudentID" FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE a."EnterpriseID"=${companyId} AND co."OJTSemesterID"=${semesterId} AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')
    UNION SELECT receipt."StudentID" FROM "OJTActualReceipts" receipt JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE co."EnterpriseID"=${companyId} AND receipt."OJTSemesterID"=${semesterId}
   ) placed) AS "currentCount"`;

export const findBulkSemester = (c:PoolClient, params:any[]) => c.query(`SELECT term."OJTSemesterID" AS "semesterId",term."Name" AS name,company_slots.*
   FROM "OJTSemesters" term CROSS JOIN LATERAL (${companySemesterCapacitySql('$1', 'term."OJTSemesterID"')}) company_slots
   WHERE term."OJTSemesterID"=ANY($2::int[]) ORDER BY term."OJTSemesterID"`, params);

export const findBulkAcceptanceReplay = (c:PoolClient, params:any[]) => c.query(`SELECT "Detail"::jsonb->'after' AS result FROM "AuditLogs" WHERE "UserID"=$1 AND "Action"='ENTERPRISE_BULK_ACCEPT' AND "EntityID"=$2 AND "Detail"::jsonb->'after'->>'confirmationToken'=$3 ORDER BY "LogID" DESC LIMIT 1`, params);

export const bulkAcceptanceSchemaReady = (c:PoolClient) => c.query(`SELECT EXISTS(SELECT 1 FROM "SchemaMigrations" WHERE "Version"='20261116_enterprise_bulk_acceptance') AS ready`);

export const setBulkCompanyContext = (c:PoolClient, params:any[]) => c.query(`SELECT set_config('app.enterprise_bulk_company_id',$1,true)`, params);
