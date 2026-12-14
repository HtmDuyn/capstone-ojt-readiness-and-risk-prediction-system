import { currentProgramSemesterSql } from '../../students/profiles/student-semester.sql';
import type { PoolClient } from 'pg';
import { academicPeriodStatusSql } from '../../academic/calendar/period-status';
import { postSelect } from '../../recruitment/recruitment.repository';
import { cvMetadataSql } from '../../students/cv/cv.repository';
import { companySemesterCapacitySql } from '../decisions/bulk-acceptance.repository';
import { activeRecruitmentWindowSql,enterpriseSemesterStatusSql,visibleEnterpriseRecruitmentRoundSql,visibleEnterpriseSemester } from './enterprise-periods';

export type CandidateFilters = {
 candidateId?:number; studentId?:number; academicYearId?:number; ojtSemesterId?:number;
 ojtSemesterIds?:number[]; plannedInternship?: boolean; positionId?:number; decision?:'PENDING'|'ACCEPTED'|'REJECTED';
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
    AND review_round."OJTSemesterID"=r."OJTSemesterID"
  LEFT JOIN "InternshipAssignments" candidate_assignment ON candidate_assignment."CoordinationID"=co."CoordinationID"
  LEFT JOIN "OJTSemesters" official_term ON official_term."OJTSemesterID"=CASE WHEN candidate_assignment."AssignmentID" IS NOT NULL
    THEN COALESCE(candidate_assignment."OfficialOJTSemesterID",r."OJTSemesterID")
    ELSE COALESCE(review_round."OfficialOJTSemesterID",review_intake."OfficialOJTSemesterID",r."OJTSemesterID") END
  LEFT JOIN "AcademicPeriods" official_period ON official_period."AcademicPeriodID"=official_term."AcademicPeriodID"`;

const candidateFields = `CASE WHEN co."Decision"<>'PENDING' THEN false ELSE NOT EXISTS(
 SELECT 1 FROM "JobApplications" ja JOIN "RecruitmentPosts" post ON post."PostID"=ja."PostID"
 JOIN "RecruitmentWindows" rw ON rw."WindowID"=post."WindowID"
 JOIN "AcademicPeriods" rp ON rp."AcademicPeriodID"=rw."AcademicPeriodID" JOIN "OJTSemesters" rt ON rt."OJTSemesterID"=rw."OJTSemesterID"
 WHERE ja."ApplicationID"=co."ApplicationID" AND rw."CampaignID" IS NOT NULL AND rw."ResultsStartsAt" IS NOT NULL
 AND (rp."Kind"<>'SEMESTER' OR rp."Status" IN ('CLOSED','ARCHIVED') OR rt."AcademicPeriodID"<>rw."AcademicPeriodID" OR rw."Status"<>'OPEN' OR rw."ResultsFinalizedAt" IS NOT NULL OR clock_timestamp()<rw."ResultsStartsAt" OR clock_timestamp()>=rw."ResultsEndsAt")
 ) END AS "canRespond",co."CoordinationID" AS id,co."Source" AS source,(SELECT receipt."ReceivedAt" FROM "OJTActualReceipts" receipt WHERE receipt."CoordinationID"=co."CoordinationID") AS "receivedAt",co."EnterpriseID" AS "companyId",co."CoordinatedBy" AS "coordinatedBy",jsonb_build_object('id',r."RegistrationID",'status',r."Status",'registeredAt',r."RegisteredAt") AS registration,r."StudentID" AS "studentId",r."OJTSemesterID" AS "ojtSemesterId",co."PositionID" AS "positionId",co."ApplicationID" AS "applicationId",r."RegistrationID" AS "registrationId",${student} AS student,${position} AS position,
  COALESCE(co."Decision",'PENDING') AS decision,co."CoordinatedAt" AS "introducedAt",
  co."DecisionAt" AS "decisionAt",co."RejectReason" AS "rejectReason",
  official_term."Name" AS "officialSemesterName",
  (${enterpriseSemesterStatusSql('official_period','official_term')}) AS "officialSemesterStatus",
  CASE WHEN review_round."WindowID" IS NULL THEN NULL ELSE jsonb_build_object(
    'id',review_round."WindowID",'name',review_round."Name",'officialSemesterName',
    (SELECT target."Name" FROM "OJTSemesters" target WHERE target."OJTSemesterID"=review_round."OfficialOJTSemesterID"),
    'resultsStartsAt',review_round."ResultsStartsAt",'resultsEndsAt',review_round."ResultsEndsAt") END AS "recruitmentRound",
  NOT EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."CoordinationID">co."CoordinationID") AS "isLatestCoordination"`;

export async function candidateRows(c:PoolClient,companyId:number,filters:CandidateFilters,page?:Page){
    const args:unknown[]=[companyId];
    const where=['co."EnterpriseID"=$1','r."OJTSemesterID" IN (SELECT "OJTSemesterID" FROM scoped_semesters)'];
    const semesterWhere:string[]=[];
    const matchingWhere:string[]=[];
    const bind=(value:unknown)=>{args.push(value);return '$'+args.length;};
    const add=(sql:string,value:unknown)=>{where.push(sql.replace('?',bind(value)));};
    const addSemester=(sql:string,value:unknown)=>{semesterWhere.push(sql.replace('?',bind(value)));};
    if(filters.candidateId)add('co."CoordinationID"=?',filters.candidateId);
    if(filters.studentId!==undefined)add('r."StudentID"=?',filters.studentId);
    if(!filters.candidateId)where.push(`NOT EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."RegistrationID"=co."RegistrationID" AND newer."EnterpriseID"=co."EnterpriseID" AND newer."CoordinationID">co."CoordinationID")`);
    if(filters.academicYearId!==undefined)addSemester('scope_term."AcademicYearID"=?',filters.academicYearId);
    if(filters.ojtSemesterIds!==undefined)addSemester('scope_term."OJTSemesterID"=ANY(?::int[])',filters.ojtSemesterIds);
    if(filters.ojtSemesterId!==undefined)addSemester('scope_term."OJTSemesterID"=?',filters.ojtSemesterId);
    if(filters.positionId!==undefined)add('co."PositionID"=?',filters.positionId);
    if(filters.plannedInternship)where.push(`(${academicPeriodStatusSql('official_period')})='PLANNED' AND official_period."AcademicPeriodID" IS NOT NULL`);
    if(filters.decision!==undefined)matchingWhere.push(`decision=${bind(filters.decision)}`);
    if(filters.search!==undefined){
      const search=bind('%'+filters.search+'%');
      matchingWhere.push(`(student_code ILIKE ${search} OR student_name ILIKE ${search})`);
    }
    const roundId = typeof filters.roundId === 'number' ? bind(filters.roundId) : undefined;
    if (roundId) where.push(`review_round."WindowID"=${roundId}`);
    else if (filters.roundId === 'unlinked') where.push('review_round."WindowID" IS NULL');
    const paging=page?`LIMIT ${bind(page.limit)} OFFSET ${bind(page.offset)}`:'';
    // Tổng hợp theo kỳ và đợt đang xem, trước khi lọc trạng thái, tìm kiếm và phân trang bảng.
    const { rows } = await c.query(`
      WITH requested_semesters AS MATERIALIZED (
        SELECT scope_term."OJTSemesterID" FROM "OJTSemesters" scope_term
        ${semesterWhere.length ? `WHERE ${semesterWhere.join(' AND ')}` : ''}
      ), scoped_semesters AS MATERIALIZED (
        SELECT requested."OJTSemesterID" FROM requested_semesters requested WHERE ${visibleEnterpriseSemester('requested."OJTSemesterID"')}
      ), scoped_candidates AS MATERIALIZED (
        SELECT co."CoordinationID" AS id, r."StudentID" AS student_id, s."StudentCode" AS student_code,
          u."FullName" AS student_name, COALESCE(co."Decision",'PENDING') AS decision, co."CoordinatedAt" AS coordinated_at,
          review_round."WindowID" AS round_id
        ${candidateFrom} WHERE ${where.join(' AND ')}
      ), matching AS MATERIALIZED (
        SELECT id FROM scoped_candidates ${matchingWhere.length ? `WHERE ${matchingWhere.join(' AND ')}` : ''}
      ), candidate_summary AS (
        SELECT count(*) AS total, count(*) FILTER (WHERE decision='ACCEPTED') AS accepted,
          count(*) FILTER (WHERE decision='REJECTED') AS rejected
        FROM (SELECT DISTINCT ON (student_id) decision FROM scoped_candidates
          ORDER BY student_id, coordinated_at DESC NULLS LAST, id DESC) latest
      ), slot_summary AS (
        SELECT COALESCE(sum(GREATEST(0, quota.capacity - quota."currentCount")),0) AS remaining
        FROM scoped_semesters sem
        CROSS JOIN LATERAL (${companySemesterCapacitySql('$1', 'sem."OJTSemesterID"')}) quota
        ${roundId ? `WHERE EXISTS (SELECT 1 FROM "RecruitmentWindows" selected_round
          WHERE selected_round."WindowID"=${roundId} AND selected_round."OJTSemesterID"=sem."OJTSemesterID")` : ''}
      ), page_ids AS (
        SELECT id FROM matching ORDER BY id DESC ${paging}
      ), round_options AS (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('id',round."WindowID"::text,'name',round."Name")
          ORDER BY round."StartsAt" DESC,round."WindowID" DESC),'[]'::jsonb) AS items
        FROM "RecruitmentWindows" round JOIN requested_semesters USING("OJTSemesterID")
        WHERE ${visibleEnterpriseRecruitmentRoundSql('round')}
        ${filters.plannedInternship && !roundId ? 'AND EXISTS (SELECT 1 FROM scoped_candidates scoped WHERE scoped.round_id=round."WindowID")' : ''}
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
        CASE WHEN item.id IS NULL OR item.id=(SELECT max(id) FROM page_ids) THEN round_options.items END AS "roundOptions",
        CASE WHEN item.id IS NULL OR item.id=(SELECT max(id) FROM page_ids) THEN
          jsonb_build_object('totalStudents',candidate_summary.total,'accepted',candidate_summary.accepted,
            'rejected',candidate_summary.rejected,'remainingSlots',slot_summary.remaining) END AS "candidateSummary"
      FROM (SELECT count(*)::int AS count FROM matching) totals
      CROSS JOIN candidate_summary CROSS JOIN slot_summary CROSS JOIN round_options LEFT JOIN page_items item ON true
      ORDER BY item.id DESC
    `, args);
return rows;
}

export async function postsByIds(c:PoolClient,postIds:number[],companyId:number){
    const posts=postIds.length?(await c.query(postSelect+' WHERE p."PostID"=ANY($1::int[]) AND p."EnterpriseID"=$2',[postIds,companyId])).rows:[];
return posts;
}
