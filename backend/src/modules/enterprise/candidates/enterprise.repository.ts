import { currentProgramSemesterSql } from '../../students/profiles/student-semester.sql';
import type { PoolClient } from 'pg';
import { postSelect } from '../../recruitment/recruitment.repository';
import { cvMetadataSql } from '../../students/cv/cv.repository';
import { activeRecruitmentWindowSql,enterpriseSemesterStatusSql,visibleEnterpriseRecruitmentRoundSql,visibleEnterpriseSemester } from './enterprise-periods';

export type CandidateFilters = {
 candidateId?:number; studentId?:number; academicYearId?:number; ojtSemesterId?:number;
 ojtSemesterIds?:number[]; positionId?:number; decision?:'PENDING'|'ACCEPTED'|'REJECTED';
 search?:string; roundId?:number|'unlinked';
};

export type Page = {limit:number;offset:number};

export const candidateCV = async (c:PoolClient,candidateId:number,companyId:number) => (await c.query(`SELECT
 COALESCE(cvfile."FileName",legacy."Filename") AS "FileName",cvfile."Content",legacy."EncryptedContent"
 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
 JOIN "JobApplications" ja ON ja."ApplicationID"=co."ApplicationID" AND ja."RegistrationID"=r."RegistrationID" AND ja."StudentID"=r."StudentID" AND ja."EnterpriseID"=co."EnterpriseID"
 LEFT JOIN "StudentCVFiles" cvfile ON cvfile."CVFileID"=ja."CVFileID" AND cvfile."StudentID"=r."StudentID"
 LEFT JOIN "StudentCVVersions" legacy ON legacy."CVID"=ja."CVID" AND legacy."StudentID"=r."StudentID"
 WHERE co."CoordinationID"=$1 AND co."EnterpriseID"=$2 AND ${visibleEnterpriseSemester('r."OJTSemesterID"')}`,[candidateId,companyId])).rows[0];

export const dashboardCandidateSummary = async (c:PoolClient,companyId:number|null) => (await c.query(`WITH latest AS (
 SELECT co."CoordinationID",co."PositionID",co."CoordinatedAt",co."Decision",r."StudentID" FROM "StudentEnterpriseCoordination" co
 JOIN "OJTRegistrations" r USING ("RegistrationID") WHERE co."EnterpriseID"=$1 AND ${visibleEnterpriseSemester('r."OJTSemesterID"')}
 AND NOT EXISTS (SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."CoordinationID">co."CoordinationID")
 ), pending AS (
 SELECT l."CoordinationID" AS id,l."CoordinatedAt" AS "introducedAt",u."FullName" AS "fullName",s."StudentCode" AS "studentCode",p."Title" AS "positionTitle"
 FROM latest l JOIN "Students" s USING ("StudentID") JOIN "Users" u ON u."UserID"=s."UserID" JOIN "InternshipPositions" p USING ("PositionID")
 WHERE COALESCE(l."Decision",'PENDING')='PENDING' AND NOT EXISTS (SELECT 1 FROM "OJTActualReceipts" receipt WHERE receipt."CoordinationID"=l."CoordinationID" AND receipt."ReceivedAt" IS NOT NULL)
 ORDER BY l."CoordinatedAt" DESC NULLS LAST,id DESC LIMIT 10)
 SELECT (SELECT count(DISTINCT "StudentID")::int FROM latest WHERE "Decision"='REJECTED') AS "rejectedCount",
 COALESCE(jsonb_agg(to_jsonb(pending) ORDER BY "introducedAt" DESC NULLS LAST,id DESC),'[]') AS items FROM pending`,[companyId])).rows[0];

