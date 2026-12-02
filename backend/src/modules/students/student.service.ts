import { enrichListRows } from '../../shared/list-context';
import { calculatedEligibilitySql, latestOjt202PassedSql } from '../eligibility/frontend-results.service';
import { currentCVSql } from './cv.service';
import { assignPlacementWithClient } from '../academic/academic.service';
import { query } from '../../config/database';
import type { PoolClient } from 'pg';
import { academicTransaction, audit } from '../academic/academic.repository';
import { invalid, pagination, positiveId, inputObject, requiredText, optionalText, enumValue, resultValues, batchId } from './student.validation';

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
export async function student(id: number) {
  const row = (await query(`${studentSelect} WHERE s."StudentID"=$1 AND s."DeletedAt" IS NULL`,[id])).rows[0];
  if (!row) throw invalid('Student not found.',404,'STUDENT_NOT_FOUND');
  return row;
}
export async function listStudents(params: Record<string,unknown>, exporting=false):Promise<{total:number;items:Record<string,any>[];page:number;limit:number}> {
  const p = pagination(params,['search','status','programId','majorId','cohortId','groupCode','enrollmentYear','currentSemester','importedOnly','importBatchId']);
  const args: unknown[] = [], conditions: string[] = ['s."DeletedAt" IS NULL'];
  const add = (sql: string,v: unknown) => { args.push(v); conditions.push(sql.replace('?',`$${args.length}`)); };
  const importedOnly = params.importedOnly === undefined ? false : enumValue(params.importedOnly, ['true','false'], 'importedOnly') === 'true';
  if (importedOnly || params.importBatchId !== undefined) {
    let scope = '';
    if (params.importBatchId !== undefined) {
      args.push(batchId(params.importBatchId));
      scope = ` AND imported."BatchID"=$${args.length}::bigint`;
    }
    // EXISTS keeps one student row even when the same profile was imported repeatedly.
    conditions.push(`EXISTS (SELECT 1 FROM "AccountImportRows" imported JOIN "AccountImportBatches" batch ON batch."BatchID"=imported."BatchID" WHERE imported."UserID"=s."UserID" AND batch."Kind"='STUDENT'${scope})`);
  }
  if (params.search !== undefined) { args.push(`%${requiredText(params.search,'search',100)}%`); const n=args.length; conditions.push(`(s."StudentCode" ILIKE $${n} OR u."FullName" ILIKE $${n} OR u."Email" ILIKE $${n})`); }
  if (params.status !== undefined) add('s."Status"=?',requiredText(params.status,'status',30));
  if (params.groupCode !== undefined) add('p."GroupCode"=?',enumValue(params.groupCode,['A','B','C','D'],'groupCode'));
  if (params.currentSemester !== undefined) {
    const value = params.currentSemester;
    if ((typeof value !== 'number' && typeof value !== 'string') || !/^[0-9]$/.test(String(value))) throw invalid('currentSemester must be an integer between 0 and 9.');
    add('s."CurrentSemester"=?',Number(value));
  }
  for (const [key,col] of Object.entries({programId:'s."ProgramID"',majorId:'tp."SpecializationID"',cohortId:'p."CohortID"',enrollmentYear:'s."EnrollmentYear"'})) if (params[key] !== undefined) add(`${col}=?`,positiveId(params[key],key));
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  const row = (await query(`WITH filtered AS (${studentSelect}${where}), paged AS (SELECT * FROM filtered ORDER BY id LIMIT $${args.length+1} OFFSET $${args.length+2}) SELECT (SELECT count(*)::int FROM filtered) AS total,COALESCE(jsonb_agg(to_jsonb(paged) ORDER BY id) FILTER (WHERE id IS NOT NULL),'[]'::jsonb) AS items FROM paged`,[...args,exporting?10001:p.limit,exporting?0:p.offset])).rows[0];
  if(exporting&&row.total>10000)throw invalid('Narrow export to at most 10000 students.',422,'EXPORT_TOO_LARGE');
  return {total:row.total,items:await enrichListRows({query},row.items),page:p.page,limit:p.limit};
}

