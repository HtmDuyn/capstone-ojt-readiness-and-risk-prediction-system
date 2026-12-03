import { calculatedEligibilitySql,latestOjt202PassedSql } from '../eligibility/frontend-results.repository';
import { currentCVSql } from './cv.repository';
import { query } from '../../config/database';
import { enrichListRows } from '../list-context/list-context.repository';

export const enrichStudentListRows = (items: Record<string, any>[]) => enrichListRows({query},items);
import type { PoolClient } from 'pg';

export const progressAttempts = async (c:PoolClient,studentId:number,studyCutoff?:string|null) => (await c.query(`${resultSelect} WHERE r."StudentID"=$1${studyCutoff ? ' AND p."StartDate"<=$2::timestamp' : ''}`,studyCutoff ? [studentId,studyCutoff] : [studentId])).rows;

const systemCurrentAcademicPeriodSql = `(SELECT jsonb_build_object('id',period."AcademicPeriodID",'code',period."PeriodCode",'name',period."Name",'kind',period."Kind",'startDate',period."StartDate",'endDate',period."EndDate")
  FROM "AcademicPeriods" period
  WHERE period."Kind"='SEMESTER' AND period."Status" NOT IN ('CLOSED','ARCHIVED')
    AND period."StartDate"<=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
    AND period."EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
  ORDER BY period."StartDate" DESC,period."AcademicPeriodID" DESC LIMIT 1)`;

// Latest calculated result for the student's mapped OJT semester, separate from official confirmation.
const latestOjtCheckSql = `(SELECT jsonb_build_object('status',e."Status",'checkedAt',e."CheckedDate",'ojtSemesterId',e."OJTSemesterID",
 'isStale',e."CheckedDate"<GREATEST(u."UpdatedAt",p."UpdatedAt",(SELECT max(COALESCE(r."UpdatedAt",r."CreatedAt")) FROM "StudentCourseResults" r WHERE r."StudentID"=s."StudentID")))
 FROM "CohortCurriculumPeriods" target JOIN "OJTSemesters" term ON term."AcademicPeriodID"=target."AcademicPeriodID"
 JOIN "StudentOJTEligibility" e ON e."StudentID"=s."StudentID" AND e."OJTSemesterID"=term."OJTSemesterID"
 WHERE target."CohortID"=p."CohortID" AND target."GroupCode"=p."GroupCode" AND target."CurriculumSemester"=6
 ORDER BY e."CheckedDate" DESC LIMIT 1)`;

