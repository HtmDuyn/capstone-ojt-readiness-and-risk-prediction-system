import type { PoolClient } from 'pg';

export const carryForwardFunctionExists = (client:PoolClient) => client.query(`SELECT to_regprocedure('public."CarryForwardRecruitmentPosts"(integer)') IS NOT NULL AS ready`);

export const extendRecruitmentCampaign = (client:PoolClient, params:any[]) => client.query(`UPDATE "RecruitmentCampaigns" SET "EndsAt"=GREATEST("EndsAt",$2::timestamptz) WHERE "CampaignID"=$1`, params);

export const saveRecruitmentSchedule = (client:PoolClient, params:any[]) => client.query(`UPDATE "RecruitmentWindows" SET "PostingEndsAt"=$2,"ApplicationEndsAt"=$3,"ResultsEndsAt"=$4,"EndsAt"=$4,"UpdatedBy"=$5,"UpdatedAt"=now() WHERE "WindowID"=$1`, params);

export const extendRegistrationWindow = (client:PoolClient, params:any[]) => client.query(`UPDATE "OJTRegistrationWindows" SET "EndsAt"=$2,"UpdatedAt"=now() WHERE "RecruitmentRoundID"=$1`, params);

export const extendPostDeadline = (client:PoolClient, params:any[]) => client.query(`UPDATE "RecruitmentPosts" SET "DeadlineAt"=$2,"UpdatedAt"=now() WHERE "WindowID"=$1 AND "Status"='PUBLISHED'`, params);
