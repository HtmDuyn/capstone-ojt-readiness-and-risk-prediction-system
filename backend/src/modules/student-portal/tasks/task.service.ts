import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import { type Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import type { UploadedFile } from '../../../shared/upload.types';
import { pagination } from '../../../shared/validation/pagination';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { audit } from '../../system/audit.repository';
import { type Row } from '../student-context.service';
import { taskSubmissionScope } from './task-attachment.service';
import { validateTaskAttachment } from './task-attachment.validation';
import * as taskRepo from './task.repository';

async function taskRecord(client: PoolClient, taskId: number, studentId: number, lock = false) {
  const task = await taskRepo.taskRecord(client,taskId,studentId,lock);
  if (!task) throw invalid('Task not found.', 404, 'TASK_NOT_FOUND');
  return task;
}

export async function enrichStudentTasks(client: PoolClient, items: Row[], studentId: number) {
  if (!items.length) return items;
  const rows = await taskRepo.taskMetadata(client,items.map(item=>item.id),studentId);
  const metadata = new Map(rows.map(row => [row.id, row]));
  return items.map(item => {
    const values = metadata.get(item.id);
    if (!values) throw invalid('Student task ownership changed. Reload the list.', 409, 'TASK_SCOPE_CHANGED');
    return { ...item, ...values };
  });
}

export async function studentTaskProgress(client: PoolClient, assignmentId: number | null, studentId: number, semesterId?: number) {
  return taskRepo.studentTaskProgress(client,assignmentId,studentId,semesterId);
}

export async function taskSubmissions(taskId: number, params: Row, actor: Actor) {
  const p = pagination(params, []);
  if (p.offset > 2147483647) throw invalid('Pagination exceeds allowed range.');
  return readTransaction(async client => {
    const studentId = await taskSubmissionScope(client, taskId, actor);
    const total = await taskRepo.submissionCount(client,taskId,studentId);
    const items = await taskRepo.submissions(client,taskId,studentId,p.limit,p.offset);
    return { items, total, page: p.page, limit: p.limit };
  });
}

export async function submitTask(taskId: number, body: unknown, actor: Actor, attachment?: UploadedFile) {
  if (actor.roleCode !== 'STUDENT') throw invalid('Student access required.', 403, 'FORBIDDEN');
  const input = inputObject(attachment && body && typeof body === 'object' && !Array.isArray(body)
    ? { content: '', ...body } : body, ['content']);
  if (attachment) validateTaskAttachment(attachment);
  const content = (typeof input.content === 'string' && !input.content.trim()) || input.content === undefined
    ? '' : requiredText(input.content, 'content', 10000);
  if (!content && !attachment) throw invalid('Nhập nội dung hoặc chọn file bài làm.');
  const attachmentHash = attachment ? createHash('sha256').update(attachment.content).digest('hex') : null;
  return taskRepo.withTaskSubmissionTransaction(async client=>{
    // Lock the account/profile before the task: a concurrent deactivation cannot race the write.
    const student = await taskRepo.lockActiveStudent(client,actor.userId);
    if (!student) throw invalid('Active student profile required.', 403, 'STUDENT_INACTIVE');
    const task = await taskRecord(client, positiveId(taskId, 'taskId'), student.StudentID, true);
    const previous = await taskRepo.latestSubmission(client,taskId,student.StudentID);
    // Retry the latest identical content without creating a duplicate, even if the task closed meanwhile.
    const sameAttachment = attachment
      ? previous?.attachment?.sha256 === attachmentHash && previous.attachment.fileName === attachment.fileName
      : !previous?.attachment;
    if (previous?.content === content && sameAttachment && (!task.canSubmit || previous.percentComplete === 100)) {
      return { ...previous, replayed: true };
    }
    if (!task.canSubmit) throw invalid('This task no longer accepts submissions.', 409, 'TASK_SUBMISSION_CLOSED');
    const inserted = await taskRepo.createSubmission(client,taskId,student.StudentID,content,attachment,attachmentHash);
    await taskRepo.completeTask(client,taskId);
    const result = await taskRepo.submissionById(client,inserted.UpdateID);
    await audit(client, actor.userId, 'TaskProgressUpdates', result.id, 'SUBMIT_TASK', null,
      { taskId, studentId: student.StudentID, isLate: result.isLate, taskStatus: 'DONE', percentComplete: 100, attachment: result.attachment });
    return { ...result, replayed: false };
  });
}
