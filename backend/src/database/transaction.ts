import type { PoolClient } from 'pg';
import { hasDatabaseClientFailed,pool } from '../config/database';
import { applicationError } from '../shared/errors';

export type TransactionOptions = {
  isolation?: 'READ COMMITTED' | 'REPEATABLE READ';
  readOnly?: boolean;
  lockTimeoutMs?: number;
  idleTimeoutMs?: number;
  statementTimeoutMs?: number;
  advisoryLock?: string;
  lockMode?: 'wait' | 'try';
  unavailableError?: () => Error;
  commit?: () => boolean;
};

// The owner alone commits, rolls back and releases. Nested work reuses its client.
export async function transaction<T>(work: (client: PoolClient) => Promise<T>, existingClient?: PoolClient, options: TransactionOptions = {}): Promise<T> {
  if (existingClient) return work(existingClient);
  if (!pool) throw options.unavailableError?.() ?? applicationError('Database is not configured.', 503, 'DATABASE_UNAVAILABLE');
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query('BEGIN' + (options.isolation ? ' ISOLATION LEVEL ' + options.isolation : '') + (options.readOnly ? ' READ ONLY' : ''));
    for (const [setting, value] of [
      ['lock_timeout', options.lockTimeoutMs],
      ['idle_in_transaction_session_timeout', options.idleTimeoutMs],
      ['statement_timeout', options.statementTimeoutMs],
    ] as const) {
      if (value !== undefined) await client.query('SELECT set_config($1,$2,true)', [setting, value + 'ms']);
    }
    if (options.advisoryLock) {
      if (options.lockMode === 'try') {
        const lock = await client.query('SELECT pg_try_advisory_xact_lock(hashtext($1)) AS acquired', [options.advisoryLock]);
        if (!lock.rows[0]?.acquired) throw Object.assign(new Error('Advisory lock is busy.'), { code: '55P03' });
      } else await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [options.advisoryLock]);
    }
    const result = await work(client);
    await client.query(options.commit?.() === false ? 'ROLLBACK' : 'COMMIT');
    return result;
  } catch (error) {
    if (hasDatabaseClientFailed(client)) discard = true;
    else try { await client.query('ROLLBACK'); } catch { discard = true; }
    throw error;
  } finally { client.release(discard || hasDatabaseClientFailed(client)); }
}
