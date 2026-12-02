import type { PoolClient } from 'pg';
import { assignPlacementWithClient } from '../academic/academic.service';
import { audit } from '../academic/academic.repository';
import { inputObject, positiveId, requiredText, optionalText, enumValue, resultValues, invalid } from './student.validation';

async function resolveImportCohort(c: PoolClient, code: string, entryPeriodId: number | undefined, actorId: number): Promise<{ cohortId: number; entryId?: number }> {
  const cohortCode = code.trim().toUpperCase();
  if (!/^K\d{2}$/.test(cohortCode)) throw invalid('Mã khóa mới phải có dạng K23.');
  const existing = (await c.query('SELECT "CohortID" FROM "Cohorts" WHERE upper("CohortCode")=$1', [cohortCode])).rows[0];
  if (existing) return { cohortId: existing.CohortID };

  const enrollmentYear = 2004 + Number(cohortCode.slice(1));
  const entry = (await c.query(`SELECT "AcademicPeriodID" AS id,"StartDate" AS "startDate" FROM "AcademicPeriods"
    WHERE "Kind"='SEMESTER' AND "AcademicPeriodID"=COALESCE($1::int,
      (SELECT "AcademicPeriodID" FROM "AcademicPeriods" WHERE "PeriodCode"=$2))`,
    [entryPeriodId ?? null, `SPRING${enrollmentYear}`])).rows[0];
  if (!entry) throw invalid(`Khóa ${cohortCode} chưa có kỳ nhập học Spring ${enrollmentYear} trong lịch; hãy bổ sung kỳ này hoặc nhập cột Kỳ nhập học chuyên ngành.`);
  if (Number(entry.startDate.getFullYear()) < enrollmentYear) throw invalid(`Kỳ nhập học của ${cohortCode} phải từ năm ${enrollmentYear} trở đi.`);

  const periods = (await c.query(`SELECT "AcademicPeriodID" AS id FROM "AcademicPeriods"
    WHERE "Kind"='SEMESTER' AND "StartDate">=$1 ORDER BY "StartDate","AcademicPeriodID" LIMIT 10`, [entry.startDate])).rows;
  const created = (await c.query(`INSERT INTO "Cohorts" ("CohortCode","Name","EnrollmentYear","Status")
    VALUES ($1,$1,$2,'ACTIVE') RETURNING "CohortID"`, [cohortCode, enrollmentYear])).rows[0];
  const cohortId = created.CohortID;
  await c.query(`INSERT INTO "CohortGroups" ("CohortID","GroupCode","EntryAcademicPeriodID")
    SELECT $1, group_code, $2 FROM unnest(ARRAY['A','B','C','D']) AS group_code`, [cohortId, entry.id]);
  await c.query(`INSERT INTO "CohortCurriculumPeriods" ("CohortID","GroupCode","CurriculumSemester","AcademicPeriodID")
    SELECT $1, group_code, period.ordinality - 1, period.id
    FROM unnest(ARRAY['A','B','C','D']) AS group_code
    CROSS JOIN unnest($2::int[]) WITH ORDINALITY AS period(id, ordinality)`,
    [cohortId, periods.map(period => period.id)]);
  await audit(c, actorId, 'Cohorts', cohortId, 'CREATE', null, { cohortCode, enrollmentYear, entryAcademicPeriodId: entry.id }, 'Created during student import.');
  return { cohortId, entryId: entry.id };
}

