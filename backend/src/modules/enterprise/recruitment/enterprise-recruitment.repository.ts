import type { PoolClient } from 'pg';
import { academicPeriodStatusSql } from '../../academic/calendar/period-status';
import { postSelect } from '../../recruitment/recruitment.repository';
import { visibleEnterpriseSemester } from '../candidates/enterprise-periods';

export const activeStudentRegistration = (alias:string) => `${alias}."Status"='OPEN' AND ${alias}."StartsAt"<=clock_timestamp() AND ${alias}."EndsAt">clock_timestamp()`;

export const enterpriseWindowSelect = `SELECT w.*,ap."PeriodCode",ap."Name" AS "PeriodName",ap."Kind",ap."Status" AS "PeriodStatus",${academicPeriodStatusSql('ap')} AS "CalendarStatus",
 o."AcademicPeriodID" AS "LinkedPeriodID",clock_timestamp() AS "DatabaseNow",
 (SELECT jsonb_build_object('id',rw."WindowID",'name',rw."Name",'startsAt',rw."StartsAt",'endsAt',rw."EndsAt")
 FROM "OJTRegistrationWindows" rw WHERE rw."OJTSemesterID"=w."OJTSemesterID" AND ${activeStudentRegistration('rw')}
 ORDER BY rw."EndsAt" DESC,rw."WindowID" DESC LIMIT 1) AS "StudentRegistrationWindow"
 FROM "RecruitmentWindows" w JOIN "AcademicPeriods" ap ON ap."AcademicPeriodID"=w."AcademicPeriodID"
 JOIN "OJTSemesters" o ON o."OJTSemesterID"=w."OJTSemesterID"`;

export const visibleEnterprisePost = `p."ArchivedAt" IS NULL AND p."Status"<>'ARCHIVED' AND (p."Status"<>'CLOSED' OR (
 p."PublishedAt" IS NOT NULL AND p."DeadlineAt"<=now() AND p."UpdatedAt">=p."DeadlineAt"
 AND NOT EXISTS (SELECT 1 FROM "AuditLogs" a WHERE a."EntityType"='RecruitmentPosts' AND a."EntityID"=p."PostID" AND a."Action" IN ('ENTERPRISE_CLOSE','CLOSED'))))`;

export const ownPostRow = async (c:PoolClient,id:number,companyId:number,lock:boolean) => (await c.query(`${postSelect} WHERE p."PostID"=$1 AND p."EnterpriseID"=$2 AND ${visibleEnterprisePost}${lock?' FOR UPDATE OF p':''}`,[id,companyId])).rows[0];

export const windowsForPosts = async (c:PoolClient,ids:number[]) => ids.length?(await c.query(`${enterpriseWindowSelect} WHERE w."WindowID"=ANY($1::int[])`,[ids])).rows:[];

export const enterpriseWindowPage = async (c:PoolClient,periodId:number|null,limit:number,offset:number) => {
 const args=[periodId],sql=`${enterpriseWindowSelect} WHERE ($1::int IS NULL OR w."AcademicPeriodID"=$1)
 AND ((${academicPeriodStatusSql('ap')}) IN ('ACTIVE','CLOSED') OR (w."Status"='OPEN' AND w."StartsAt"<=statement_timestamp() AND w."EndsAt">statement_timestamp()))`;
 const total=(await c.query(`SELECT count(*)::int AS n FROM (${sql}) windows`,args)).rows[0].n;
 const rows=(await c.query(`${sql} ORDER BY w."WindowID" DESC LIMIT $2 OFFSET $3`,[...args,limit,offset])).rows;
 return {rows,total};
};

export const enterprisePostPage = async (c:PoolClient,own:number,filters:Record<string,unknown>,limit:number,offset:number) => {
 const args:unknown[]=[own],where=['p."EnterpriseID"=$1',visibleEnterprisePost,visibleEnterpriseSemester('p."OJTSemesterID"')];
 if(filters.windowId!==undefined){args.push(filters.windowId);where.push(`p."WindowID"=$${args.length}`);}
 if(filters.postId!==undefined){args.push(filters.postId);where.push(`p."PostID"=$${args.length}`);}
 if(filters.positionId!==undefined){args.push(filters.positionId);where.push(`EXISTS(SELECT 1 FROM "RecruitmentPostPositions" pp WHERE pp."PostID"=p."PostID" AND pp."PositionID"=$${args.length})`);}
 if(filters.status!==undefined){args.push(filters.status);where.push(`(CASE WHEN p."Status"='PUBLISHED' AND p."DeadlineAt"<=clock_timestamp() THEN 'CLOSED' ELSE p."Status" END)=$${args.length}`);}
 const selected=`SELECT p."PostID" FROM "RecruitmentPosts" p WHERE ${where.join(' AND ')}`,sql=`${postSelect} WHERE ${where.join(' AND ')}`;
 const total=(await c.query(`SELECT count(*)::int AS n FROM (${selected}) x`,args)).rows[0].n;
 const rows=(await c.query(`${sql} ORDER BY p."PostID" DESC LIMIT $${args.length+1} OFFSET $${args.length+2}`,[...args,limit,offset])).rows;
 const summary=(await c.query(`WITH selected AS (${selected}), positions AS (
 SELECT DISTINCT pos."PositionID" AS id,pos."Capacity" AS capacity,GREATEST(0,pos."Capacity"-public."RecruitmentOccupiedSlots"(pos."PositionID")) AS remaining
 FROM selected JOIN "RecruitmentPostPositions" pp USING("PostID") JOIN "InternshipPositions" pos USING("PositionID"))
 SELECT count(*)::int AS "totalPositions",COALESCE(sum(capacity),0)::bigint AS "totalCapacity",COALESCE(sum(capacity-remaining),0)::bigint AS "acceptedStudents",COALESCE(sum(remaining),0)::bigint AS "remainingSlots" FROM positions`,args)).rows[0];
 return {rows,total,summary};
};

