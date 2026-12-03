import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import { type Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import { enterpriseScope } from '../../enterprise-access/enterprise-access.service';
import { ownStudent } from '../student-context.service';
import { findTaskAttachment,findTaskOwnership,findTaskProgressUpdate,findTaskStudent } from './task-attachment.repository';
export { taskAttachmentMetadata } from './task-attachment.repository';

export async function taskSubmissionScope(client: PoolClient, taskId: number, actor: Actor) {
  if (actor.roleCode === 'STUDENT') {
    const student = await ownStudent(client, actor);
    const task = (await findTaskStudent(client, [taskId, student.StudentID])).rows[0];
    if (!task) throw invalid('Không tìm thấy nhiệm vụ.', 404, 'TASK_NOT_FOUND');
    return task.StudentID as number;
  }
  const companyId = await enterpriseScope(client, actor);
  const task = (await findTaskOwnership(client, [taskId])).rows[0];
  if (!task) throw invalid('Không tìm thấy nhiệm vụ.', 404, 'TASK_NOT_FOUND');
  if (companyId !== null && task.EnterpriseID !== companyId) throw invalid('Không có quyền xem bài nộp này.', 403, 'FORBIDDEN');
  return task.StudentID as number;
}

export async function readTaskAttachment(id: number, actor: Actor) {
  return readTransaction(async client => {
    const record = (await findTaskProgressUpdate(client, [id])).rows[0];
    if (!record) throw invalid('Không tìm thấy bài nộp.', 404);
    const studentId = await taskSubmissionScope(client, record.TaskID, actor);
    if (record.UpdatedByStudentID !== studentId) throw invalid('Không có quyền tải file bài nộp.', 403, 'FORBIDDEN');
    const file = (await findTaskAttachment(client, [id])).rows[0];
    if (!file?.Content) throw invalid('Bài nộp không có file đính kèm.', 404, 'TASK_ATTACHMENT_NOT_FOUND');
    return file;
  });
}
