import type { PoolClient } from 'pg';
import { recruitmentAccessSql } from '../../eligibility/recruitment-roster/recruitment-roster.repository';
import { cvMetadataSql } from '../cv/cv.repository';
import { opportunityListSql,studentOpportunitySql } from './student-opportunity.repository';

export const activeStudentForActor = async (c:PoolClient,studentId:number|null|undefined,userId:number) => (await c.query(`SELECT s.*,u."Email",u."Phone" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" WHERE ${studentId!=null?'s."StudentID"=$1 AND s."UserID"=$2':'s."UserID"=$1'} AND s."DeletedAt" IS NULL AND s."Status"='ACTIVE' AND u."Status"='ACTIVE'`,studentId!=null?[studentId,userId]:[userId])).rows[0];

export const lockStudent = (c:PoolClient,id:number) => c.query('SELECT "StudentID" FROM "Students" WHERE "StudentID"=$1 FOR UPDATE',[id]);

export const lockedRegistrationWindow = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "OJTRegistrationWindows" WHERE "WindowID"=$1 FOR UPDATE',[id])).rows[0];

export const databaseNow = async (c:PoolClient) => (await c.query('SELECT clock_timestamp() AS now')).rows[0].now as Date;

export const studentScope = async (c:PoolClient,id:number) => (await c.query(`SELECT s."ProgramID",t."SpecializationID",p."CohortID",p."GroupCode"
 FROM "Students" s LEFT JOIN "TrainingPrograms" t ON t."ProgramID"=s."ProgramID"
 LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID" WHERE s."StudentID"=$1`,[id])).rows[0];

export const lockedPostPosition = async (c:PoolClient,positionId:number,postId:number) => (await c.query(`SELECT p.*,post."EnterpriseID" AS "PostEnterpriseID",post."Status" AS "PostStatus",post."WindowID" AS "PostWindowID",post."DeadlineAt",e."Status" AS "CompanyStatus" FROM "InternshipPositions" p JOIN "RecruitmentPostPositions" pp ON pp."PositionID"=p."PositionID" JOIN "RecruitmentPosts" post ON post."PostID"=pp."PostID" JOIN "Enterprises" e ON e."EnterpriseID"=p."EnterpriseID" WHERE p."PositionID"=$1 AND post."PostID"=$2 FOR UPDATE OF p,post,e`,[positionId,postId])).rows[0];

export const lockedRegistrationId = async (c:PoolClient,studentId:number,semesterId:number) => (await c.query('SELECT "RegistrationID" FROM "OJTRegistrations" WHERE "StudentID"=$1 AND "OJTSemesterID"=$2 FOR UPDATE',[studentId,semesterId])).rows[0]?.RegistrationID;

export const latestCoordination = async (c:PoolClient,registrationId:number) => (await c.query('SELECT * FROM "StudentEnterpriseCoordination" WHERE "RegistrationID"=$1 ORDER BY "CoordinationID" DESC LIMIT 1 FOR UPDATE',[registrationId])).rows[0]??null;

export const previousPositionApplication = async (c:PoolClient,registrationId:number,postId:number,positionId:number) => (await c.query('SELECT "ApplicationID" FROM "JobApplications" WHERE "RegistrationID"=$1 AND "PostID"=$2 AND "PositionID"=$3 LIMIT 1',[registrationId,postId,positionId])).rows[0];

