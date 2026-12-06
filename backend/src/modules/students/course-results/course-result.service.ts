import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { audit } from '../../system/audit.repository';
import * as courseResultRepo from './course-result.repository';
import { resultValues } from './course-result.validation';
import { refreshStudentSemesters } from '../profiles/student-semester.repository';

export async function resultPeriod(client: PoolClient, studentId: number, periodId: number, courseId: number) {
  const period=await courseResultRepo.academicPeriod(client,periodId);
  if (!period) throw invalid('Academic period not found.');
  const stage=await courseResultRepo.curriculumStage(client,studentId,courseId);
  return {academicYearId:period.AcademicYearID,semesterTaken:stage};
}

export async function patchResult(id: number, body: unknown, actorId: number) {
  const input=inputObject(body,['courseId','academicPeriodId','attemptNumber','score','grade','gradePoints','status','sourceReference','reason']);
  const reason=requiredText(input.reason,'reason',2000);
  if (Object.keys(input).length===1) throw invalid('Provide at least one result field.');
  return academicTransaction(async client => {
    const old=await courseResultRepo.lockedCourseResult(client,id);
    if (!old) throw invalid('Course result not found.',404,'RESULT_NOT_FOUND');
    if(old.OJTResultID)throw invalid('A synchronized official OJT grade is immutable.',409,'OFFICIAL_OJT_GRADE_IMMUTABLE');
    const values=resultValues({status:old.Status,score:old.Score===null?null:Number(old.Score),grade:old.Grade,gradePoints:old.GradePoints===null?null:Number(old.GradePoints),sourceReference:old.SourceReference,...input});
    const courseId=positiveId(input.courseId??old.CourseID,'courseId');
    const periodId=positiveId(input.academicPeriodId??old.AcademicPeriodID,'academicPeriodId');
    const attempt=positiveId(input.attemptNumber??old.AttemptNumber,'attemptNumber');
    if (attempt>100) throw invalid('attemptNumber must not exceed 100.');
    const period=await resultPeriod(client,old.StudentID,periodId,courseId);
    const after=await courseResultRepo.updateCourseResult(client,[id,courseId,periodId,attempt,values.score,values.grade,values.gradePoints,values.status,values.sourceReference,period.academicYearId,period.semesterTaken,actorId]);
    await audit(client,actorId,'StudentCourseResults',id,'CORRECT_RESULT',old,after,reason);
    await refreshStudentSemesters(client,[old.StudentID]);
    return courseResultRepo.courseResultById(client,id);
  });
}
