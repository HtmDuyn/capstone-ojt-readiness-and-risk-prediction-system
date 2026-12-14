import type { PoolClient } from 'pg';
import { academicPeriodStatusSql } from '../../academic/calendar/period-status';

export const windowRows = async (c:PoolClient,periodId:number|null,openingId:number|null) => (await c.query(`SELECT w.*,p."PeriodCode",p."Name" AS "PeriodName",p."Status" AS "PeriodStatus",
 ${academicPeriodStatusSql('p')} AS "CalendarStatus",p."Kind",o."AcademicPeriodID" AS "LinkedPeriodID",
 clock_timestamp() AS "DatabaseNow",campaign."Name" AS "CampaignName",official."Name" AS "OfficialSemesterName",
 (SELECT count(*)::int FROM "JobApplications" a JOIN "RecruitmentPosts" post ON post."PostID"=a."PostID"
 WHERE post."WindowID"=w."WindowID" AND a."Status" NOT IN ('ACCEPTED','REJECTED','WITHDRAWN')) AS "PendingCount"
 FROM "RecruitmentWindows" w JOIN "AcademicPeriods" p USING("AcademicPeriodID")
 JOIN "OJTSemesters" o ON o."OJTSemesterID"=w."OJTSemesterID" LEFT JOIN "RecruitmentCampaigns" campaign USING("CampaignID")
 LEFT JOIN "OJTSemesters" official ON official."OJTSemesterID"=w."OfficialOJTSemesterID"
 WHERE ($1::int IS NULL OR w."AcademicPeriodID"=$1)
 AND ($2::int IS NULL OR EXISTS (SELECT 1 FROM "AcademicPeriods" opening WHERE opening."AcademicPeriodID"=$2 AND opening."Kind"='SEMESTER'
 AND (w."StartsAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN opening."StartDate" AND opening."EndDate"))
 ORDER BY w."StartsAt",w."WindowID"`,[periodId,openingId])).rows;

export const campaignRows = async (c:PoolClient,periodId:number|null,openingId:number|null) => (await c.query(`SELECT c."CampaignID" AS id,c."Name" AS name,c."StartsAt" AS "startsAt",c."EndsAt" AS "endsAt"
 FROM "RecruitmentCampaigns" c JOIN "OJTSemesters" o USING("OJTSemesterID")
 WHERE ($1::int IS NULL OR o."AcademicPeriodID"=$1)
 AND ($2::int IS NULL OR EXISTS (SELECT 1 FROM "RecruitmentWindows" round_row JOIN "AcademicPeriods" opening ON opening."AcademicPeriodID"=$2
 WHERE round_row."CampaignID"=c."CampaignID" AND opening."Kind"='SEMESTER'
 AND (round_row."StartsAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN opening."StartDate" AND opening."EndDate"))
 ORDER BY c."CampaignID"`,[periodId,openingId])).rows;

export const updateWindowState = (c:PoolClient,id:number,name:string,status:string,actorId:number) => c.query(`UPDATE "RecruitmentWindows" SET "Name"=$2,"Status"=$3::text,
 "OpenedAt"=CASE WHEN $3::text='OPEN' THEN COALESCE("OpenedAt",clock_timestamp()) ELSE "OpenedAt" END,
 "UpdatedBy"=$4,"UpdatedAt"=now() WHERE "WindowID"=$1`,[id,name,status,actorId]);

export const syncIntakeState = (c:PoolClient,id:number,status:string) => c.query(`UPDATE "OJTRegistrationWindows" SET "Status"=CASE WHEN $2::text='OPEN' AND "EndsAt"<=clock_timestamp() THEN 'CLOSED' ELSE $2::text END,"UpdatedAt"=now() WHERE "RecruitmentRoundID"=$1`,[id,status]);

export const carryForwardPosts = (c:PoolClient,id:number) => c.query('SELECT public."CarryForwardRecruitmentPosts"($1)',[id]);

export const databaseClock = async (c:PoolClient) => (await c.query('SELECT clock_timestamp() AS now')).rows[0].now as Date;

export const lockedCampaign = async (c:PoolClient,semesterId:number) => (await c.query('SELECT * FROM "RecruitmentCampaigns" WHERE "OJTSemesterID"=$1 FOR UPDATE',[semesterId])).rows[0];

export const enableScheduleEdit = (c:PoolClient) => c.query(`SELECT set_config('app.qhdn_schedule_edit','on',true)`);

export const expandCampaign = async (c:PoolClient,id:number,start:Date,end:Date) => (await c.query(`UPDATE "RecruitmentCampaigns" SET "StartsAt"=LEAST("StartsAt",$2::timestamptz),"EndsAt"=GREATEST("EndsAt",$3::timestamptz) WHERE "CampaignID"=$1 RETURNING *`,[id,start,end])).rows[0];

