import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { audit } from '../../system/audit.repository';
import * as enrollmentRepo from './ojt-course-enrollment.repository';
import { refreshStudentSemesters } from '../../students/profiles/student-semester.repository';

/** Record curriculum OJT202 only after a successful OJT registration. */
export async function recordOjt202InProgress(
  client: PoolClient,
  studentId: number,
  ojtSemesterId: number,
  actorId: number,
) {
  const target = await enrollmentRepo.enrollmentPeriod(client,ojtSemesterId);
  if (!target || target.Kind !== 'SEMESTER')
    throw invalid('Kỳ OJT phải gắn với một học kỳ thực tế.', 409, 'OJT_PERIOD_REQUIRED');

  const relativeSemester = await enrollmentRepo.relativeSemester(client,studentId,target.AcademicPeriodID);
  if (!Number.isInteger(relativeSemester))
    throw invalid('Chưa có mốc môn kỳ 0 hoặc kỳ 1 hợp lệ trong lịch sử học vụ để xác định kỳ chương trình tại học kỳ OJT.',409,'ACTUAL_PATHWAY_REQUIRED');

  const student = await enrollmentRepo.activeStudentForUpdate(client,studentId);
  if (!student) throw invalid('Không tìm thấy sinh viên đang hoạt động.', 409, 'REGISTRATION_STUDENT_INACTIVE');

  const course = await enrollmentRepo.ojt202Course(client,student.ProgramID);
  if (!course)
    throw invalid('Khung chương trình chưa ánh xạ môn OJT202 ở học kỳ 6.', 409, 'OJT202_CURRICULUM_MAPPING_REQUIRED');

  await enrollmentRepo.lockEnrollment(client,studentId,target.AcademicPeriodID);

  if (await enrollmentRepo.hasPassedOjt202(client,studentId))
    throw invalid('Lần học OJT202 mới nhất đã đạt nên không thể đăng ký đi OJT.', 409, 'OJT202_ALREADY_PASSED');

  const existing = await enrollmentRepo.existingEnrollment(client,studentId,target.RootPeriodID);
  if (existing) return { resultId: existing.ResultID, inserted: false };

  const inserted = await enrollmentRepo.insertEnrollment(client,studentId,course.CourseID,target.AcademicYearID,target.AcademicPeriodID,target.RootPeriodID,actorId,course.RecommendedSemester);

  if (!inserted) {
    if (await enrollmentRepo.hasPassedOjt202(client,studentId))
    throw invalid('Lần học OJT202 mới nhất đã đạt nên không thể đăng ký đi OJT.', 409, 'OJT202_ALREADY_PASSED');
    const replayed = await enrollmentRepo.replayedEnrollment(client,studentId,target.AcademicPeriodID);
    return { resultId: replayed?.ResultID ?? null, inserted: false };
  }

  await audit(client, actorId, 'StudentCourseResults', inserted.ResultID, 'RECORD_OJT202_IN_PROGRESS', null, {
    studentId, courseId: course.CourseID, semesterTaken: course.RecommendedSemester,
    academicYearId: target.AcademicYearID, academicPeriodId: target.AcademicPeriodID,
    attemptNumber: inserted.AttemptNumber,
    status: 'IN_PROGRESS', sourceReference: 'AUTO_OJT_ENROLLMENT',
  });
  await refreshStudentSemesters(client,[studentId]);
  return { resultId: inserted.ResultID, inserted: true };
}
