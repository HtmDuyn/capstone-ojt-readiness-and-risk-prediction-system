import type { PoolClient } from 'pg';
import { transaction } from './transaction';

type Options = { advisoryLock?: string; lockMode?: 'wait' | 'try' };

// Ordinary writes do not serialize on the academic calendar.
export function writeTransaction<T>(work: (client: PoolClient) => Promise<T>, existingClient?: PoolClient, options: Options = {}): Promise<T> {
  return transaction(work, existingClient, { lockTimeoutMs: 5000, idleTimeoutMs: 60000, ...options });
}