export const studentSelect = `SELECT s."StudentID" AS id,${calculatedEligibilitySql()} AS "calculatedEligibility",${currentCVSql('s."StudentID"')} AS cv,s."StudentCode" AS "studentCode",s."UserID" AS "userId",u."FullName" AS "fullName",u."Email" AS email,u."Phone" AS phone,u."Status" AS "accountStatus",s."ProgramID" AS "programId",s."EnrollmentYear" AS "enrollmentYear",s."CurrentSemester" AS "currentSemester","StudentCourseSemesterTag"(s."StudentID") AS "courseSemesterTag",${latestOjtCheckSql} AS "latestOjtCheck",s."Status" AS status,${latestOjt202PassedSql('s')} AS "hasPassedOjt202",p."CohortID" AS "cohortId",p."GroupCode" AS "groupCode",p."EntryAcademicPeriodID" AS "entryAcademicPeriodId",p."CurrentAcademicPeriodID" AS "currentAcademicPeriodId",p."ActualSemester" AS "actualSemester",CASE WHEN tp."ProgramID" IS NULL THEN NULL ELSE jsonb_build_object('id',tp."ProgramID",'code',tp."ProgramCode",'name',tp."ProgramName",'version',to_jsonb(tp)->'Version','status',to_jsonb(tp)->>'Status','totalCredits',tp."TotalCredits",'eligibilityCredits',(SELECT pec."Credits" FROM "ProgramEligibilityCredits" pec WHERE pec."ProgramID"=tp."ProgramID"),'majorId',tp."SpecializationID",'majorName',major."SpecializationName",'majorCode',major."SpecializationCode") END AS program,CASE WHEN cohort."CohortID" IS NULL THEN NULL ELSE jsonb_build_object('id',cohort."CohortID",'code',cohort."CohortCode",'name',cohort."Name") END AS cohort,CASE WHEN entry."AcademicPeriodID" IS NULL THEN NULL ELSE jsonb_build_object('id',entry."AcademicPeriodID",'code',entry."PeriodCode",'name',entry."Name",'kind',entry."Kind",'startDate',entry."StartDate",'endDate',entry."EndDate") END AS "entryAcademicPeriod",CASE WHEN current_period."AcademicPeriodID" IS NULL THEN NULL ELSE jsonb_build_object('id',current_period."AcademicPeriodID",'code',current_period."PeriodCode",'name',current_period."Name",'kind',current_period."Kind",'startDate',current_period."StartDate",'endDate',current_period."EndDate") END AS "currentAcademicPeriod",${systemCurrentAcademicPeriodSql} AS "systemCurrentAcademicPeriod",CASE WHEN academic_progress_cache."StudentID" IS NOT NULL AND NOT academic_progress_cache."IsDirty" AND academic_progress_cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN academic_progress_cache."Gpa" END AS "cachedGpa",CASE WHEN academic_progress_cache."StudentID" IS NOT NULL AND NOT academic_progress_cache."IsDirty" AND academic_progress_cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN academic_progress_cache."GpaScale" END AS "cachedGpaScale",CASE WHEN academic_progress_cache."StudentID" IS NOT NULL AND NOT academic_progress_cache."IsDirty" AND academic_progress_cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN academic_progress_cache."EarnedCredits" END AS "cachedEarnedCredits",CASE WHEN academic_progress_cache."StudentID" IS NOT NULL AND NOT academic_progress_cache."IsDirty" AND academic_progress_cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN academic_progress_cache."TotalCredits" END AS "cachedTotalCredits",(academic_progress_cache."StudentID" IS NOT NULL AND NOT academic_progress_cache."IsDirty" AND academic_progress_cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID") AS "gpaLoaded" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID" LEFT JOIN "TrainingPrograms" tp ON tp."ProgramID"=s."ProgramID" LEFT JOIN "Specializations" major ON major."SpecializationID"=tp."SpecializationID" LEFT JOIN "Cohorts" cohort ON cohort."CohortID"=p."CohortID" LEFT JOIN "AcademicPeriods" entry ON entry."AcademicPeriodID"=p."EntryAcademicPeriodID" LEFT JOIN "AcademicPeriods" current_period ON current_period."AcademicPeriodID"=p."CurrentAcademicPeriodID" LEFT JOIN "StudentAcademicProgressCache" academic_progress_cache ON academic_progress_cache."StudentID"=s."StudentID"`;

export const resultSelect = `SELECT r."ResultID" AS id,r."StudentID" AS "studentId",r."CourseID" AS "courseId",c."CourseCode" AS "courseCode",c."CourseName" AS "courseName",r."AcademicPeriodID" AS "academicPeriodId",p."PeriodCode" AS "periodCode",p."Name" AS "periodName",p."Kind" AS "periodKind",p."StartDate" AS "periodStartDate",p."EndDate" AS "periodEndDate",r."AcademicYearID" AS "academicYearId",r."SemesterTaken" AS "semesterTaken",r."AttemptNumber" AS "attemptNumber",r."Score"::float8 AS score,r."GradePoints"::float8 AS "gradePoints",r."Grade" AS grade,r."Status" AS status,r."SourceReference" AS "sourceReference",r."OJTResultID" AS "ojtResultId",r."RecordedBy" AS "recordedBy",r."CreatedAt" AS "createdAt",r."UpdatedAt" AS "updatedAt" FROM "StudentCourseResults" r JOIN "Courses" c ON c."CourseID"=r."CourseID" LEFT JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=r."AcademicPeriodID"`;

