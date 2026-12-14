import type { Actor } from '../../shared/actor.types';
import { inputError as invalid } from '../../shared/errors';
import { inputObject, positiveId } from '../../shared/validation/primitives';
import { academicTransaction } from '../academic/academic-transaction.service';
import { api } from './catalog.mapper';
import { log, persist, record } from './catalog-record.service';
import { staff } from './staff.policy';

export async function setCompanyClassification(id: number, body: unknown, actor: Actor) {
  staff(actor);
  const companyId = positiveId(id, 'companyId');
  const { isPriorityPartner } = inputObject(body, ['isPriorityPartner']);
  if (typeof isPriorityPartner !== 'boolean') {
    throw invalid('Phân loại doanh nghiệp phải là Ưu tiên hoặc Tiêu chuẩn.');
  }

  return academicTransaction(async client => {
    const before = await record(client, 'companies', companyId);
    if (before.DeletedAt != null) throw invalid('Không tìm thấy doanh nghiệp.', 404, 'COMPANY_NOT_FOUND');
    if (before.IsPriorityPartner === isPriorityPartner) return api('companies', before);

    const after = await persist(client, 'companies', { IsPriorityPartner: isPriorityPartner }, companyId);
    await log(client, 'companies', before, after, actor, 'UPDATE_ENTERPRISE_CLASSIFICATION', 'Cập nhật phân loại doanh nghiệp đối tác.');
    return api('companies', after);
  });
}