export const candidatePeriods = async (c:PoolClient,companyId:number) => {
 const periodStatus=`CASE WHEN ${activeRecruitmentWindowSql('o."OJTSemesterID"')} THEN 'ACTIVE' ELSE ${enterpriseSemesterStatusSql('ap','o')} END`;
 const items=(await c.query(`SELECT DISTINCT ay."AcademicYearID" AS "academicYearId",ay."YearCode" AS "academicYearCode",
 o."OJTSemesterID" AS "ojtSemesterId",o."SemesterCode" AS "semesterCode",o."Name" AS "semesterName",
 o."AcademicPeriodID" AS "academicPeriodId",ap."Name" AS "academicPeriodName",(${periodStatus}) AS "periodStatus",
 o."StartDate" AS "startDate",o."EndDate" AS "endDate" FROM "OJTSemesters" o
 JOIN "AcademicYears" ay ON ay."AcademicYearID"=o."AcademicYearID"
 LEFT JOIN "AcademicPeriods" ap ON ap."AcademicPeriodID"=o."AcademicPeriodID"
 WHERE (${periodStatus}) IN ('ACTIVE','CLOSED') AND (
 EXISTS(SELECT 1 FROM "RecruitmentWindows" round WHERE round."OJTSemesterID"=o."OJTSemesterID" AND ${visibleEnterpriseRecruitmentRoundSql('round')})
 OR EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
 WHERE co."EnterpriseID"=$1 AND r."OJTSemesterID"=o."OJTSemesterID"
 AND NOT EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."EnterpriseID"=co."EnterpriseID" AND newer."CoordinationID">co."CoordinationID")))
 ORDER BY ay."YearCode" DESC,o."StartDate" DESC,o."OJTSemesterID" DESC`,[companyId])).rows;
 const academicYears=(await c.query(`SELECT "AcademicYearID" AS id,"YearCode" AS code FROM "AcademicYears"
 WHERE EXTRACT(YEAR FROM "StartDate")<=EXTRACT(YEAR FROM statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')
 ORDER BY "StartDate" DESC,"AcademicYearID" DESC`)).rows;
 return {items,academicYears};
};

const applicationCertificates='ja."CertificateLinks"';

export const position = `jsonb_build_object('id',p."PositionID",'code',p."RecruitmentCode",'location',p."Location",'workMode',p."WorkMode",'title',p."Title",'description',p."Description",'requiredSkills',p."RequiredSkills",'preferredSkills',p."PreferredSkills",'suitableMajors',p."SuitableMajors",'otherRequirements',p."OtherRequirements",'ojtSemesterId',p."OJTSemesterID")`;

export const student = `jsonb_build_object(
    'id',s."StudentID",
    'studentCode',s."StudentCode",
    'fullName',u."FullName",
    'email',u."Email",
    'phone',u."Phone",
    'status',s."Status",
    'accountStatus',u."Status",
    'programId',s."ProgramID",
    'programCode',(SELECT tp."ProgramCode" FROM "TrainingPrograms" tp WHERE tp."ProgramID"=s."ProgramID"),
    'programName',(SELECT tp."ProgramName" FROM "TrainingPrograms" tp WHERE tp."ProgramID"=s."ProgramID"),
    'enrollmentYear',s."EnrollmentYear",
    'currentSemester',(SELECT ${currentProgramSemesterSql('sap')} FROM "StudentAcademicPlacements" sap WHERE sap."StudentID"=s."StudentID"),
    'cohortId',(SELECT sap."CohortID" FROM "StudentAcademicPlacements" sap WHERE sap."StudentID"=s."StudentID"),
    'groupCode',(SELECT sap."GroupCode" FROM "StudentAcademicPlacements" sap WHERE sap."StudentID"=s."StudentID")
  )`;

const cvMetadata = `jsonb_build_object(
    'id',cv."CVID",
    'studentId',cv."StudentID",
    'filename',cv."Filename",
    'fileName',cv."Filename",
    'mimeType',cv."MimeType",
    'sizeBytes',cv."SizeBytes",
    'size',cv."SizeBytes",
    'sha256',cv."Sha256",
    'createdAt',cv."CreatedAt",
    'uploadedAt',cv."CreatedAt"
  )`;

export const applicationDetails = `(SELECT jsonb_build_object('id',ja."ApplicationID",'postId',ja."PostID",'coverLetter',ja."CoverLetter",'certificates',${applicationCertificates},'appliedAt',ja."AppliedAt",'status',ja."Status",
  'skills',COALESCE((SELECT extraction."Profile"->'skills' FROM "StudentCVExtractions" extraction
    WHERE extraction."StudentID"=r."StudentID" AND extraction."CVFileID"=ja."CVFileID" AND extraction."Status"='CONFIRMED'
    ORDER BY extraction."ConfirmedAt" DESC NULLS LAST,extraction."AnalysisID" DESC LIMIT 1),'[]'::jsonb),
  'cv',CASE WHEN cvfile."CVFileID" IS NOT NULL THEN ${cvMetadataSql('cvfile')} || jsonb_build_object('filename',cvfile."FileName",'sizeBytes',octet_length(cvfile."Content")) WHEN cv."CVID" IS NOT NULL THEN ${cvMetadata} ELSE NULL END)
  FROM "JobApplications" ja LEFT JOIN "StudentCVFiles" cvfile ON cvfile."CVFileID"=ja."CVFileID" AND cvfile."StudentID"=r."StudentID"
  LEFT JOIN "StudentCVVersions" cv ON cv."CVID"=ja."CVID" AND cv."StudentID"=r."StudentID"
  WHERE ja."ApplicationID"=co."ApplicationID" AND ja."StudentID"=r."StudentID" AND ja."EnterpriseID"=co."EnterpriseID")`;