export const activeStudentRegistrationRow = async (c:PoolClient,semesterId:number) => (await c.query(`SELECT rw."WindowID" FROM "OJTRegistrationWindows" rw WHERE rw."OJTSemesterID"=$1 AND ${activeStudentRegistration('rw')} LIMIT 1`,[semesterId])).rows[0];

export const enterpriseRecruitmentDeadline = async (c:PoolClient,semesterId:number) => (await c.query('SELECT public."EnterpriseRecruitmentDeadline"($1) AS deadline',[semesterId])).rows[0].deadline;

export const priorSubmission = async (c:PoolClient,companyId:number,key:string) => (await c.query(`WITH deleted_posts AS MATERIALIZED (
 SELECT "EntityID","Detail"::jsonb AS detail FROM "AuditLogs" WHERE "EntityType"='RecruitmentPosts' AND "Action"='ENTERPRISE_DELETE')
 SELECT "PostID","RequestHash","CreatedBy" FROM "RecruitmentPosts" WHERE "EnterpriseID"=$1 AND "SubmissionKey"=$2
 UNION ALL SELECT "EntityID",detail#>>'{after,requestHash}',(detail#>>'{after,createdBy}')::int FROM deleted_posts WHERE detail#>>'{after,submissionKey}'=$2 LIMIT 1`,[companyId,key])).rows[0];

export const postHasApplications = async (c:PoolClient,id:number) => !!(await c.query('SELECT 1 FROM "JobApplications" WHERE "PostID"=$1 LIMIT 1',[id])).rowCount;

export const savePost = async (c:PoolClient,id:number|undefined,args:unknown[]) => (await c.query(id?`UPDATE "RecruitmentPosts" SET "Title"=$1,"Content"=$2,"Benefits"=$3,"ApplicationInstructions"=$4,"DeadlineAt"=$5,
 "Status"=$7,"PublishedAt"=CASE WHEN $7::varchar='PUBLISHED' THEN now() ELSE NULL END,"EnterpriseManaged"=true,"ReviewedBy"=NULL,"ReviewedAt"=NULL,"ReviewReason"=NULL WHERE "PostID"=$6 RETURNING "PostID"`
 :`INSERT INTO "RecruitmentPosts" ("Title","Content","Benefits","ApplicationInstructions","DeadlineAt","EnterpriseID","OJTSemesterID","WindowID","CreatedBy","Status","EnterpriseManaged","PublishedAt","SubmissionKey","RequestHash")
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$12,true,CASE WHEN $12::varchar='PUBLISHED' THEN now() ELSE NULL END,$10,$11) RETURNING "PostID"`,args)).rows[0];

export const lockedPositionsForPost = async (c:PoolClient,postId:number) => (await c.query(`SELECT pos.*,
 EXISTS(SELECT 1 FROM "RecruitmentPostPositions" other WHERE other."PositionID"=pos."PositionID" AND other."PostID"<>$1) AS shared,
 public."RecruitmentOccupiedSlots"(pos."PositionID") AS accepted
 FROM "RecruitmentPostPositions" pp JOIN "InternshipPositions" pos USING("PositionID") WHERE pp."PostID"=$1 FOR UPDATE OF pos`,[postId])).rows;

export const updatePosition = (c:PoolClient,args:unknown[]) => c.query(`UPDATE "InternshipPositions" SET "Title"=$2,"Description"=$3,"RequiredSkills"=$4,"PreferredSkills"=$5,"SuitableMajors"=$6,"OtherRequirements"=$7,"Capacity"=$8,"Location"=$9,"WorkMode"=$10,"RemainingSlots"=$11 WHERE "PositionID"=$1`,args);