// Compact projection for the education progress table. Academic history and GPA
// calculations are fetched by their dedicated, on-demand endpoints.
export async function listStudentProgress(params: Record<string,unknown>) {
  const p=pagination(params,[]);
  const result=await query(`WITH progress_rows AS (
    SELECT s."StudentID" AS id,s."StudentCode" AS "studentCode",u."FullName" AS "fullName",
      c."CohortCode" AS "cohortCode",tp."ProgramCode" AS "curriculumCode",
      s."CurrentSemester" AS "currentSemester",placement."ActualSemester" AS "actualSemester","StudentCourseSemesterTag"(s."StudentID") AS "courseSemesterTag",
      current_period."Name" AS "currentTerm",current_period."StartDate" AS "currentTermStartDate",
      CASE WHEN cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN cache."Gpa" END AS "cachedGpa",
      CASE WHEN cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN cache."GpaScale" END AS "cachedGpaScale",
      CASE WHEN cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN cache."EarnedCredits" END AS "cachedEarnedCredits",
      CASE WHEN cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" THEN cache."TotalCredits" END AS "cachedTotalCredits",
      (cache."StudentID" IS NOT NULL AND NOT cache."IsDirty" AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID") AS "gpaLoaded",
      tp."TotalCredits" AS "programTotalCredits",${calculatedEligibilitySql('s')} AS "calculatedEligibility"
    FROM "Students" s
    JOIN "Users" u ON u."UserID"=s."UserID"
    LEFT JOIN "StudentAcademicPlacements" placement ON placement."StudentID"=s."StudentID"
    LEFT JOIN "Cohorts" c ON c."CohortID"=placement."CohortID"
    LEFT JOIN "TrainingPrograms" tp ON tp."ProgramID"=s."ProgramID"
    LEFT JOIN "StudentAcademicProgressCache" cache ON cache."StudentID"=s."StudentID"
    LEFT JOIN LATERAL (
      SELECT period."Name",period."StartDate" FROM "AcademicPeriods" period
      WHERE period."Kind"='SEMESTER' AND period."Status" NOT IN ('CLOSED','ARCHIVED')
        AND period."StartDate"<=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
        AND period."EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
      ORDER BY period."StartDate" DESC,period."AcademicPeriodID" DESC LIMIT 1
    ) current_period ON true
    WHERE s."DeletedAt" IS NULL
  ), paged AS (
    SELECT * FROM progress_rows ORDER BY id LIMIT $1 OFFSET $2
  )
  SELECT (SELECT count(*)::int FROM progress_rows) AS total,
    COALESCE(jsonb_agg(to_jsonb(paged) ORDER BY id) FILTER (WHERE id IS NOT NULL),'[]'::jsonb) AS items
  FROM paged`,[p.limit,p.offset]);
  const row=result.rows[0];
  const items=row.items.map((item:Record<string,any>)=>{
    const {programTotalCredits,curriculumCode,...summary}=item;
    return {...summary,program:curriculumCode===null?null:{code:curriculumCode,totalCredits:programTotalCredits}};
  });
  return {total:row.total,items,page:p.page,limit:p.limit};
}

