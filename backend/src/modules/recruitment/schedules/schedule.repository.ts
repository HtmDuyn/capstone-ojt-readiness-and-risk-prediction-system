import type { PoolClient } from 'pg';
import { scheduleColumns } from './schedule-policy';

export const scheduleSchemaReady = async (c:PoolClient) => (await c.query(`SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='RecruitmentWindows' AND column_name='OpenedAt') AS ready`)).rows[0].ready;

export const enableScheduleEdit = (c:PoolClient) => c.query(`SELECT set_config('app.qhdn_schedule_edit','on',true)`);

export const expandCampaignWindow = (c:PoolClient,id:number,start:Date,end:Date) => c.query(`UPDATE "RecruitmentCampaigns" SET "StartsAt"=LEAST("StartsAt",$2::timestamptz),"EndsAt"=GREATEST("EndsAt",$3::timestamptz) WHERE "CampaignID"=$1`,[id,start,end]);

export const updateRecruitmentWindow = (c:PoolClient,id:number,name:string,after:Record<string,any>,actor:number) => c.query(`UPDATE "RecruitmentWindows" SET "Name"=$2,"StartsAt"=$3,"EndsAt"=$4,
 "PostingStartsAt"=$5,"PostingEndsAt"=$6,"ApplicationStartsAt"=$7,"ApplicationEndsAt"=$8,
 "ResultsStartsAt"=$9,"ResultsEndsAt"=$10,"UpdatedBy"=$11,"UpdatedAt"=now() WHERE "WindowID"=$1`,
 [id,name,after.StartsAt,after.EndsAt,...Object.values(scheduleColumns).map(col=>after[col]),actor]);

export const updateIntakeWindow = (c:PoolClient,id:number,name:string,start:Date,end:Date) => c.query(`UPDATE "OJTRegistrationWindows" SET "Name"=$2,"StartsAt"=$3,"EndsAt"=$4,"UpdatedAt"=now() WHERE "RecruitmentRoundID"=$1`,[id,name,start,end]);

export const updatePostDeadline = (c:PoolClient,id:number,end:Date) => c.query(`UPDATE "RecruitmentPosts" SET "DeadlineAt"=$2,"UpdatedAt"=now() WHERE "WindowID"=$1 AND "Status" IN ('PUBLISHED','DRAFT','PENDING_REVIEW')`,[id,end]);

export const syncCampaignWindow = (c:PoolClient,id:number) => c.query(`UPDATE "RecruitmentCampaigns" SET "StartsAt"=(SELECT min("StartsAt") FROM "RecruitmentWindows" WHERE "CampaignID"=$1),"EndsAt"=(SELECT max("EndsAt") FROM "RecruitmentWindows" WHERE "CampaignID"=$1) WHERE "CampaignID"=$1`,[id]);

export const draftWindowUsed = async (c:PoolClient,id:number) => (await c.query(`SELECT EXISTS(SELECT 1 FROM "RecruitmentPosts" WHERE "WindowID"=$1)
 OR EXISTS(SELECT 1 FROM "AccountImportBatches" WHERE "RecruitmentWindowID"=$1)
 OR EXISTS(SELECT 1 FROM "OJTRegistrations" r JOIN "OJTRegistrationWindows" w ON w."WindowID"=r."WindowID" WHERE w."RecruitmentRoundID"=$1) AS used`,[id])).rows[0].used;

export const deleteIntakeWindow = (c:PoolClient,id:number) => c.query('DELETE FROM "OJTRegistrationWindows" WHERE "RecruitmentRoundID"=$1',[id]);

export const deleteRecruitmentWindow = (c:PoolClient,id:number) => c.query('DELETE FROM "RecruitmentWindows" WHERE "WindowID"=$1',[id]);

export const remainingCampaignDates = async (c:PoolClient,id:number) => (await c.query('SELECT min("StartsAt") AS start,max("EndsAt") AS "end" FROM "RecruitmentWindows" WHERE "CampaignID"=$1',[id])).rows[0];

export const setCampaignDates = (c:PoolClient,id:number,start:Date,end:Date) => c.query('UPDATE "RecruitmentCampaigns" SET "StartsAt"=$2,"EndsAt"=$3 WHERE "CampaignID"=$1',[id,start,end]);

export const deleteCampaign = (c:PoolClient,id:number) => c.query('DELETE FROM "RecruitmentCampaigns" WHERE "CampaignID"=$1',[id]);
