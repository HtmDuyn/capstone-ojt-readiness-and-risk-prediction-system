import type { PoolClient } from 'pg';
import { visibleEnterpriseSemester } from '../candidates/enterprise-periods';

const profileColumns = new Set(['Name', 'Address', 'Industry', 'ContactPersonName', 'ContactPhone', 'ContactEmail']);

export const lockEnterpriseProfile = async (client: PoolClient, companyId: number, userId: number) =>
  (await client.query(`SELECT e.*,eu."EnterpriseUserID",eu."PositionTitle",u."UserID",u."Username",u."FullName",u."Email",u."Phone" FROM "Enterprises" e JOIN "EnterpriseUsers" eu ON eu."EnterpriseID"=e."EnterpriseID" JOIN "Users" u ON u."UserID"=eu."UserID" WHERE e."EnterpriseID"=$1 AND eu."UserID"=$2 AND e."DeletedAt" IS NULL AND e."Status"='ACTIVE' FOR UPDATE OF e,eu`, [companyId, userId])).rows[0];

export async function saveEnterpriseProfile(client: PoolClient, companyId: number, changes: Record<string, unknown>) {
  const keys = Object.keys(changes);
  if (!keys.length) return;
  if (keys.some(key => !profileColumns.has(key))) throw new Error('Unknown enterprise profile column');
  await client.query('UPDATE "Enterprises" SET ' + keys.map((key, index) => `"${key}"=$${index + 2}`).join(',') + ' WHERE "EnterpriseID"=$1', [companyId, ...Object.values(changes)]);
}

export const saveEnterprisePositionTitle = (client: PoolClient, companyId: number, userId: number, title: string | null) =>
  client.query('UPDATE "EnterpriseUsers" SET "PositionTitle"=$3 WHERE "EnterpriseID"=$1 AND "UserID"=$2', [companyId, userId, title]);

export const companyRecord = async (c:PoolClient,companyId:number|null) => (await c.query('SELECT * FROM "Enterprises" WHERE "EnterpriseID"=$1',[companyId])).rows[0];

export const companySummary = async (c:PoolClient,companyId:number|null) => (await c.query(`WITH visible_coordinations AS (
 SELECT co.* FROM "StudentEnterpriseCoordination" co WHERE co."EnterpriseID"=$1 AND ${visibleEnterpriseSemester('co."OJTSemesterID"')}
 ), visible_assignments AS (
 SELECT a.* FROM "InternshipAssignments" a JOIN visible_coordinations co USING ("CoordinationID") WHERE a."EnterpriseID"=$1
 ), active_students AS (
 SELECT r."StudentID" FROM visible_coordinations co JOIN "OJTRegistrations" r USING ("RegistrationID") WHERE co."Decision"='ACCEPTED'
 AND NOT EXISTS (SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."CoordinationID">co."CoordinationID")
 AND NOT EXISTS (SELECT 1 FROM "InternshipAssignments" a WHERE a."CoordinationID"=co."CoordinationID")
 UNION SELECT a."StudentID" FROM visible_assignments a WHERE COALESCE(UPPER(a."Status"),'ASSIGNED') IN ('ASSIGNED','ACTIVE','IN_PROGRESS')
 AND NOT EXISTS (SELECT 1 FROM "InternshipEvaluations" ev WHERE ev."AssignmentID"=a."AssignmentID" AND ev."Status"='SUBMITTED' AND ev."EvaluatedAt" IS NOT NULL AND ev."OverallScore" IS NOT NULL)
 ) SELECT
 (SELECT count(*)::int FROM "RecruitmentPosts" p WHERE "EnterpriseID"=$1 AND "Status"='PUBLISHED' AND ("DeadlineAt" IS NULL OR "DeadlineAt">clock_timestamp()) AND ${visibleEnterpriseSemester('p."OJTSemesterID"')}) AS "publishedPosts",
 (SELECT count(*)::int FROM "RecruitmentPosts" p WHERE "EnterpriseID"=$1 AND "Status"='PENDING_REVIEW' AND ${visibleEnterpriseSemester('p."OJTSemesterID"')}) AS "pendingPosts",
 (SELECT count(*)::int FROM visible_coordinations co WHERE COALESCE(co."Decision",'PENDING')='PENDING' AND NOT EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."CoordinationID">co."CoordinationID")) AS "pendingCandidates",
 (SELECT count(*)::int FROM active_students) AS "activeInterns",(SELECT count(*)::int FROM active_students) AS "acceptedInterns",
 (SELECT count(DISTINCT a."StudentID")::int FROM visible_assignments a JOIN "InternshipEvaluations" ev ON ev."AssignmentID"=a."AssignmentID" WHERE ev."Status"='SUBMITTED' AND ev."EvaluatedAt" IS NOT NULL AND ev."OverallScore" IS NOT NULL) AS "completedInterns",
 (SELECT count(*)::int FROM visible_assignments a WHERE UPPER(a."Status") IN ('ACTIVE','IN_PROGRESS','COMPLETED') AND NOT EXISTS(SELECT 1 FROM "InternshipEvaluations" ev WHERE ev."AssignmentID"=a."AssignmentID" AND ev."EvaluatedAt" IS NOT NULL AND ev."OverallScore" IS NOT NULL)) AS "pendingEvaluations"`,[companyId])).rows[0];