const candidateFrom = `FROM "StudentEnterpriseCoordination" co
  JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
  JOIN "Students" s ON s."StudentID"=r."StudentID"
  JOIN "Users" u ON u."UserID"=s."UserID"
  JOIN "InternshipPositions" p ON p."PositionID"=co."PositionID"
  LEFT JOIN "JobApplications" review_application ON review_application."ApplicationID"=co."ApplicationID"
  LEFT JOIN "RecruitmentPosts" review_post ON review_post."PostID"=review_application."PostID"
  LEFT JOIN "OJTRegistrationWindows" review_intake ON review_intake."WindowID"=r."WindowID"
  LEFT JOIN "RecruitmentWindows" review_round
    ON review_round."WindowID"=COALESCE(review_post."WindowID",review_intake."RecruitmentRoundID")
    AND review_round."OJTSemesterID"=r."OJTSemesterID"`;

const candidateFields = `CASE WHEN co."Decision"<>'PENDING' THEN false ELSE NOT EXISTS(
 SELECT 1 FROM "JobApplications" ja JOIN "RecruitmentPosts" post ON post."PostID"=ja."PostID"
 JOIN "RecruitmentWindows" rw ON rw."WindowID"=post."WindowID"
 JOIN "AcademicPeriods" rp ON rp."AcademicPeriodID"=rw."AcademicPeriodID" JOIN "OJTSemesters" rt ON rt."OJTSemesterID"=rw."OJTSemesterID"
 WHERE ja."ApplicationID"=co."ApplicationID" AND rw."CampaignID" IS NOT NULL AND rw."ResultsStartsAt" IS NOT NULL
 AND (rp."Kind"<>'SEMESTER' OR rp."Status" IN ('CLOSED','ARCHIVED') OR rt."AcademicPeriodID"<>rw."AcademicPeriodID" OR rw."Status"<>'OPEN' OR rw."ResultsFinalizedAt" IS NOT NULL OR clock_timestamp()<rw."ResultsStartsAt" OR clock_timestamp()>=rw."ResultsEndsAt")
 ) END AS "canRespond",co."CoordinationID" AS id,co."Source" AS source,(SELECT receipt."ReceivedAt" FROM "OJTActualReceipts" receipt WHERE receipt."CoordinationID"=co."CoordinationID") AS "receivedAt",co."EnterpriseID" AS "companyId",co."CoordinatedBy" AS "coordinatedBy",jsonb_build_object('id',r."RegistrationID",'status',r."Status",'registeredAt',r."RegisteredAt") AS registration,r."StudentID" AS "studentId",r."OJTSemesterID" AS "ojtSemesterId",co."PositionID" AS "positionId",co."ApplicationID" AS "applicationId",r."RegistrationID" AS "registrationId",${student} AS student,${position} AS position,
  COALESCE(co."Decision",'PENDING') AS decision,co."CoordinatedAt" AS "introducedAt",
  co."DecisionAt" AS "decisionAt",co."RejectReason" AS "rejectReason",
  CASE WHEN review_round."WindowID" IS NULL THEN NULL ELSE jsonb_build_object(
    'id',review_round."WindowID",'name',review_round."Name",
    'resultsStartsAt',review_round."ResultsStartsAt",'resultsEndsAt',review_round."ResultsEndsAt") END AS "recruitmentRound",
  NOT EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."CoordinationID">co."CoordinationID") AS "isLatestCoordination"`;