export const studentById = async (id:number,activeOnly=true,client?:PoolClient) => {
 const sql=`${studentSelect} WHERE s."StudentID"=$1${activeOnly?' AND s."DeletedAt" IS NULL':''}`;
 return (client?await client.query(sql,[id]):await query(sql,[id])).rows[0];
};
export type StudentFilters={importedOnly:boolean;importBatchId?:string|number;search?:string;status?:string;groupCode?:string;currentSemester?:number;programId?:number;majorId?:number;cohortId?:number;enrollmentYear?:number};
export async function studentPage(filters:StudentFilters,limit:number,offset:number){
 const args:unknown[]=[],conditions:string[]=['s."DeletedAt" IS NULL'];
 const add=(sql:string,value:unknown)=>{args.push(value);conditions.push(sql.replace('?',`$${args.length}`));};
 if(filters.importedOnly||filters.importBatchId!==undefined){let scope='';if(filters.importBatchId!==undefined){args.push(filters.importBatchId);scope=` AND imported."BatchID"=$${args.length}::bigint`;}
  conditions.push(`EXISTS (SELECT 1 FROM "AccountImportRows" imported JOIN "AccountImportBatches" batch ON batch."BatchID"=imported."BatchID" WHERE imported."UserID"=s."UserID" AND batch."Kind"='STUDENT'${scope})`);}
 if(filters.search!==undefined){args.push('%'+filters.search+'%');const n=args.length;conditions.push(`(s."StudentCode" ILIKE $${n} OR u."FullName" ILIKE $${n} OR u."Email" ILIKE $${n})`);}
 if(filters.status!==undefined)add('s."Status"=?',filters.status);
 if(filters.groupCode!==undefined)add('p."GroupCode"=?',filters.groupCode);
 if(filters.currentSemester!==undefined)add('s."CurrentSemester"=?',filters.currentSemester);
 for(const [key,col]of Object.entries({programId:'s."ProgramID"',majorId:'tp."SpecializationID"',cohortId:'p."CohortID"',enrollmentYear:'s."EnrollmentYear"'})){
  const value=filters[key as keyof StudentFilters];if(value!==undefined)add(`${col}=?`,value);
 }
 const where=' WHERE '+conditions.join(' AND ');
 return (await query(`WITH filtered AS (${studentSelect}${where}),paged AS (SELECT * FROM filtered ORDER BY id LIMIT $${args.length+1} OFFSET $${args.length+2}) SELECT (SELECT count(*)::int FROM filtered) AS total,COALESCE(jsonb_agg(to_jsonb(paged) ORDER BY id) FILTER (WHERE id IS NOT NULL),'[]'::jsonb) AS items FROM paged`,[...args,limit,offset])).rows[0];
}
export async function studentProgressPage(limit:number,offset:number){return (await query(`WITH progress_rows AS (
 SELECT s."StudentID" AS id,s."StudentCode" AS "studentCode",u."FullName" AS "fullName",c."CohortCode" AS "cohortCode",tp."ProgramCode" AS "curriculumCode",
 s."CurrentSemester" AS "currentSemester",placement."ActualSemester" AS "actualSemester","StudentCourseSemesterTag"(s."StudentID") AS "courseSemesterTag",
 current_period."Name" AS "currentTerm",current_period."StartDate" AS "currentTermStartDate",
 CASE WHEN cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN cache."Gpa" END AS "cachedGpa",
 CASE WHEN cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN cache."GpaScale" END AS "cachedGpaScale",
 CASE WHEN cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN cache."EarnedCredits" END AS "cachedEarnedCredits",
 CASE WHEN cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN cache."TotalCredits" END AS "cachedTotalCredits",
 (cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID") AS "gpaLoaded",
 tp."TotalCredits" AS "programTotalCredits",${calculatedEligibilitySql('s')} AS "calculatedEligibility"
 FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID"
 LEFT JOIN "StudentAcademicPlacements" placement ON placement."StudentID"=s."StudentID"
 LEFT JOIN "Cohorts" c ON c."CohortID"=placement."CohortID"
 LEFT JOIN "TrainingPrograms" tp ON tp."ProgramID"=s."ProgramID"
 LEFT JOIN "StudentAcademicProgressCache" cache ON cache."StudentID"=s."StudentID"
 LEFT JOIN LATERAL (SELECT period."Name",period."StartDate" FROM "AcademicPeriods" period
  WHERE period."Kind"='SEMESTER' AND period."Status" NOT IN ('CLOSED','ARCHIVED')
  AND period."StartDate"<=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
  AND period."EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
  ORDER BY period."StartDate" DESC,period."AcademicPeriodID" DESC LIMIT 1) current_period ON true
 WHERE s."DeletedAt" IS NULL),paged AS (SELECT * FROM progress_rows ORDER BY id LIMIT $1 OFFSET $2)
 SELECT (SELECT count(*)::int FROM progress_rows) AS total,COALESCE(jsonb_agg(to_jsonb(paged) ORDER BY id) FILTER (WHERE id IS NOT NULL),'[]'::jsonb) AS items FROM paged`,[limit,offset])).rows[0];}
