import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { enumValue,inputObject,positiveId } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { api } from '../../ojt-catalog/catalog.mapper';
import { staff } from '../../ojt-catalog/staff.policy';
import { audit } from '../../system/audit.repository';
import { lockCompanyAccess,revokeCompanySessions,saveCompanyAccess } from './company-access.repository';

export async function setCompanyAccess(id: number, body: unknown, actor: Actor) {
  staff(actor);
  const companyId = positiveId(id, 'companyId');
  const input = inputObject(body, ['status']);
  const status = enumValue(input.status, ['ACTIVE', 'INACTIVE'], 'status');
  return academicTransaction(async client => {
    const before = (await lockCompanyAccess(client, [companyId])).rows[0];
    if (!before) throw invalid('Không tìm thấy doanh nghiệp.', 404, 'COMPANY_NOT_FOUND');
    if (before.Status === status) return { ...api('companies', before), affectedAccounts: 0, replayed: true };
    const after = (await saveCompanyAccess(client, [companyId, status])).rows[0];
    // Keep each user's own ACTIVE / LOCKED / INACTIVE state intact. Company
    // access is checked during login and on every authenticated request.
    // Revoke sessions on either transition so unlocking cannot revive old JWTs.
    const accounts = (await revokeCompanySessions(client, [companyId])).rows;
    await audit(client, actor.userId, 'Enterprises', companyId, status === 'INACTIVE' ? 'DISABLE_ENTERPRISE_ACCESS' : 'ENABLE_ENTERPRISE_ACCESS',
      api('companies', before), { ...api('companies', after), accountIds: accounts.map(account => account.id), actorRole: actor.roleCode });
    return { ...api('companies', after), affectedAccounts: accounts.length };
  });
}