// Profile and history share the provisioning transaction; one invalid row rolls back everything.
export async function importAcademicProfile(c: PoolClient, studentId: number, raw: unknown, actorId: number) {
  const b = inputObject(raw, ['programId','phone','status','placement','courseResults']);
  const programId = positiveId(b.programId, 'programId');
  const placement = inputObject(b.placement, ['cohortId','cohortCode','groupCode','entryAcademicPeriodId']);
  if (placement.cohortId === undefined && placement.cohortCode === undefined) throw invalid('cohortId or cohortCode is required.');
  const explicitEntryId = placement.entryAcademicPeriodId === undefined ? undefined : positiveId(placement.entryAcademicPeriodId, 'entryAcademicPeriodId');
  const resolvedCohort = placement.cohortId !== undefined
    ? { cohortId: positiveId(placement.cohortId, 'cohortId') }
    : await resolveImportCohort(c, requiredText(placement.cohortCode, 'cohortCode', 20), explicitEntryId, actorId);
  placement.cohortId = resolvedCohort.cohortId;
  if (resolvedCohort.entryId && !explicitEntryId) placement.entryAcademicPeriodId = resolvedCohort.entryId;
  delete placement.cohortCode;
  if (!Array.isArray(b.courseResults) || b.courseResults.length > 1000) throw invalid('courseResults must be an array of at most 1000 results.');
  const student = (await c.query('SELECT * FROM "Students" WHERE "StudentID"=$1 AND "DeletedAt" IS NULL FOR UPDATE', [studentId])).rows[0];
  if (!student) throw invalid('Student not found or deleted.', 409);
  const existingPlacement = (await c.query('SELECT "CohortID","GroupCode","EntryAcademicPeriodID","CurrentAcademicPeriodID" FROM "StudentAcademicPlacements" WHERE "StudentID"=$1', [studentId])).rows[0];
  const placementForAssignment: Record<string, unknown> = { ...placement, programId, reason:'Complete student import' };
  if (placementForAssignment.currentAcademicPeriodId == null && existingPlacement?.CurrentAcademicPeriodID != null)
    placementForAssignment.currentAcademicPeriodId = existingPlacement.CurrentAcademicPeriodID;
  if (placementForAssignment.currentAcademicPeriodId == null) {
    const currentPeriod = (await c.query(`SELECT "AcademicPeriodID" FROM "AcademicPeriods"
      WHERE "Kind"='SEMESTER' AND "Status" NOT IN ('CLOSED','ARCHIVED')
        AND "StartDate"<=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
        AND "EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
      ORDER BY "StartDate" DESC,"AcademicPeriodID" DESC LIMIT 1`)).rows[0];
    if (!currentPeriod) throw invalid('No current semester is configured in the academic calendar.');
    placementForAssignment.currentAcademicPeriodId = currentPeriod.AcademicPeriodID;
    if (resolvedCohort.entryId) {
      const entryIsLater = (await c.query(`SELECT entry."StartDate">current_period."StartDate" AS later
        FROM "AcademicPeriods" entry CROSS JOIN "AcademicPeriods" current_period
        WHERE entry."AcademicPeriodID"=$1 AND current_period."AcademicPeriodID"=$2`,
        [resolvedCohort.entryId, currentPeriod.AcademicPeriodID])).rows[0]?.later;
      if (entryIsLater) placementForAssignment.currentAcademicPeriodId = resolvedCohort.entryId;
    }
  }
  const placementUnchanged = existingPlacement
    && Number(student.ProgramID) === programId
    && Number(existingPlacement.CohortID) === Number(placement.cohortId)
    && existingPlacement.GroupCode === placement.groupCode
    && Number(existingPlacement.EntryAcademicPeriodID) === Number(placementForAssignment.entryAcademicPeriodId ?? existingPlacement.EntryAcademicPeriodID)
    && Number(existingPlacement.CurrentAcademicPeriodID) === Number(placementForAssignment.currentAcademicPeriodId);
  if (!placementUnchanged) await assignPlacementWithClient(c, studentId, placementForAssignment, actorId);
  if (b.phone !== undefined) await c.query('UPDATE "Users" SET "Phone"=$2,"UpdatedAt"=now() WHERE "UserID"=$1', [student.UserID, optionalText(b.phone,'phone',20)]);
  if (b.status !== undefined) await c.query('UPDATE "Students" SET "Status"=$2 WHERE "StudentID"=$1', [studentId, enumValue(b.status,['ACTIVE','INACTIVE','SUSPENDED','GRADUATED','DROPPED_OUT'],'status')]);
  const seen = new Set<string>();
  const results = b.courseResults.map(rawResult => {
    const r = inputObject(rawResult, ['courseCode','academicPeriodId','attemptNumber','status','score','grade','gradePoints','sourceReference']);
    const code = requiredText(r.courseCode,'courseCode',20).toUpperCase();
    const periodId = positiveId(r.academicPeriodId,'academicPeriodId'), attempt = positiveId(r.attemptNumber ?? 1,'attemptNumber');
    if (attempt > 100) throw invalid('attemptNumber must not exceed 100.');
    const key = `${code}:${attempt}`;
    if (seen.has(key)) throw invalid('Duplicate course/attempt in student history.');
    seen.add(key);
    return { code, periodId, attempt, key, values: resultValues(r) };
  });

  // Resolve workbook codes directly against the catalog in batches. Imported
  // periods are authoritative; do not derive a curriculum stage or validate
  // whether a course belongs in that stage.
  const courseCodes = [...new Set(results.map(result => result.code))];
  const courseRows = courseCodes.length
    ? (await c.query('SELECT "CourseID",upper(btrim("CourseCode")) AS "CourseCode" FROM "Courses" WHERE upper(btrim("CourseCode"))=ANY($1::text[])', [courseCodes])).rows
    : [];
  const courseIds = new Map<string, number>();
  for (const row of courseRows) {
    const code = String(row.CourseCode).trim().toUpperCase();
    const currentId = courseIds.get(code);
    if (currentId !== undefined && currentId !== Number(row.CourseID))
      throw invalid(`Course code is ambiguous after case-insensitive matching: ${code}.`);
    courseIds.set(code, Number(row.CourseID));
  }
  for (const code of courseCodes) if (!courseIds.has(code)) throw invalid(`Unknown courseCode: ${code}.`);

  const periodIds = [...new Set(results.map(result => result.periodId))];
  const periodRows = periodIds.length
    ? (await c.query(`SELECT "AcademicPeriodID","AcademicYearID" FROM "AcademicPeriods"
        WHERE "AcademicPeriodID"=ANY($1::int[])`, [periodIds])).rows
    : [];
  const periods = new Map(periodRows.map(row => [Number(row.AcademicPeriodID), row]));
  for (const id of periodIds) {
    const period = periods.get(id);
    if (!period) throw invalid('Academic period not found.');
  }

  const existingRows = courseRows.length && periodIds.length
    ? (await c.query(`SELECT * FROM "StudentCourseResults"
        WHERE "StudentID"=$1 AND "CourseID"=ANY($2::int[])
          AND "AttemptNumber"=ANY($3::int[])`, [studentId, courseRows.map(row => row.CourseID),
        [...new Set(results.map(result => result.attempt))]])).rows
    : [];
  const existing = new Map(existingRows.map(row =>
    [`${row.CourseID}:${row.AttemptNumber}`, row]));

  const newResults: typeof results = [];
  for (const { code, periodId, attempt, values } of results) {
    const courseId = courseIds.get(code)!;
    const period = periods.get(periodId)!;
    const old = existing.get(`${courseId}:${attempt}`);
    if (old) {
      const previous = {status:old.Status,score:old.Score===null?null:Number(old.Score),gradePoints:old.GradePoints===null?null:Number(old.GradePoints),grade:old.Grade,sourceReference:old.SourceReference};
      const periodChanged = Number(old.AcademicPeriodID) !== periodId;
      if (periodChanged || JSON.stringify(previous)!==JSON.stringify(values)) {
        if (old.OJTResultID) throw invalid('Official OJT results must be corrected through the OJT result workflow.',409,'OFFICIAL_OJT_GRADE_IMMUTABLE');
        const updated=(await c.query(`UPDATE "StudentCourseResults" SET "AcademicPeriodID"=$2,"AcademicYearID"=$3,"SemesterTaken"=NULL,"Status"=$4,"Score"=$5,"GradePoints"=$6,"Grade"=$7,"SourceReference"=$8,"RecordedBy"=$9,"UpdatedAt"=now() WHERE "ResultID"=$1 RETURNING *`,[old.ResultID,periodId,period.AcademicYearID,values.status,values.score,values.gradePoints,values.grade,values.sourceReference,actorId])).rows[0];
        await audit(c,actorId,'StudentCourseResults',old.ResultID,'IMPORT_UPDATE_RESULT',old,updated,'Overwrite an existing course attempt from the student import file.');
      }
      continue;
    }
    newResults.push({ code, periodId, attempt, key: `${courseId}:${periodId}:${attempt}`, values });
  }

  if (newResults.length) {
    const insertAuditCount = Number((await c.query(`
      WITH inserted AS (
        INSERT INTO "StudentCourseResults"
          ("StudentID","CourseID","AcademicPeriodID","AttemptNumber","Status","Score","GradePoints","Grade","SourceReference","AcademicYearID","SemesterTaken","RecordedBy")
        SELECT $1,item."CourseID",item."AcademicPeriodID",item."AttemptNumber",item."Status",item."Score",item."GradePoints",item."Grade",item."SourceReference",item."AcademicYearID",NULL,$12
        FROM unnest($2::int[],$3::int[],$4::int[],$5::text[],$6::numeric[],$7::numeric[],$8::text[],$9::text[],$10::int[],$11::int[])
          AS item("CourseID","AcademicPeriodID","AttemptNumber","Status","Score","GradePoints","Grade","SourceReference","AcademicYearID","SemesterTaken")
        RETURNING *
      ), logged AS (
        INSERT INTO "AuditLogs" ("UserID","Action","EntityType","EntityID","Detail")
        SELECT $12,'IMPORT_RESULT','StudentCourseResults',inserted."ResultID",
          jsonb_build_object('before',NULL,'after',to_jsonb(inserted),'reason',NULL)
        FROM inserted RETURNING "EntityID"
      ) SELECT count(*)::int AS count FROM logged`, [
      studentId,
      newResults.map(result => courseIds.get(result.code)!),
      newResults.map(result => result.periodId),
      newResults.map(result => result.attempt),
      newResults.map(result => result.values.status),
      newResults.map(result => result.values.score),
      newResults.map(result => result.values.gradePoints),
      newResults.map(result => result.values.grade),
      newResults.map(result => result.values.sourceReference),
      newResults.map(result => periods.get(result.periodId)!.AcademicYearID),
      newResults.map(() => null),
      actorId,
    ])).rows[0].count);
    if (insertAuditCount !== newResults.length) throw invalid('Not all course results could be imported.');
  }
}
