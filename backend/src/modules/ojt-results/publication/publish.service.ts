import { scheduleAccountEmailDelivery } from '../../../shared/email-wakeup';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { encryptEmail } from '../../imports/email-delivery/email.crypto';
import { audit } from '../../system/audit.repository';
import type { PoolClient } from 'pg';
import { refreshStudentSemesters } from '../../students/profiles/student-semester.repository';
import * as publicationRepo from './publish.repository';
import { eligibleOjtSemesterForPublication,insertResultNotification,lockPublishableEvaluations,ojtSemesterExists,queueResultEmail } from './publish.repository';

type PublishActor = { userId: number; roleCode: string };

const publicationType = 'OJT_RESULT_PUBLISHED';

const displayScore = (value: number | string | null) => value == null ? '—' : Number(value).toFixed(2);

async function recordOjt202(client:PoolClient,result:publicationRepo.PublishResultRow,actorId:number) {
  const score=Number(result.OverallScore),threshold=Number(result.OjtPassScore);
  if(result.OjtPassScore==null||!Number.isFinite(threshold)||threshold<0||threshold>10
    ||!['PASSED','FAILED'].includes(result.CurriculumOutcome??''))
    throw invalid(`Sinh viên ${result.StudentCode}: khung chương trình chưa có ngưỡng đạt OJT hợp lệ.`,409,'PROGRAM_OJT_PASS_SCORE_REQUIRED');
  if(result.OverallScore==null||!Number.isFinite(score)||score<0||score>10)
    throw invalid(`Sinh viên ${result.StudentCode}: điểm OJT không hợp lệ.`,409,'INVALID_OJT_SCORE');
  if(result.AcademicPeriodID==null)
    throw invalid('Kỳ công bố chưa được gắn với học kỳ trong lịch học vụ.',409,'OJT_ACADEMIC_PERIOD_REQUIRED');
  if(!await publicationRepo.lockPublicationStudent(client,result.StudentID))throw invalid('Sinh viên không còn hợp lệ để ghi kết quả OJT.',409,'RESULT_STUDENT_NOT_FOUND');
  const courses=await publicationRepo.publicationOjtCourses(client,result.StudentID);
  if(courses.length!==1)throw invalid(courses.length?'Mã môn OJT202 bị trùng trong danh mục.':'Mã môn OJT202 không tồn tại.',409,'OJT202_COURSE_CONFIGURATION_REQUIRED');
  const course=courses[0],history=await publicationRepo.lockPublicationHistory(client,result.StudentID,course.CourseID);
  const source=`OJT_PUBLICATION:${result.EvaluationID}`,status=result.CurriculumOutcome!;
  const recorded=history.find(row=>row.SourceReference===source);
  if(recorded){
    if(recorded.Status!==status||Number(recorded.Score)!==score||recorded.AcademicPeriodID!==result.AcademicPeriodID)
      throw invalid('Kết quả OJT đã ghi trong lịch sử khác kết quả đang công bố.',409,'OJT_PUBLICATION_HISTORY_CONFLICT');
    return {changed:false,status};
  }
  const pending=history.find(row=>row.Status==='IN_PROGRESS'&&row.SemesterPeriodID===result.AcademicPeriodID)
    ??history.find(row=>row.Status==='IN_PROGRESS'&&row.SourceReference==='AUTO_OJT_ENROLLMENT'
      &&result.EnrollmentPeriodID!=null&&row.SemesterPeriodID===result.EnrollmentPeriodID);
  const latest=history[0];
  const matching=latest?.SemesterPeriodID===result.AcademicPeriodID&&latest.Status===status&&latest.Score!==null
    &&Number(latest.Score)===score&&!latest.SourceReference?.startsWith('OJT_PUBLICATION:')?latest:undefined;
  const existing=pending??matching;
  if(existing?.OJTResultID){
    if(matching)return {changed:false,status};
    throw invalid('Kết quả OJT chính thức cũ không thể ghi đè trực tiếp.',409,'OFFICIAL_OJT_GRADE_IMMUTABLE');
  }
  const previousMax=Math.max(0,...history.filter(row=>row.ResultID!==existing?.ResultID).map(row=>row.AttemptNumber));
  const attempt=matching&&!pending?matching.AttemptNumber:existing?Math.max(existing.AttemptNumber,previousMax+1):previousMax+1;
  if(attempt>100)throw invalid('Số lần học OJT202 vượt giới hạn 100.',409,'OJT_ATTEMPT_LIMIT_REACHED');
  const grade:publicationRepo.PublicationGrade={studentId:result.StudentID,courseId:course.CourseID,semester:course.stage,
    periodId:result.AcademicPeriodID,yearId:result.AcademicYearID,attempt,score,status,source,actorId};
  const saved=existing?await publicationRepo.updatePublicationGrade(client,existing.ResultID,grade)
    :await publicationRepo.insertPublicationGrade(client,grade);
  await audit(client,actorId,'StudentCourseResults',saved.ResultID,'PUBLISH_OJT202',existing??null,saved,'Ghi kết quả OJT202 khi QHDN công bố điểm.');
  return {changed:true,status};
}

