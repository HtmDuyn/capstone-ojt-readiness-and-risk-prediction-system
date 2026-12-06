import { types, type PoolClient } from 'pg';

type Read = (client: PoolClient) => Promise<unknown>;
type Select = { sql: string; values: unknown[] };
const readKey = (sql: string, values: unknown[]) => JSON.stringify([sql, values]);

/** Batch independent repository SELECTs inside the caller's existing read transaction.
 * Repository functions and business rules stay unchanged; only their round trips
 * are combined. Unknown queries still run normally on the same client/snapshot.
 */
export async function preloadedReads(client: PoolClient, readers: Read[]): Promise<PoolClient> {
  const selects = new Map<string, Select>();
  const collector = { query(sql: string, values: unknown[] = []) {
    if (typeof sql !== 'string' || !/^\s*SELECT\b/i.test(sql)) throw new Error('Preloaded reads support repository SELECTs only.');
    selects.set(readKey(sql, values), { sql, values });
    return Promise.resolve({ rows: [], rowCount: 0, fields: [], command: 'SELECT' });
  } } as unknown as PoolClient;
  await Promise.all(readers.map(read => read(collector)));
  if (!selects.size) return client;
  const values: unknown[] = [];
  const entries = [...selects.entries()];
  const columns = entries.map(([, select], index) => {
    const offset = values.length;
    values.push(...select.values);
    const sql = select.sql.replace(/\$(\d+)\b/g, (_match, number: string) => '$' + (Number(number) + offset));
    return `(SELECT COALESCE(jsonb_agg(to_jsonb(preload_row)),'[]'::jsonb) FROM (${sql}) preload_row) AS "read_${index}"`;
  });
  const result = (await client.query('SELECT ' + columns.join(','), values)).rows[0];
  const loaded = new Map(entries.map(([key], index) => {
    // pg normally decodes timestamp columns to Date; preserve that behavior.
    // Nested JSON values remain untouched; use pg's date parser for DATE fields.
    const rows = (result['read_' + index] as Record<string, unknown>[]).map(row => Object.fromEntries(
      Object.entries(row).map(([name, value]) => [name,
        typeof value === 'string' && /Date$/.test(name) && /^\d{4}-\d{2}-\d{2}$/.test(value)
          ? types.getTypeParser(1082)(value)
          : /(?:At|Now)$/.test(name) && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)
            ? new Date(value) : value]),
    ));
    return [key, rows] as const;
  }));
  return new Proxy(client, { get(target, property) {
    if (property === 'query') return (...args: unknown[]) => {
      const [sql, params = []] = args;
      if (typeof sql === 'string' && Array.isArray(params) && args.length <= 2) {
        const rows = loaded.get(readKey(sql, params));
        if (rows) return Promise.resolve({ rows: structuredClone(rows), rowCount: rows.length, command: 'SELECT', fields: [] });
      }
      return Reflect.apply(target.query, target, args);
    };
    const value = Reflect.get(target, property);
    return typeof value === 'function' ? value.bind(target) : value;
  } });
}
