import type { PoolClient } from 'pg';
import { transaction } from './transaction';

// Reports and catalog reads share one snapshot without taking the write advisory lock.
export function readTransaction<T>(work: (client: PoolClient) => Promise<T>, existingClient?: PoolClient): Promise<T> {
  return transaction(work, existingClient, { isolation: 'REPEATABLE READ', readOnly: true });
}