export const lockedStudent = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "Students" WHERE "StudentID"=$1 AND "DeletedAt" IS NULL FOR UPDATE',[id])).rows[0];
export const lockedUserContact = async (c:PoolClient,userId:number) => (await c.query('SELECT "FullName","Phone" FROM "Users" WHERE "UserID"=$1 FOR UPDATE',[userId])).rows[0];
const studentColumns=new Set(['Status','ProgramID']),userColumns=new Set(['FullName','Phone']);
export async function updateProfileFields(c:PoolClient,id:number,userId:number,studentFields:Record<string,unknown>,userFields:Record<string,unknown>){
 for(const [table,key,keyId,values,allowed]of [['Students','StudentID',id,studentFields,studentColumns],['Users','UserID',userId,userFields,userColumns]] as const){
  const entries=Object.entries(values);if(entries.some(([col])=>!allowed.has(col)))throw new Error('Invalid profile column');
  if(entries.length)await c.query(`UPDATE "${table}" SET ${entries.map(([col],i)=>`"${col}"=$${i+2}`).join(',')}${table==='Users'? ',"UpdatedAt"=now()':''} WHERE "${key}"=$1`,[keyId,...entries.map(([,v])=>v)]);
 }
}
export const academicPeriod = async (c:PoolClient,id:number) => (await c.query(`SELECT p.*,COALESCE(parent."StartDate",p."StartDate") AS "SemesterStart" FROM "AcademicPeriods" p LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=p."ParentPeriodID" WHERE p."AcademicPeriodID"=$1`,[id])).rows[0];
export const curriculumStage = async (c:PoolClient,studentId:number,periodId:number) => (await c.query('SELECT "StudentCurriculumSemester"($1,$2) AS stage',[studentId,periodId])).rows[0]?.stage;
export const lockedCourseResult = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "StudentCourseResults" WHERE "ResultID"=$1 FOR UPDATE',[id])).rows[0];
export const updateCourseResult = async (c:PoolClient,args:unknown[]) => (await c.query(`UPDATE "StudentCourseResults" SET "CourseID"=$2,"AcademicPeriodID"=$3,"AttemptNumber"=$4,"Score"=$5,"Grade"=$6,"GradePoints"=$7,"Status"=$8,"SourceReference"=$9,"AcademicYearID"=$10,"SemesterTaken"=$11,"RecordedBy"=$12,"UpdatedAt"=now() WHERE "ResultID"=$1 RETURNING *`,args)).rows[0];
export const courseResultById = async (c:PoolClient,id:number) => (await c.query(`${resultSelect} WHERE r."ResultID"=$1`,[id])).rows[0];