export async function publishResults(body: unknown, actor: PublishActor) {
  if (!['ADMIN', 'OJT_COORD'].includes(actor.roleCode)) {
    throw invalid('Only QHDN can publish OJT results.', 403, 'FORBIDDEN');
  }
  const input = inputObject(body, ['ojtSemesterId', 'evaluationIds', 'reason']);
  const semesterId = positiveId(input.ojtSemesterId, 'ojtSemesterId');
  const reason = requiredText(input.reason, 'reason', 2000);
  let evaluationIds: number[] | undefined;
  if (input.evaluationIds !== undefined) {
    if (!Array.isArray(input.evaluationIds) || input.evaluationIds.length < 1 || input.evaluationIds.length > 500) {
      throw invalid('evaluationIds must contain between 1 and 500 evaluation IDs.');
    }
    evaluationIds = input.evaluationIds.map(id => positiveId(id, 'evaluationIds'));
    if (new Set(evaluationIds).size !== evaluationIds.length) {
      throw invalid('evaluationIds must not contain duplicates.');
    }
  }

  const result = await academicTransaction(async client => {
    if (!(await ojtSemesterExists(client, semesterId))) {
      throw invalid('OJT semester not found.', 404);
    }
    if (actor.roleCode === 'OJT_COORD') {
      if (!(await eligibleOjtSemesterForPublication(client, semesterId))) throw invalid('Kỳ OJT đã lưu trữ hoặc chưa liên kết với học kỳ hợp lệ.', 409);
    }
    const rows = await lockPublishableEvaluations(client, semesterId, evaluationIds, publicationType);
    if (evaluationIds && rows.length !== evaluationIds.length) {
      throw invalid('Some selected evaluations are not eligible for publication in this OJT semester.', 409, 'PUBLISH_SELECTION_NOT_ELIGIBLE');
    }

    let published = 0;
    let alreadyPublished = 0;
    let skipped = 0;
    let queuedEmails = 0;
    let recordedCourseResults = 0;
    const changedStudents=new Set<number>();
    for (const result of rows) {
      if (result.PublishedToStudent) {
        alreadyPublished++;
        continue;
      }
      if (result.StudentStatus !== 'ACTIVE' || result.StudentDeletedAt || result.UserStatus !== 'ACTIVE') {
        skipped++;
        continue;
      }

      const history=await recordOjt202(client,result,actor.userId);
      if(history.changed){recordedCourseResults++;changedStudents.add(result.StudentID);}

      const title = `Công bố kết quả đánh giá OJT - ${result.StudentCode}`;
      const text = [
        `Xin chào ${result.FullName} (${result.StudentCode}),`,
        `Doanh nghiệp: ${result.EnterpriseName}`,
        `Kỹ năng chuyên ngành: ${displayScore(result.CompletionScore)}`,
        `Kỹ năng mềm: ${displayScore(result.SkillScore)}`,
        `Thái độ: ${displayScore(result.AttitudeScore)}`,
        `Điểm trung bình: ${displayScore(result.OverallScore)}`,
        `Kết quả OJT202: ${history.status}`,
        result.Comments ? `Nhận xét: ${result.Comments}` : '',
        'Kết quả OJT đã được Phòng Quan hệ doanh nghiệp công bố. Bạn có thể xem điểm và nhận xét tại mục Kết quả đánh giá OJT.',
      ].filter(Boolean).join('\n');
      await insertResultNotification(client, result, title, text, publicationType);
      if (result.Email?.trim()) {
        await queueResultEmail(client, result.UserID, result.Email.trim(), encryptEmail({ subject: title, text }));
        queuedEmails++;
      }
      published++;
    }

    if(changedStudents.size)await refreshStudentSemesters(client,[...changedStudents]);
    const summary = { ojtSemesterId: semesterId, eligible: rows.length, published, alreadyPublished, skipped, queuedEmails, recordedCourseResults };
    if (published || skipped) {
      await audit(client, actor.userId, 'OJTSemesters', semesterId, 'PUBLISH_OJT_RESULTS', null, summary, reason);
    }
    return summary;
  });
  if (result.queuedEmails) scheduleAccountEmailDelivery();
  return result;
}