export async function candidateRows(c:PoolClient,companyId:number,filters:CandidateFilters,page?:Page){
    const args:unknown[]=[companyId];
    const where=['co."EnterpriseID"=$1',visibleEnterpriseSemester('r."OJTSemesterID"')];
    const bind=(value:unknown)=>{args.push(value);return '$'+args.length;};
    const add=(sql:string,value:unknown)=>{where.push(sql.replace('?',bind(value)));};
    // Round options remain calendar metadata, independent of search/decision.
    const roundWhere=[visibleEnterpriseRecruitmentRoundSql('round')];
    const addRound=(sql:string,value:unknown)=>{roundWhere.push(sql.replace('?',bind(value)));};
    if(filters.candidateId)add('co."CoordinationID"=?',filters.candidateId);
    if(filters.studentId!==undefined)add('r."StudentID"=?',filters.studentId);
    if(!filters.candidateId)where.push(`NOT EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."EnterpriseID"=co."EnterpriseID" AND newer."CoordinationID">co."CoordinationID")`);
    if(filters.academicYearId!==undefined){
      add('EXISTS(SELECT 1 FROM "OJTSemesters" o WHERE o."OJTSemesterID"=r."OJTSemesterID" AND o."AcademicYearID"=?)',filters.academicYearId);
      addRound('term."AcademicYearID"=?',filters.academicYearId);
    }
    if(filters.ojtSemesterIds!==undefined){
      add('r."OJTSemesterID"=ANY(?::int[])',filters.ojtSemesterIds);
      addRound('round."OJTSemesterID"=ANY(?::int[])',filters.ojtSemesterIds);
    }
    if(filters.ojtSemesterId!==undefined)addRound('round."OJTSemesterID"=?',filters.ojtSemesterId);
    if(filters.ojtSemesterId!==undefined)add('r."OJTSemesterID"=?',filters.ojtSemesterId);
    if(filters.positionId!==undefined)add('co."PositionID"=?',filters.positionId);
    if(filters.decision!==undefined)add(`COALESCE(co."Decision",'PENDING')=?`,filters.decision);
    if(filters.search!==undefined){const search=bind('%'+filters.search+'%');where.push(`(s."StudentCode" ILIKE ${search} OR u."FullName" ILIKE ${search})`);}
    if(filters.roundId!==undefined){
      if(filters.roundId==='unlinked')where.push('review_round."WindowID" IS NULL');
      else add('review_round."WindowID"=?',filters.roundId);
    }
    const paging=page?`LIMIT ${bind(page.limit)} OFFSET ${bind(page.offset)}`:'';
    const { rows } = await c.query(`
      WITH matching AS MATERIALIZED (
        SELECT co."CoordinationID" AS id ${candidateFrom} WHERE ${where.join(' AND ')}
      ), page_ids AS (
        SELECT id FROM matching ORDER BY id DESC ${paging}
      ), round_options AS (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('id',round."WindowID"::text,'name',round."Name")
          ORDER BY round."StartsAt" DESC,round."WindowID" DESC),'[]'::jsonb) AS items
        FROM "RecruitmentWindows" round JOIN "OJTSemesters" term USING("OJTSemesterID")
        WHERE ${roundWhere.join(' AND ')}
      ), page_items AS (
        SELECT ${candidateFields},
          COALESCE((SELECT ja."ApplicationSnapshot"->'application' FROM "JobApplications" ja
            WHERE ja."ApplicationID"=co."ApplicationID"),r."Application")-'cvUrl' AS application,
          ${applicationDetails} AS "jobApplication",
          COALESCE((SELECT jsonb_agg(jsonb_build_object('name',skill."SkillName",'level',ss."Level") ORDER BY skill."SkillName")
            FROM "StudentMatchingSkills" ss JOIN "MatchingSkills" skill ON skill."SkillID"=ss."SkillID"
            WHERE ss."StudentID"=r."StudentID"),'[]'::jsonb) AS skills
        ${candidateFrom} JOIN page_ids selected ON selected.id=co."CoordinationID"
      )
      SELECT item.*, totals.count AS "matchingTotal",
        CASE WHEN item.id IS NULL OR item.id=(SELECT max(id) FROM page_ids) THEN round_options.items END AS "roundOptions"
      FROM (SELECT count(*)::int AS count FROM matching) totals
      CROSS JOIN round_options LEFT JOIN page_items item ON true
      ORDER BY item.id DESC
    `, args);
return rows;
}

export async function postsByIds(c:PoolClient,postIds:number[],companyId:number){
    const posts=postIds.length?(await c.query(postSelect+' WHERE p."PostID"=ANY($1::int[]) AND p."EnterpriseID"=$2',[postIds,companyId])).rows:[];
return posts;
}
