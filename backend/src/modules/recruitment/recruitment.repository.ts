import type { PoolClient } from 'pg';
import type { Actor } from '../../shared/actor.types';
import { academicPeriodStatusSql } from '../academic/calendar/period-status';
import type { Row } from '../ojt-registration/windows/window.types';
import { reservedSeats } from './capacity/position-capacity.repository';

export const recruitmentSchemaReady = async (c:PoolClient):Promise<boolean> => (await c.query(`SELECT to_regclass('public."RecruitmentCampaigns"') IS NOT NULL
 AND (SELECT count(*) FROM pg_attribute WHERE attrelid=to_regclass('public."RecruitmentWindows"')
 AND attname=ANY(ARRAY['CampaignID','RoundNumber','ResultsFinalizedAt','ResultsFinalizedBy','ResultsSummary']) AND NOT attisdropped)=5
 AND EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public."OJTRegistrationWindows"') AND attname='RecruitmentRoundID' AND NOT attisdropped)
 AND EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public."RecruitmentCampaigns"') AND attname='ScheduleVersion' AND NOT attisdropped) AS ready`)).rows[0].ready===true;

export const responseExpiryReady = async (c:PoolClient):Promise<boolean> => (await c.query(`SELECT to_regprocedure('public."ExpireRecruitmentResponses"()') IS NOT NULL AS ready`)).rows[0].ready;

export const expireResponses = async (c:PoolClient) => c.query('SELECT public."ExpireRecruitmentResponses"()');

export const postRoundForUpdate = async (c:PoolClient,id:number) => (await c.query(`SELECT w.*,ap."Kind",ap."Status" AS "PeriodStatus",o."AcademicPeriodID" AS "LinkedPeriodID",
 clock_timestamp() AS "DatabaseNow" FROM "RecruitmentPosts" p
 JOIN "RecruitmentWindows" w ON w."WindowID"=p."WindowID"
 JOIN "AcademicPeriods" ap ON ap."AcademicPeriodID"=w."AcademicPeriodID"
 JOIN "OJTSemesters" o ON o."OJTSemesterID"=w."OJTSemesterID" WHERE p."PostID"=$1 FOR UPDATE OF w`,[id])).rows[0];

export const overlappingRound = async (c:PoolClient,periodId:number,semesterId:number,start:Date,end:Date,excludeId:number|null) => (await c.query(`SELECT "WindowID","Name","StartsAt","EndsAt" FROM "RecruitmentWindows"
 WHERE ("AcademicPeriodID"=$1 OR "OJTSemesterID"=$2) AND ($5::int IS NULL OR "WindowID"<>$5)
 AND "StartsAt"<$4 AND "EndsAt">$3 LIMIT 1`,[periodId,semesterId,start,end,excludeId])).rows[0];

export const multiRoundSchemaReady = async (c:PoolClient):Promise<boolean> => (await c.query(`SELECT to_regprocedure('public."RecruitmentRoundPolicyVersion"()') IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public."RecruitmentWindows"')
 AND tgname='TR_RecruitmentRound' AND NOT tgisinternal) AS ready`)).rows[0].ready;

export { type Actor,type Row };

export async function findWindowRecord(c: PoolClient,id: number) {
 const w=(await c.query(`SELECT w.*,p."PeriodCode",p."Name" AS "PeriodName",p."Kind",p."Status" AS "PeriodStatus",
 ${academicPeriodStatusSql('p')} AS "CalendarStatus",
 p."EndDate" AS "PeriodEndDate",o."AcademicPeriodID" AS "LinkedPeriodID",clock_timestamp() AS "DatabaseNow",
 official."Name" AS "OfficialSemesterName"
 FROM "RecruitmentWindows" w JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=w."AcademicPeriodID"
 JOIN "OJTSemesters" o ON o."OJTSemesterID"=w."OJTSemesterID"
 LEFT JOIN "OJTSemesters" official ON official."OJTSemesterID"=w."OfficialOJTSemesterID"
 WHERE w."WindowID"=$1 FOR UPDATE OF w`,[id])).rows[0];

 return w;
}

