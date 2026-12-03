import { writeTransaction } from '../../../database/write-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,requiredText } from '../../../shared/validation/primitives';
import { ids } from '../../combo-registration/combo.validation';
import { decision } from '../../ojt-coordination/workflow.service';

export async function bulkRejection(body: unknown, actor: Actor) {
  if (actor.roleCode !== 'ENTERPRISE') throw invalid('Chức năng dành cho doanh nghiệp.', 403, 'FORBIDDEN');
  const input = inputObject(body, ['candidateIds', 'reason']);
  const candidateIds = ids(input.candidateIds, 'candidateIds', 200);
  if (!candidateIds.length) throw invalid('Chọn ít nhất một sinh viên.');
  const reason = requiredText(input.reason, 'reason', 300);

  return writeTransaction(async client => {
    for (const id of candidateIds) {
      await decision(id, { decision: 'REJECTED', reason }, actor, client);
    }
    return { candidateIds, rejectedCount: candidateIds.length };
  },undefined,{advisoryLock:'academic-calendar'});
}
