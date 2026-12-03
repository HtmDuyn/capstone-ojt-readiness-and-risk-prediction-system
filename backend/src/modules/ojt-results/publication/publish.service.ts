import { scheduleAccountEmailDelivery } from '../../../shared/email-wakeup';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { encryptEmail } from '../../imports/email-delivery/email.crypto';
import { audit } from '../../system/audit.repository';
import { activeOjtSemesterForPublication,insertResultNotification,lockPublishableEvaluations,ojtSemesterExists,queueResultEmail } from './publish.repository';

type PublishActor = { userId: number; roleCode: string };

const publicationType = 'OJT_RESULT_PUBLISHED';

const displayScore = (value: number | string | null) => value == null ? '—' : Number(value).toFixed(2);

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
      if (!(await activeOjtSemesterForPublication(client, semesterId))) throw invalid('Chỉ có thể công bố điểm cho học kỳ đang diễn ra.', 409);
    }
    const rows = await lockPublishableEvaluations(client, semesterId, evaluationIds, publicationType);
    if (evaluationIds && rows.length !== evaluationIds.length) {
      throw invalid('Some selected evaluations are not eligible for publication in this OJT semester.', 409, 'PUBLISH_SELECTION_NOT_ELIGIBLE');
    }

    let published = 0;
    let alreadyPublished = 0;
    let skipped = 0;
    let queuedEmails = 0;
    for (const result of rows) {
      if (result.PublishedToStudent) {
        alreadyPublished++;
        continue;
      }
      if (result.StudentStatus !== 'ACTIVE' || result.StudentDeletedAt || result.UserStatus !== 'ACTIVE') {
        skipped++;
        continue;
      }

      const title = `Công bố kết quả đánh giá OJT - ${result.StudentCode}`;
      const text = [
        `Xin chào ${result.FullName} (${result.StudentCode}),`,
        `Doanh nghiệp: ${result.EnterpriseName}`,
        `Kỹ năng chuyên ngành: ${displayScore(result.CompletionScore)}`,
        `Kỹ năng mềm: ${displayScore(result.SkillScore)}`,
        `Thái độ: ${displayScore(result.AttitudeScore)}`,
        `Điểm trung bình: ${displayScore(result.OverallScore)}`,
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

    const summary = { ojtSemesterId: semesterId, eligible: rows.length, published, alreadyPublished, skipped, queuedEmails };
    if (published || skipped) {
      await audit(client, actor.userId, 'OJTSemesters', semesterId, 'PUBLISH_OJT_RESULTS', null, summary, reason);
    }
    return summary;
  });
  if (result.queuedEmails) scheduleAccountEmailDelivery();
  return result;
}
