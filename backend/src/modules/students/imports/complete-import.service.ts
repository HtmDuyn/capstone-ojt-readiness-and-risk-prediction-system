import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { enumValue,inputObject,optionalText,positiveId,requiredText,score } from '../../../shared/validation/primitives';
import { assignPlacementWithClient } from '../../academic/resources/academic.service';
import { audit } from '../../system/audit.repository';
import { resultValues } from '../course-results/course-result.validation';
import * as importRepo from './complete-import.repository';

async function resolveImportCohort(c: PoolClient, code: string, entryPeriodId: number | undefined, actorId: number): Promise<{ cohortId: number; entryId?: number }> {
  const cohortCode = code.trim().toUpperCase();
  if (!/^K\d{2}$/.test(cohortCode)) throw invalid('Mã khóa mới phải có dạng K23.');
  const existing = await importRepo.cohortByCode(c,cohortCode);
  if (existing) return { cohortId: existing.CohortID };

  const enrollmentYear = 2004 + Number(cohortCode.slice(1));
  const entry = await importRepo.cohortEntryPeriod(c,entryPeriodId??null,`SPRING${enrollmentYear}`);
  if (!entry) throw invalid(`Khóa ${cohortCode} chưa có kỳ nhập học Spring ${enrollmentYear} trong lịch; hãy bổ sung kỳ này hoặc nhập cột Kỳ nhập học chuyên ngành.`);
  if (Number(entry.startDate.getFullYear()) < enrollmentYear) throw invalid(`Kỳ nhập học của ${cohortCode} phải từ năm ${enrollmentYear} trở đi.`);

  const periods = await importRepo.cohortPeriods(c,entry.startDate);
  const created = await importRepo.createCohort(c,cohortCode,enrollmentYear);
  const cohortId = created.CohortID;
  await importRepo.createCohortGroups(c,cohortId,entry.id);
  await importRepo.createCohortPlan(c,cohortId,periods.map(period=>period.id));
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
  const student = await importRepo.lockedImportStudent(c,studentId);
  if (!student) throw invalid('Student not found or deleted.', 409);
  const existingPlacement = await importRepo.existingPlacement(c,studentId);
  const placementForAssignment: Record<string, unknown> = { ...placement, programId, reason:'Complete student import' };
  if (placementForAssignment.currentAcademicPeriodId == null && existingPlacement?.CurrentAcademicPeriodID != null)
    placementForAssignment.currentAcademicPeriodId = existingPlacement.CurrentAcademicPeriodID;
  if (placementForAssignment.currentAcademicPeriodId == null) {
    const currentPeriod = await importRepo.currentSemester(c);
    if (!currentPeriod) throw invalid('No current semester is configured in the academic calendar.');
    placementForAssignment.currentAcademicPeriodId = currentPeriod.AcademicPeriodID;
    if (resolvedCohort.entryId) {
      const entryIsLater = await importRepo.entryLaterThanCurrent(c,resolvedCohort.entryId,currentPeriod.AcademicPeriodID);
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
  if (b.phone !== undefined) await importRepo.updateUserPhone(c,student.UserID,optionalText(b.phone,'phone',20));
  if (b.status !== undefined) await importRepo.updateStudentStatus(c,studentId,enumValue(b.status,['ACTIVE','INACTIVE','SUSPENDED','GRADUATED','DROPPED_OUT'],'status'));
  const seen = new Set<string>();
  const results = b.courseResults.map(rawResult => {
    const r = inputObject(rawResult, ['courseCode','academicPeriodId','attemptNumber','status','score','grade','gradePoints','sourceReference']);
    const code = requiredText(r.courseCode,'courseCode',20).toUpperCase();
    const periodId = positiveId(r.academicPeriodId,'academicPeriodId'), attempt = positiveId(r.attemptNumber ?? 1,'attemptNumber');
    if (attempt > 100) throw invalid('attemptNumber must not exceed 100.');
    const key = `${code}:${attempt}`;
    if (seen.has(key)) throw invalid('Duplicate course/attempt in student history.');
    seen.add(key);
    return { code, periodId, attempt, key, row:r };
  });
  const needsOjtThreshold = results.some(result => result.code === 'OJT202' && result.row.status === undefined);
  const ojtPassScore = needsOjtThreshold ? await importRepo.ojtPassScoreForProgram(c,programId) : null;
  const gradedResults = results.map(({row,...result}) => {
    if (result.code === 'OJT202' && row.status === undefined) {
      const grade = score(row.score,10,'score');
      if (grade === null) throw invalid('Nhập điểm hoặc trạng thái cho môn OJT202.');
      if (ojtPassScore === null) throw invalid('Khung chương trình chưa có ngưỡng đạt OJT.');
      return {...result,values:resultValues({...row,status:grade >= ojtPassScore ? 'PASSED' : 'FAILED'})};
    }
    return {...result,values:resultValues(row)};
  });

  // Resolve workbook codes directly against the catalog in batches. Imported
  // periods are authoritative; do not derive a curriculum stage or validate
  // whether a course belongs in that stage.
  const courseCodes = [...new Set(results.map(result => result.code))];
  const courseRows = courseCodes.length?await importRepo.coursesByCode(c,courseCodes):[];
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
  const periodRows = periodIds.length?await importRepo.periodsById(c,periodIds):[];
  const periods = new Map(periodRows.map(row => [Number(row.AcademicPeriodID), row]));
  for (const id of periodIds) {
    const period = periods.get(id);
    if (!period) throw invalid('Academic period not found.');
  }

  const existingRows = courseRows.length&&periodIds.length?await importRepo.existingResults(c,studentId,courseRows.map(row=>row.CourseID),[...new Set(results.map(result=>result.attempt))]):[];
  const existing = new Map(existingRows.map(row =>
    [`${row.CourseID}:${row.AttemptNumber}`, row]));

  const newResults: typeof gradedResults = [];
  for (const { code, periodId, attempt, values } of gradedResults) {
    const courseId = courseIds.get(code)!;
    const period = periods.get(periodId)!;
    const old = existing.get(`${courseId}:${attempt}`);
    if (old) {
      const previous = {status:old.Status,score:old.Score===null?null:Number(old.Score),gradePoints:old.GradePoints===null?null:Number(old.GradePoints),grade:old.Grade,sourceReference:old.SourceReference};
      const periodChanged = Number(old.AcademicPeriodID) !== periodId;
      if (periodChanged || JSON.stringify(previous)!==JSON.stringify(values)) {
        if (old.OJTResultID) throw invalid('Official OJT results must be corrected through the OJT result workflow.',409,'OFFICIAL_OJT_GRADE_IMMUTABLE');
        const updated=await importRepo.updateImportedResult(c,[old.ResultID,periodId,period.AcademicYearID,values.status,values.score,values.gradePoints,values.grade,values.sourceReference,actorId]);
        await audit(c,actorId,'StudentCourseResults',old.ResultID,'IMPORT_UPDATE_RESULT',old,updated,'Overwrite an existing course attempt from the student import file.');
      }
      continue;
    }
    newResults.push({ code, periodId, attempt, key: `${courseId}:${periodId}:${attempt}`, values });
  }

  if (newResults.length) {
    const insertAuditCount = await importRepo.insertImportedResults(c,[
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
    ]);
    if (insertAuditCount !== newResults.length) throw invalid('Not all course results could be imported.');
  }
}