export const applicationSelect=`SELECT a."ApplicationID" AS id,a."RegistrationID" AS "registrationId",a."StudentID" AS "studentId",s."StudentCode" AS "studentCode",u."FullName" AS "fullName",
 a."OJTSemesterID" AS "ojtSemesterId",a."PostID" AS "postId",a."PositionID" AS "positionId",a."EnterpriseID" AS "companyId",a."CVFileID" AS "cvFileId",a."OfficialCheckID" AS "officialCheckId",a."CoverLetter" AS "coverLetter",a."Status" AS status,a."AppliedAt" AS "appliedAt",a."UpdatedAt" AS "updatedAt",a."ReviewNote" AS "reviewNote",
 jsonb_build_object('id',e."EnterpriseID",'name',e."Name",'address',e."Address",'contactEmail',e."ContactEmail") AS company,
 jsonb_build_object('id',p."PositionID",'code',p."RecruitmentCode",'title',p."Title",'requiredSkills',p."RequiredSkills",'preferredSkills',p."PreferredSkills",'suitableMajors',p."SuitableMajors",'otherRequirements',p."OtherRequirements",'description',p."Description",'status',p."Status",'capacity',p."Capacity",'remainingSlots',GREATEST(0,p."Capacity"-public."RecruitmentOccupiedSlots"(p."PositionID"))) AS position,
 jsonb_build_object('id',post."PostID",'title',post."Title",'deadlineAt',post."DeadlineAt",'status',post."Status") AS post,
 CASE WHEN cv."CVFileID" IS NULL THEN NULL ELSE ${cvMetadataSql('cv')} END AS cv,
 a."CertificateLinks" AS certificates,
 a."ApplicationSnapshot" AS "applicationSnapshot",
 r."Status" AS "registrationStatus",EXISTS(SELECT 1 FROM (${recruitmentAccessSql}) h WHERE h."StudentID"=r."StudentID" AND h."OJTSemesterID"=r."OJTSemesterID") AS "handedOff",
 (SELECT jsonb_build_object('id',co."CoordinationID",'decision',co."Decision",'rejectReason',co."RejectReason",'coordinatedAt',co."CoordinatedAt",'assignmentId',ass."AssignmentID",'assignmentStatus',ass."Status") FROM "StudentEnterpriseCoordination" co LEFT JOIN "InternshipAssignments" ass ON ass."CoordinationID"=co."CoordinationID" WHERE co."ApplicationID"=a."ApplicationID" ORDER BY co."CoordinationID" DESC LIMIT 1) AS coordination
 FROM "JobApplications" a JOIN "OJTRegistrations" r ON r."RegistrationID"=a."RegistrationID" JOIN "Students" s ON s."StudentID"=a."StudentID" JOIN "Users" u ON u."UserID"=s."UserID" JOIN "InternshipPositions" p ON p."PositionID"=a."PositionID" JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID" JOIN "RecruitmentPosts" post ON post."PostID"=a."PostID" LEFT JOIN "StudentCVFiles" cv ON cv."CVFileID"=a."CVFileID"`;

export const applicationById = async (c:PoolClient,id:number) => (await c.query(applicationSelect+' WHERE a."ApplicationID"=$1',[id])).rows[0];

export const createOjtRegistration = async (c:PoolClient,args:unknown[]) => (await c.query(`INSERT INTO "OJTRegistrations"
 ("StudentID","OJTSemesterID","WindowID","ProgramID","Application","Status","SubmittedBy","RegisteredAt","PathwaySnapshot")
 VALUES ($1,$2,$3,$4,$5,'SUBMITTED',$6,now(),$7) RETURNING "RegistrationID"`,args)).rows[0];

export const resubmitOjtRegistration = (c:PoolClient,args:unknown[]) => c.query(`UPDATE "OJTRegistrations" SET "WindowID"=$2,"Status"='SUBMITTED',"Application"=$3,"SubmittedBy"=$4,"RegisteredAt"=now(),"UpdatedAt"=now(),"ReviewCheckID"=NULL,"ReviewedBy"=NULL,"ReviewedAt"=NULL,"ReviewReason"=NULL WHERE "RegistrationID"=$1`,args);

export const hasActiveAssignment = async (c:PoolClient,registrationId:number) => !!(await c.query(`SELECT 1 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID" WHERE co."RegistrationID"=$1 AND COALESCE(UPPER(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')`,[registrationId])).rowCount;

export const createJobApplication = async (c:PoolClient,args:unknown[]) => (await c.query(`INSERT INTO "JobApplications" ("RegistrationID","StudentID","OJTSemesterID","PostID","PositionID","EnterpriseID","CVFileID","OfficialCheckID","CoverLetter") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING "ApplicationID"`,args)).rows[0].ApplicationID as number;

export const setCertificates = (c:PoolClient,id:number,certificates:unknown) => c.query('UPDATE "JobApplications" SET "CertificateLinks"=$2 WHERE "ApplicationID"=$1',[id,JSON.stringify(certificates)]);

export const setSnapshot = (c:PoolClient,id:number,snapshot:unknown) => c.query('UPDATE "JobApplications" SET "ApplicationSnapshot"=$2 WHERE "ApplicationID"=$1',[id,JSON.stringify(snapshot)]);

export const createCoordination = async (c:PoolClient,args:unknown[]) => (await c.query(`INSERT INTO "StudentEnterpriseCoordination"
 ("RegistrationID","EnterpriseID","PositionID","CoordinatedBy","Decision","ApplicationID","OJTSemesterID","PreviousCoordinationID")
 VALUES ($1,$2,$3,$4,'PENDING',$5,$6,$7) RETURNING "CoordinationID"`,args)).rows[0];