export async function patchStudent(id: number, body: unknown, actorId: number) {
  const input=inputObject(body,['fullName','phone','status','programId','placement','reason']);
  const reason=requiredText(input.reason,'reason',2000);
  const fields: Record<string,unknown>={};
  if ('status' in input) fields.Status=enumValue(input.status,['ACTIVE','INACTIVE','SUSPENDED','GRADUATED','DROPPED_OUT'],'status');
  if ('programId' in input) fields.ProgramID=input.programId===null ? null : positiveId(input.programId,'programId');
  const userFields: Record<string,unknown>={};
  if ('fullName' in input) userFields.FullName=requiredText(input.fullName,'fullName',100);
  if ('phone' in input) userFields.Phone=optionalText(input.phone,'phone',20);
  if (!Object.keys(fields).length && !Object.keys(userFields).length && input.placement===undefined) throw invalid('Provide at least one profile field.');
  return academicTransaction(async client => {
    const before=(await client.query('SELECT * FROM "Students" WHERE "StudentID"=$1 AND "DeletedAt" IS NULL FOR UPDATE',[id])).rows[0];
    if (!before) throw invalid('Student not found.',404,'STUDENT_NOT_FOUND');
    const beforeUser=(await client.query('SELECT "FullName","Phone" FROM "Users" WHERE "UserID"=$1 FOR UPDATE',[before.UserID])).rows[0];
    for (const [table,key,keyId,values] of [['Students','StudentID',id,fields],['Users','UserID',before.UserID,userFields]] as const) {
      const entries=Object.entries(values);
      if (entries.length) await client.query(`UPDATE "${table}" SET ${entries.map(([col],i)=>`"${col}"=$${i+2}`).join(',')}${table==='Users'?',"UpdatedAt"=now()':''} WHERE "${key}"=$1`,[keyId,...entries.map(([,v])=>v)]);
    }
    if(input.placement!==undefined) {
      const placement=inputObject(input.placement,['cohortId','groupCode','entryAcademicPeriodId','currentAcademicPeriodId']);
      if(!Object.keys(placement).length)throw invalid('Provide at least one placement field.');
      await assignPlacementWithClient(client,id,{...placement,reason},actorId);
    }
    await audit(client,actorId,'Students',id,'UPDATE_PROFILE',{...before,...beforeUser},{...before,...beforeUser,...fields,...userFields},reason);
    return (await client.query(`${studentSelect} WHERE s."StudentID"=$1`,[id])).rows[0];
  });
}
export const resultSelect = `SELECT r."ResultID" AS id,r."StudentID" AS "studentId",r."CourseID" AS "courseId",c."CourseCode" AS "courseCode",c."CourseName" AS "courseName",r."AcademicPeriodID" AS "academicPeriodId",p."PeriodCode" AS "periodCode",p."Name" AS "periodName",p."Kind" AS "periodKind",p."StartDate" AS "periodStartDate",p."EndDate" AS "periodEndDate",r."AcademicYearID" AS "academicYearId",r."SemesterTaken" AS "semesterTaken",r."AttemptNumber" AS "attemptNumber",r."Score"::float8 AS score,r."GradePoints"::float8 AS "gradePoints",r."Grade" AS grade,r."Status" AS status,r."SourceReference" AS "sourceReference",r."OJTResultID" AS "ojtResultId",r."RecordedBy" AS "recordedBy",r."CreatedAt" AS "createdAt",r."UpdatedAt" AS "updatedAt" FROM "StudentCourseResults" r JOIN "Courses" c ON c."CourseID"=r."CourseID" LEFT JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=r."AcademicPeriodID"`;
export async function resultPeriod(client: PoolClient, studentId: number, periodId: number) {
  const period=(await client.query(`SELECT p.*,COALESCE(parent."StartDate",p."StartDate") AS "SemesterStart" FROM "AcademicPeriods" p LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=p."ParentPeriodID" WHERE p."AcademicPeriodID"=$1`,[periodId])).rows[0];
  if (!period) throw invalid('Academic period not found.');
  const stage=(await client.query('SELECT "StudentCurriculumSemester"($1,$2) AS stage',[studentId,periodId])).rows[0]?.stage;
  if(stage===null||stage===undefined)throw invalid('Map the cohort curriculum stage to this calendar semester before importing results.');
  return {academicYearId:period.AcademicYearID,semesterTaken:stage};
}
export async function patchResult(id: number, body: unknown, actorId: number) {
  const input=inputObject(body,['courseId','academicPeriodId','attemptNumber','score','grade','gradePoints','status','sourceReference','reason']);
  const reason=requiredText(input.reason,'reason',2000);
  if (Object.keys(input).length===1) throw invalid('Provide at least one result field.');
  return academicTransaction(async client => {
    const old=(await client.query('SELECT * FROM "StudentCourseResults" WHERE "ResultID"=$1 FOR UPDATE',[id])).rows[0];
    if (!old) throw invalid('Course result not found.',404,'RESULT_NOT_FOUND');
    if(old.OJTResultID)throw invalid('A synchronized official OJT grade is immutable.',409,'OFFICIAL_OJT_GRADE_IMMUTABLE');
    const values=resultValues({status:old.Status,score:old.Score===null?null:Number(old.Score),grade:old.Grade,gradePoints:old.GradePoints===null?null:Number(old.GradePoints),sourceReference:old.SourceReference,...input});
    const courseId=positiveId(input.courseId??old.CourseID,'courseId');
    const periodId=positiveId(input.academicPeriodId??old.AcademicPeriodID,'academicPeriodId');
    const attempt=positiveId(input.attemptNumber??old.AttemptNumber,'attemptNumber');
    if (attempt>100) throw invalid('attemptNumber must not exceed 100.');
    const period=await resultPeriod(client,old.StudentID,periodId);
    const after=(await client.query(`UPDATE "StudentCourseResults" SET "CourseID"=$2,"AcademicPeriodID"=$3,"AttemptNumber"=$4,"Score"=$5,"Grade"=$6,"GradePoints"=$7,"Status"=$8,"SourceReference"=$9,"AcademicYearID"=$10,"SemesterTaken"=$11,"RecordedBy"=$12,"UpdatedAt"=now() WHERE "ResultID"=$1 RETURNING *`,[id,courseId,periodId,attempt,values.score,values.grade,values.gradePoints,values.status,values.sourceReference,period.academicYearId,period.semesterTaken,actorId])).rows[0];
    await audit(client,actorId,'StudentCourseResults',id,'CORRECT_RESULT',old,after,reason);
    return (await client.query(`${resultSelect} WHERE r."ResultID"=$1`,[id])).rows[0];
  });
}
