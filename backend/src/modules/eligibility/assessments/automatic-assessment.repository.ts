import type { PoolClient } from 'pg';
import { query } from '../../../config/database';
import { latestOjt202PassedSql } from '../official-results/frontend-results.repository';

export type AssessmentPeriod = { id:number;end:string;block10End:string|null;block3End:string|null;completed:string[] };

export async function pendingAssessmentPeriods(client?:PoolClient) {
 const run=client?client.query.bind(client):query;
 return (await run<AssessmentPeriod>(`SELECT p."AcademicPeriodID" AS id, to_char(p."EndDate",'YYYY-MM-DD') AS end,
  to_char(p."Block10EndDate",'YYYY-MM-DD') AS "block10End", to_char(block."EndDate",'YYYY-MM-DD') AS "block3End",
  ARRAY(SELECT a."Milestone" FROM "OJTAutomaticAssessments" a WHERE a."AcademicPeriodID"=p."AcademicPeriodID") AS completed
 FROM "AcademicPeriods" p
 LEFT JOIN "AcademicPeriods" block ON block."ParentPeriodID"=p."AcademicPeriodID" AND block."Kind"='BLOCK3' AND block."Status"<>'ARCHIVED'
 WHERE p."Kind"='SEMESTER' AND p."Status"<>'ARCHIVED' AND EXISTS (
  SELECT 1 FROM "StudentAcademicPlacements" placement
  JOIN "AcademicPeriods" current_period ON current_period."AcademicPeriodID"=placement."CurrentAcademicPeriodID"
  JOIN "Students" s ON s."StudentID"=placement."StudentID" JOIN "Users" u USING ("UserID")
  WHERE COALESCE(current_period."ParentPeriodID",current_period."AcademicPeriodID")=p."AcademicPeriodID"
   AND s."DeletedAt" IS NULL AND s."Status"='ACTIVE' AND u."Status"='ACTIVE')`)).rows;
}

export const databaseClock = async (c:PoolClient) => (await c.query('SELECT clock_timestamp() AS now')).rows[0].now as Date;

export const assessmentActor = async (c:PoolClient) => (await c.query(`SELECT u."UserID" FROM "Users" u JOIN "Roles" r USING ("RoleID")
 WHERE u."Status"='ACTIVE' AND r."RoleCode" IN ('ACADEMIC','ADMIN')
 ORDER BY (r."RoleCode"='ACADEMIC') DESC,u."UserID" LIMIT 1`)).rows[0];

export const markMilestoneAssessed = (c:PoolClient,periodId:number,milestone:string,dueAt:Date) => c.query(`INSERT INTO "OJTAutomaticAssessments" ("AcademicPeriodID","Milestone","DueAt") VALUES ($1,$2,$3)`,[periodId,milestone,dueAt]);

export const lockEligibilityAssessment = (c:PoolClient) => c.query("SELECT pg_advisory_xact_lock(hashtext('ojt-eligibility-assessment'))");

export const passedOjt202StudentCount = async (c:PoolClient) => Number((await c.query(`SELECT count(*)::int AS count FROM "Students" s JOIN "Users" u USING ("UserID")
 WHERE s."DeletedAt" IS NULL AND s."Status"='ACTIVE' AND u."Status"='ACTIVE' AND ${latestOjt202PassedSql('s')}`)).rows[0].count);

export const markPassedOjt202Eligible = (c:PoolClient,reason:string,actorId:number,rule:unknown) => c.query(`UPDATE "StudentOJTCalculatedResults" saved
 SET "Status"='ELIGIBLE',"ProgramID"=s."ProgramID","CheckedAt"=clock_timestamp(),"SavedAt"=clock_timestamp(),"SavedBy"=$2,
 "Result"=jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(COALESCE(saved."Result",'{}'::jsonb),'{status}','"ELIGIBLE"'::jsonb,true),
 '{checkedAt}',to_jsonb(clock_timestamp()),true),'{rule}',$3::jsonb || jsonb_build_object('minCredits',eligibility."Credits",'ruleSource','PROGRAM_ELIGIBILITY_CREDITS'),true),
 '{source}','"BACKEND"'::jsonb,true),'{reasons}',
 CASE WHEN COALESCE(saved."Result"->'reasons','[]'::jsonb) @> jsonb_build_array($1::text)
  THEN COALESCE(saved."Result"->'reasons','[]'::jsonb)
  ELSE COALESCE(saved."Result"->'reasons','[]'::jsonb) || jsonb_build_array($1::text) END,true)
 FROM "Students" s LEFT JOIN "ProgramEligibilityCredits" eligibility ON eligibility."ProgramID"=s."ProgramID"
 WHERE s."StudentID"=saved."StudentID" AND ${latestOjt202PassedSql('s')}`,[reason,actorId,JSON.stringify(rule)]);

export const lockAssessmentStudents = async (c:PoolClient) => (await c.query(`SELECT s."StudentID",s."ProgramID",s."Status",u."Status" AS "AccountStatus",eligibility."Credits"::float8 AS "ProgramMinCredits"
 FROM "Students" s JOIN "Users" u USING ("UserID") LEFT JOIN "ProgramEligibilityCredits" eligibility ON eligibility."ProgramID"=s."ProgramID"
 WHERE s."DeletedAt" IS NULL AND s."Status"='ACTIVE' AND u."Status"='ACTIVE' AND NOT ${latestOjt202PassedSql('s')}
 ORDER BY s."StudentID" FOR UPDATE OF s`)).rows;