export const createPosition = async (c:PoolClient,args:unknown[]) => (await c.query(`INSERT INTO "InternshipPositions" ("EnterpriseID","OJTSemesterID","Title","Description","RequiredSkills","PreferredSkills","SuitableMajors","OtherRequirements","Capacity","RemainingSlots","Status","Location","WorkMode")
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$12,$10,$11) RETURNING "PositionID"`,args)).rows[0];

export const linkPosition = (c:PoolClient,postId:number,positionId:number,companyId:number,semesterId:number) => c.query('INSERT INTO "RecruitmentPostPositions" ("PostID","PositionID","EnterpriseID","OJTSemesterID") VALUES ($1,$2,$3,$4)',[postId,positionId,companyId,semesterId]);

export const hasArchivedPositions = async (c:PoolClient,postId:number) => !!(await c.query(`SELECT 1 FROM "RecruitmentPostPositions" pp JOIN "InternshipPositions" pos USING("PositionID") WHERE pp."PostID"=$1 AND (pos."Status"='ARCHIVED' OR pos."DeletedAt" IS NOT NULL OR pos."ArchivedAt" IS NOT NULL) LIMIT 1`,[postId])).rowCount;

export const publishPositions = (c:PoolClient,postId:number) => c.query(`UPDATE "InternshipPositions" pos SET "Status"='OPEN' FROM "RecruitmentPostPositions" pp WHERE pp."PostID"=$1 AND pp."PositionID"=pos."PositionID" AND pos."DeletedAt" IS NULL AND pos."ArchivedAt" IS NULL`,[postId]);

export const deleteAssignmentsForPost = (c:PoolClient,postId:number) => c.query(`DELETE FROM "InternshipAssignments" a USING "StudentEnterpriseCoordination" co, "JobApplications" app WHERE a."CoordinationID"=co."CoordinationID" AND co."ApplicationID"=app."ApplicationID" AND app."PostID"=$1`,[postId]);

export const deleteCoordinationsForPost = (c:PoolClient,postId:number) => c.query(`DELETE FROM "StudentEnterpriseCoordination" co USING "JobApplications" app WHERE co."ApplicationID"=app."ApplicationID" AND app."PostID"=$1`,[postId]);

export const deleteEventsForPost = (c:PoolClient,postId:number) => c.query(`DELETE FROM "ApplicationEvents" ev USING "JobApplications" app WHERE ev."ApplicationID"=app."ApplicationID" AND app."PostID"=$1`,[postId]);

export const deleteApplicationsForPost = (c:PoolClient,postId:number) => c.query('DELETE FROM "JobApplications" WHERE "PostID"=$1',[postId]);

export const unlinkPositions = async (c:PoolClient,postId:number) => (await c.query<{PositionID:number}>('DELETE FROM "RecruitmentPostPositions" WHERE "PostID"=$1 RETURNING "PositionID"',[postId])).rows;

export const deletePost = (c:PoolClient,postId:number) => c.query('DELETE FROM "RecruitmentPosts" WHERE "PostID"=$1',[postId]);

export const deleteUnreferencedPositions = (c:PoolClient,ids:number[]) => c.query(`DELETE FROM "InternshipPositions" pos WHERE pos."PositionID"=ANY($1::int[])
 AND NOT EXISTS (SELECT 1 FROM "RecruitmentPostPositions" pp WHERE pp."PositionID"=pos."PositionID")
 AND NOT EXISTS (SELECT 1 FROM "StudentEnterpriseCoordination" co WHERE co."PositionID"=pos."PositionID")
 AND NOT EXISTS (SELECT 1 FROM "InternshipAssignments" a WHERE a."PositionID"=pos."PositionID")
 AND NOT EXISTS (SELECT 1 FROM "OJTRegistrations" r WHERE r."PreferredPositionID"=pos."PositionID")`,[ids]);

export const carryForwardAvailable = async (c:PoolClient):Promise<boolean> => (await c.query(`SELECT to_regprocedure('public."CarryForwardRecruitmentPosts"(integer)') IS NOT NULL AS ready`)).rows[0].ready;

export const openPostingWindows = async (c:PoolClient) => (await c.query(`SELECT "WindowID" FROM "RecruitmentWindows" WHERE "Status"='OPEN' AND "PostingStartsAt"<=clock_timestamp() AND "PostingEndsAt">clock_timestamp()`)).rows;

export const carryForwardPosts = async (c:PoolClient,id:number):Promise<number> => Number((await c.query('SELECT public."CarryForwardRecruitmentPosts"($1) AS n',[id])).rows[0].n);

export const advanceRecruitment = async (c:PoolClient):Promise<number> => Number((await c.query('SELECT public."AdvanceEnterpriseRecruitment"() AS continued')).rows[0].continued);