export const createCampaign = async (c:PoolClient,semesterId:number,name:string,actorId:number,start:Date,end:Date) => (await c.query(`INSERT INTO "RecruitmentCampaigns" ("OJTSemesterID","Name","CreatedBy","StartsAt","EndsAt","ScheduleVersion") VALUES ($1,$2,$3,$4,$5,3) RETURNING *`,[semesterId,name,actorId,start,end])).rows[0];

export const nextRoundNumber = async (c:PoolClient,campaignId:number,periodId:number) => Number((await c.query(`SELECT GREATEST(COALESCE(max(w."RoundNumber"),0),
 count(*) FILTER (WHERE (w."StartsAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN p."StartDate" AND p."EndDate"))+1 AS "nextRound"
 FROM "RecruitmentWindows" w JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=$2
 WHERE w."CampaignID"=$1 OR (w."StartsAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN p."StartDate" AND p."EndDate"`,[campaignId,periodId])).rows[0].nextRound);

export const qhdnActor = async (c:PoolClient,actorId:number) => (await c.query(`SELECT 1 FROM "Users" u JOIN "Roles" r USING("RoleID") WHERE u."UserID"=$1 AND u."Status"='ACTIVE' AND r."RoleCode"='OJT_COORD'`,[actorId])).rowCount;

export const setRoundOfficialSemester = (c:PoolClient,id:number,semesterId:number) =>
 c.query('UPDATE "RecruitmentWindows" SET "OfficialOJTSemesterID"=$2 WHERE "WindowID"=$1',[id,semesterId]);

export type Round={name:string;start:Date;end:Date;postingStartsAt:Date;postingEndsAt:Date;applicationStartsAt:Date;applicationEndsAt:Date;resultsStartsAt:Date;resultsEndsAt:Date};

export const createWindow = async (c:PoolClient,periodId:number,semesterId:number,round:Round,actorId:number,campaignId:number,number:number,officialSemesterId:number) => (await c.query(`INSERT INTO "RecruitmentWindows" ("AcademicPeriodID","OJTSemesterID","Name","StartsAt","EndsAt","CreatedBy","CampaignID","RoundNumber","PostingStartsAt","PostingEndsAt","ApplicationStartsAt","ApplicationEndsAt","ResultsStartsAt","ResultsEndsAt","OfficialOJTSemesterID") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING "WindowID"`,[periodId,semesterId,round.name,round.start,round.end,actorId,campaignId,number,round.postingStartsAt,round.postingEndsAt,round.applicationStartsAt,round.applicationEndsAt,round.resultsStartsAt,round.resultsEndsAt,officialSemesterId])).rows[0];

export const createIntakeWindow = (c:PoolClient,periodId:number,semesterId:number,round:Round,actorId:number,windowId:number) => c.query(`INSERT INTO "OJTRegistrationWindows" ("OJTSemesterID","AcademicPeriodID","Name","Scope","StartsAt","EndsAt","CreatedBy","RecruitmentRoundID") VALUES ($1,$2,$3,'{}'::jsonb,$4,$5,$6,$7)`,[semesterId,periodId,round.name,round.applicationStartsAt,round.applicationEndsAt,actorId,windowId]);

export const responseSummary = async (c:PoolClient,id:number) => (await c.query(`SELECT count(*)::int AS total,
 count(*) FILTER(WHERE a."Status"='ACCEPTED')::int AS accepted,count(*) FILTER(WHERE a."Status"='REJECTED')::int AS rejected,
 count(*) FILTER(WHERE a."Status"='WITHDRAWN')::int AS withdrawn,count(*) FILTER(WHERE a."Status" NOT IN ('ACCEPTED','REJECTED','WITHDRAWN'))::int AS pending
 FROM "JobApplications" a JOIN "RecruitmentPosts" p USING("PostID") WHERE p."WindowID"=$1`,[id])).rows[0];

export const finalizeWindow = (c:PoolClient,id:number,actorId:number,summary:unknown) => c.query(`UPDATE "RecruitmentWindows" SET "Status"='CLOSED',"ResultsFinalizedAt"=clock_timestamp(),"ResultsFinalizedBy"=$2,"ResultsSummary"=$3,"UpdatedAt"=now() WHERE "WindowID"=$1`,[id,actorId,JSON.stringify(summary)]);

export const closeIntakeWindow = (c:PoolClient,id:number) => c.query(`UPDATE "OJTRegistrationWindows" SET "Status"='CLOSED',"UpdatedAt"=now() WHERE "RecruitmentRoundID"=$1`,[id]);