export const applicationPage = async (c:PoolClient,filters:Record<string,unknown>,ownStudentId:number|null,limit:number,offset:number) => {
 const args:unknown[]=[],where:string[]=[];
 if(ownStudentId!==null){args.push(ownStudentId);where.push(`a."StudentID"=$${args.length}`);}
 for(const [key,col] of Object.entries({studentId:'StudentID',applicationId:'ApplicationID',registrationId:'RegistrationID',ojtSemesterId:'OJTSemesterID',companyId:'EnterpriseID',positionId:'PositionID',status:'Status'}))if(filters[key]!==undefined){args.push(filters[key]);where.push(`a."${col}"=$${args.length}`);}
 const sql=applicationSelect+(where.length?' WHERE '+where.join(' AND '):'');
 const total=(await c.query(`SELECT count(*)::int AS n FROM (${sql}) x`,args)).rows[0].n;
 const items=(await c.query(sql+` ORDER BY a."ApplicationID" DESC LIMIT $${args.length+1} OFFSET $${args.length+2}`,[...args,limit,offset])).rows;
 return {items,total};
};

export const generalOpportunities = async (c:PoolClient,studentId:number,limit:number,offset:number) => {
 const args=[null,studentId,null];
 const total=(await c.query(`SELECT count(*)::int AS n FROM (${studentOpportunitySql}) x`,args)).rows[0].n;
 const rows=(await c.query(studentOpportunitySql+' ORDER BY post."PublishedAt" DESC NULLS LAST,post."PostID" DESC,p."PositionID" LIMIT $4 OFFSET $5',[...args,limit,offset])).rows;
 return {rows,total};
};

export const opportunityWindow = async (c:PoolClient,id:number) => (await c.query(`SELECT w.*,clock_timestamp() AS "Now",
 (rw."Status" IN ('OPEN','CLOSED') AND rw."StartsAt"<=statement_timestamp()
 AND (rw."Status"='CLOSED' OR rw."EndsAt"<=statement_timestamp())
 AND w."Status" IN ('OPEN','CLOSED') AND w."StartsAt"<=statement_timestamp()) AS "HistoricalRound"
 FROM "OJTRegistrationWindows" w LEFT JOIN "RecruitmentWindows" rw ON rw."WindowID"=w."RecruitmentRoundID"
 AND rw."OJTSemesterID"=w."OJTSemesterID" WHERE w."WindowID"=$1`,[id])).rows[0];

export const studentRegistration = async (c:PoolClient,studentId:number,semesterId:number) => (await c.query('SELECT * FROM "OJTRegistrations" WHERE "StudentID"=$1 AND "OJTSemesterID"=$2',[studentId,semesterId])).rows[0]??null;

export const opportunityStudentScope = async (c:PoolClient,id:number) => (await c.query(`SELECT t."SpecializationID",p."CohortID",p."GroupCode"
 FROM "Students" s LEFT JOIN "TrainingPrograms" t ON t."ProgramID"=s."ProgramID"
 LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID" WHERE s."StudentID"=$1`,[id])).rows[0];

export const scopedOpportunities = async (c:PoolClient,semesterId:number,studentId:number,roundId:number|null,historical:boolean,limit:number,offset:number) => {
 const sql=opportunityListSql(historical),args=[semesterId,studentId,roundId];
 const total=(await c.query(`SELECT count(*)::int AS n FROM (${sql}) x`,args)).rows[0].n;
 const rows=(await c.query(sql+' ORDER BY post."PublishedAt" DESC NULLS LAST,post."PostID" DESC,p."PositionID" LIMIT $4 OFFSET $5',[...args,limit,offset])).rows;
 return {rows,total};
};

export const scopedMatchingOpportunities = async (c:PoolClient,semesterId:number,studentId:number,roundId:number|null,historical:boolean,limit:number,offset:number):Promise<{rows:Record<string,any>[];total:number}> => {
 const sql=opportunityListSql(historical);
 const result=(await c.query(`WITH filtered AS MATERIALIZED (${sql}), paged AS (
   SELECT * FROM filtered ORDER BY id,"postId" LIMIT $4 OFFSET $5
 ) SELECT (SELECT count(*)::int FROM filtered) AS total,
   COALESCE((SELECT jsonb_agg(to_jsonb(paged) ORDER BY id,"postId") FROM paged),'[]'::jsonb) AS rows`,
 [semesterId,studentId,roundId,limit,offset])).rows[0];
 return {rows:result.rows,total:result.total};
};
