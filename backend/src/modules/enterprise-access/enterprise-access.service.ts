import type { PoolClient } from 'pg';
import { invalid } from '../students/student.validation';
import type { Actor } from '../ojt-registration/window.types';
import { findActiveEnterpriseId } from './enterprise-access.repository';

export async function enterpriseScope(client: PoolClient, actor: Actor): Promise<number | null> {
  if (actor.roleCode === 'ADMIN' || actor.roleCode === 'OJT_COORD') return null;
  if (actor.roleCode !== 'ENTERPRISE') throw invalid('Role not permitted.', 403, 'FORBIDDEN');
  const enterpriseId = await findActiveEnterpriseId(client, actor.userId);
  if (enterpriseId === undefined) throw invalid('An active enterprise membership is required.', 403, 'ENTERPRISE_SCOPE_REQUIRED');
  return enterpriseId;
}

export async function assertScope(client: PoolClient, actor: Actor, enterpriseId: number): Promise<void> {
  const own = await enterpriseScope(client, actor);
  if (own !== null && own !== enterpriseId) throw invalid('This record belongs to another enterprise.', 403, 'FORBIDDEN');
}
