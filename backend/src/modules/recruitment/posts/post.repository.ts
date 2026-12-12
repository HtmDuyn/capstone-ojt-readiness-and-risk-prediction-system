import type { PoolClient } from 'pg';
import { visibleEnterpriseSemester } from '../../enterprise/candidates/enterprise-periods';
import { postSelect } from '../recruitment.repository';

type Filters={companyId:number|null;postId?:number;windowId?:number;academicPeriodId?:number;status?:string;enterpriseOnly:boolean};

export async function listPosts(c:PoolClient,filters:Filters,limit:number,offset:number){
 const args:unknown[]=[],where:string[]=[];
 const add=(condition:string,value:unknown)=>{args.push(value);where.push(condition.replace('?', '$'+args.length));};
 if(filters.companyId!==null)add('p."EnterpriseID"=?',filters.companyId);
 if(filters.enterpriseOnly)where.push(visibleEnterpriseSemester('p."OJTSemesterID"'));
 if(filters.postId!==undefined)add('p."PostID"=?',filters.postId);
 if(filters.windowId!==undefined)add('p."WindowID"=?',filters.windowId);
 if(filters.academicPeriodId!==undefined)add('w."AcademicPeriodID"=?',filters.academicPeriodId);
 if(filters.status!==undefined)add(`CASE WHEN p."Status"='PUBLISHED' AND p."DeadlineAt"<=clock_timestamp() THEN 'CLOSED' ELSE p."Status" END=?`,filters.status);
 const sql=postSelect+(where.length?' WHERE '+where.join(' AND '):'');
 const total=(await c.query(`SELECT count(*)::int AS n FROM (${sql}) posts`,args)).rows[0].n;
 const rows=(await c.query(`${sql} ORDER BY COALESCE(p."PublishedAt",p."CreatedAt") DESC,p."PostID" DESC LIMIT $${args.length+1} OFFSET $${args.length+2}`,[...args,limit,offset])).rows;
 return {total,rows};
}

export const activeEnterpriseExists = async (c:PoolClient,id:number) => (await c.query('SELECT 1 FROM "Enterprises" WHERE "EnterpriseID"=$1 AND "Status"=\'ACTIVE\' AND "DeletedAt" IS NULL',[id])).rowCount;

export const reviewPost = (c:PoolClient,id:number,status:string,userId:number,reason:string,deadline:unknown) => c.query(`UPDATE "RecruitmentPosts" SET "Status"=$2::varchar,"ReviewedBy"=$3,"ReviewedAt"=now(),"ReviewReason"=$4,"UpdatedAt"=now(),
 "PublishedAt"=CASE WHEN $2::varchar='PUBLISHED' THEN now() ELSE "PublishedAt" END,"DeadlineAt"=$5 WHERE "PostID"=$1`,[id,status,userId,reason,deadline]);

export const openPostPositions = (c:PoolClient,id:number) => c.query(`UPDATE "InternshipPositions" pos SET "Status"='OPEN' FROM "RecruitmentPostPositions" pp WHERE pp."PositionID"=pos."PositionID" AND pp."PostID"=$1 AND pos."DeletedAt" IS NULL`,[id]);

export const expireWindows = (c:PoolClient) => c.query(`UPDATE "RecruitmentWindows" SET "Status"='CLOSED',"UpdatedAt"=now() WHERE "Status"='OPEN' AND "EndsAt"<=clock_timestamp()`);

export const expirePosts = (c:PoolClient) => c.query(`UPDATE "RecruitmentPosts" SET "Status"='CLOSED',"UpdatedAt"=now() WHERE "Status"='PUBLISHED' AND "DeadlineAt"<=clock_timestamp()`);