export const postSelect=`SELECT p.*,w."AcademicPeriodID",ap."PeriodCode",e."Name" AS "CompanyName",
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',pos."PositionID",'code',pos."RecruitmentCode",'title',pos."Title",
 'description',pos."Description",'requiredSkills',pos."RequiredSkills",'preferredSkills',pos."PreferredSkills",'suitableMajors',pos."SuitableMajors",'otherRequirements',pos."OtherRequirements",'capacity',pos."Capacity",'remainingSlots',GREATEST(0,pos."Capacity"-public."RecruitmentOccupiedSlots"(pos."PositionID")),'status',pos."Status",'location',pos."Location",'workMode',pos."WorkMode") ORDER BY pos."PositionID")
 FROM "RecruitmentPostPositions" pp JOIN "InternshipPositions" pos ON pos."PositionID"=pp."PositionID" WHERE pp."PostID"=p."PostID"),'[]'::jsonb) AS positions
 FROM "RecruitmentPosts" p JOIN "Enterprises" e ON e."EnterpriseID"=p."EnterpriseID"
 LEFT JOIN "RecruitmentWindows" w ON w."WindowID"=p."WindowID"
 LEFT JOIN "AcademicPeriods" ap ON ap."AcademicPeriodID"=w."AcademicPeriodID"`;

export async function findPostRecord(c:PoolClient,id:number,companyId:number|null,lock=false) {
 const p=(await c.query(`${postSelect} WHERE p."PostID"=$1 AND ($2::int IS NULL OR p."EnterpriseID"=$2)${lock?' FOR UPDATE OF p':''}`,[id,companyId])).rows[0];

 return p;
}

export async function closeUnusedPositions(c:PoolClient,positionIds?:number[]) {
 await c.query(`UPDATE "InternshipPositions" pos SET "Status"='CLOSED'
 WHERE pos."Status"='OPEN' AND (pos."PositionID"=ANY($1::int[]) OR ($1::int[] IS NULL
 AND EXISTS(SELECT 1 FROM "RecruitmentPostPositions" pp WHERE pp."PositionID"=pos."PositionID")))
 AND NOT EXISTS(SELECT 1 FROM "RecruitmentPostPositions" pp JOIN "RecruitmentPosts" p ON p."PostID"=pp."PostID"
 WHERE pp."PositionID"=pos."PositionID" AND p."Status"='PUBLISHED' AND (p."DeadlineAt" IS NULL OR p."DeadlineAt">clock_timestamp()))`,[positionIds??null]);
}

export async function hasUnpublishedPosition(c:PoolClient,positionId:number) {
 const blocked=await c.query(`SELECT 1 FROM "RecruitmentPostPositions" pp JOIN "RecruitmentPosts" p ON p."PostID"=pp."PostID"
 WHERE pp."PositionID"=$1 AND p."WindowID" IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM "RecruitmentPostPositions" active JOIN "RecruitmentPosts" post ON post."PostID"=active."PostID"
 WHERE active."PositionID"=$1 AND post."Status"='PUBLISHED' AND (post."DeadlineAt" IS NULL OR post."DeadlineAt">clock_timestamp())) LIMIT 1`,[positionId]);
 return Boolean(blocked.rowCount);
}

export const publicPositionSelect=`SELECT p."PositionID" AS id,p."EnterpriseID" AS "enterpriseId",e."Name" AS "enterpriseName",p."OJTSemesterID" AS "ojtSemesterId",p."Title" AS title,p."Description" AS description,p."RequiredSkills" AS "requiredSkills",p."PreferredSkills" AS "preferredSkills",p."SuitableMajors" AS "suitableMajors",p."OtherRequirements" AS "otherRequirements",p."Capacity" AS capacity,GREATEST(0,p."Capacity"-${reservedSeats('p')}) AS "remainingSlots",post."PostID" AS "postId",post."DeadlineAt" AS "deadlineAt",post."Benefits" AS benefits,post."ApplicationInstructions" AS "applicationInstructions"
 FROM "InternshipPositions" p JOIN "Enterprises" e ON e."EnterpriseID"=p."EnterpriseID"
 JOIN LATERAL (SELECT rp.* FROM "RecruitmentPostPositions" pp JOIN "RecruitmentPosts" rp ON rp."PostID"=pp."PostID" WHERE pp."PositionID"=p."PositionID" AND rp."Status"='PUBLISHED' AND rp."ArchivedAt" IS NULL AND rp."DeadlineAt">clock_timestamp() ORDER BY rp."PostID" DESC LIMIT 1) post ON true
 WHERE p."Status"='OPEN' AND p."DeletedAt" IS NULL AND p."ArchivedAt" IS NULL AND e."Status"='ACTIVE' AND e."DeletedAt" IS NULL`;

export const recordApplicationEvent = (client:PoolClient, params:any[]) => client.query('INSERT INTO "ApplicationEvents" ("ApplicationID","Action","ActorID","Snapshot","Reason") VALUES ($1,$2,$3,$4,$5)', params);
