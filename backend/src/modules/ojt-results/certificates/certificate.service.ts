import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import { type Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import type { UploadedFile } from '../../../shared/upload.types';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { enterpriseScope } from '../../enterprise-access/enterprise-access.service';
import { audit } from '../../system/audit.repository';
import { findAssignmentCertificate,findCertificateAssignment,findCertificateAssignmentId,findCertificateFile,findStudentCertificates,saveCertificate } from './certificate.repository';
import { validateCertificateFile } from './certificate.validation';

async function assignmentScope(c: PoolClient, assignmentId: number, actor: Actor, write = false) {
  if (write && !['ENTERPRISE','OJT_COORD','ADMIN'].includes(actor.roleCode)) throw invalid('Không có quyền tải chứng chỉ.', 403, 'FORBIDDEN');
  const row = await findCertificateAssignment(c, assignmentId, write);
  if (!row) throw invalid('Không tìm thấy hồ sơ thực tập.', 404);
  if (actor.roleCode === 'STUDENT') {
    if (row.UserID !== actor.userId || !row.published) throw invalid('Không có quyền xem chứng chỉ này.', 403, 'FORBIDDEN');
  } else {
    const companyId = await enterpriseScope(c, actor);
    if (companyId !== null && row.EnterpriseID !== companyId) throw invalid('Sinh viên không thuộc doanh nghiệp của bạn.', 403, 'FORBIDDEN');
  }
  if (!['ASSIGNED','ACTIVE','IN_PROGRESS','COMPLETED'].includes(row.Status?.toUpperCase())) throw invalid('Hồ sơ thực tập không còn hợp lệ để xem hoặc tải chứng chỉ.', 409);
}

export async function getAssignmentCertificate(assignmentId: number, actor: Actor) {
  return readTransaction(async c => {
    await assignmentScope(c, assignmentId, actor);
    return findAssignmentCertificate(c, assignmentId);
  });
}

export async function uploadCertificate(assignmentId: number, file: UploadedFile, actor: Actor) {
  validateCertificateFile(file);
  return academicTransaction(async c => {
    await assignmentScope(c, assignmentId, actor, true);
    const before = await findAssignmentCertificate(c, assignmentId);
    const hash = createHash('sha256').update(file.content).digest('hex');
    if (before?.sha256 === hash && before.fileName === file.fileName) return before;
    await saveCertificate(c, assignmentId, file, hash, actor);
    const after = await findAssignmentCertificate(c, assignmentId);
    await audit(c, actor.userId, 'OjtCompletionCertificates', after.id, before ? 'REPLACE_CERTIFICATE' : 'UPLOAD_CERTIFICATE', before, after);
    return after;
  });
}

export async function readCertificateFile(id: number, actor: Actor) {
  return readTransaction(async c => {
    const assignmentId = await findCertificateAssignmentId(c, id);
    if (!assignmentId) throw invalid('Không tìm thấy chứng chỉ.', 404);
    await assignmentScope(c, assignmentId, actor);
    return findCertificateFile(c, id);
  });
}

export async function studentCertificates(semesterId: number, actor: Actor) {
  if (actor.roleCode !== 'STUDENT') throw invalid('Chỉ sinh viên được xem chứng chỉ của mình.', 403, 'FORBIDDEN');
  return readTransaction(c => findStudentCertificates(c, actor.userId, semesterId));
}
