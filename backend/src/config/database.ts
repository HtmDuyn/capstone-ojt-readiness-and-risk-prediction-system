import {
  Client,
  Pool,
  type QueryResult,
  type QueryResultRow,
  type ClientBase,
} from "pg";

import type { DatabaseConfig } from "../database/database.types";
import { logger } from "./logger";

const dbUser = process.env.DB_USER
  ? encodeURIComponent(process.env.DB_USER)
  : "";

const dbPassword = process.env.DB_PASSWORD
  ? encodeURIComponent(process.env.DB_PASSWORD)
  : "";

const preferredDatabaseUrl =
  process.env.DATABASE_URL ||
  process.env.SUPABASE_DATABASE_URL ||
  process.env.LOCAL_DATABASE_URL ||
  (dbUser && dbPassword
    ? `postgresql://${dbUser}:${dbPassword}@${
        process.env.DB_HOST || "localhost"
      }:${process.env.DB_PORT || 5432}/${
        process.env.DB_NAME || "ojt_db"
      }`
    : "");

export const databaseConfig: DatabaseConfig = {
  url: preferredDatabaseUrl,

  host: process.env.DB_HOST || "localhost",

  port: Number(process.env.DB_PORT || 5432),

  name: process.env.DB_NAME || "ojt_db",

  user: process.env.DB_USER || "",

  password: process.env.DB_PASSWORD || "",

  ssl:
    process.env.DB_SSL === "true" ||
    Boolean(
      process.env.DATABASE_URL ||
        process.env.SUPABASE_DATABASE_URL,
    )
      ? {
          rejectUnauthorized: false,
        }
      : false,
};

// Keep headroom for API tools and other clients on small session poolers.
const poolMax = Number(process.env.DB_POOL_MAX ?? 4);
if (!Number.isInteger(poolMax) || poolMax < 1 || poolMax > 100) {
  throw new Error('DB_POOL_MAX must be an integer between 1 and 100.');
}
const connectionTimeout = Number(process.env.DB_CONNECTION_TIMEOUT_MS ?? 30_000);
if (!Number.isInteger(connectionTimeout) || connectionTimeout < 1000 || connectionTimeout > 120000) {
  throw new Error('DB_CONNECTION_TIMEOUT_MS must be an integer between 1000 and 120000.');
}
const idleTimeout = Number(process.env.DB_IDLE_TIMEOUT_MS ?? 30_000);
if (!Number.isInteger(idleTimeout) || idleTimeout < 1000 || idleTimeout > 600_000) {
  throw new Error('DB_IDLE_TIMEOUT_MS must be an integer between 1000 and 600000.');
}

// LISTEN needs a dedicated session, independent of the API pool.
const scheduleDatabaseUrl = process.env.OJT_SCHEDULE_DATABASE_URL || databaseConfig.url;
const failedClients = new WeakSet<ClientBase>();
const guardedClients = new WeakSet<ClientBase>();

// pg-pool removes its idle error listener while a client is checked out.
// Keep a lifetime listener so a socket failure between queries cannot become
// an unhandled EventEmitter error and terminate the HTTP process.
function guardDatabaseClient<T extends ClientBase>(client: T): T {
  if (!guardedClients.has(client)) {
    guardedClients.add(client);
    client.on('error', (error: Error & { code?: string }) => {
      failedClients.add(client);
      const code = String(error.code ?? 'UNKNOWN').replace(/[^A-Za-z0-9_]/g, '').slice(0, 80);
      logger.error('PostgreSQL connection lost; the failed connection will be discarded.', { code });
    });
  }
  return client;
}

export const hasDatabaseClientFailed = (client: ClientBase) => failedClients.has(client);

export const createDatabaseListener = () => scheduleDatabaseUrl ? guardDatabaseClient(new Client({
  connectionString: scheduleDatabaseUrl,
  ssl: databaseConfig.ssl,
  application_name: 'ojt-schedule-listener',
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  connectionTimeoutMillis: connectionTimeout,
})) : null;

export const pool = databaseConfig.url
  ? new Pool({
      connectionString: databaseConfig.url,
      ssl: databaseConfig.ssl,

      max: poolMax,
      application_name: "ojt-backend",
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,

      idleTimeoutMillis: idleTimeout,

      connectionTimeoutMillis: connectionTimeout,
    })
  : null;

pool?.on('connect', guardDatabaseClient);

// pg removes the failed idle client itself. Catch its error so a temporary
// database/pooler disconnect does not terminate the HTTP server. Never log
// provider messages here: they can contain connection credentials.
pool?.on('error', (error: Error & { code?: string }) => {
  const code = String(error.code ?? 'UNKNOWN').replace(/[^A-Za-z0-9_]/g, '').slice(0, 80);
  logger.error('PostgreSQL idle connection lost.', {
    code,
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
  });
});

export const query = async <
  Row extends QueryResultRow = QueryResultRow,
>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<Row>> => {
  if (!pool) {
    throw new Error(
      "Database is not configured. Please check database environment variables.",
    );
  }

  return pool.query<Row>(text, params);
};

export const testDatabaseConnection =
  async (): Promise<void> => {
    if (!pool) {
      throw new Error(
        "Database is not configured.",
      );
    }

    const client = await pool.connect();

    try {
      await client.query("SELECT NOW()");

      logger.info(
        "PostgreSQL database connected successfully",
      );
    } finally {
      client.release();
    }
  };

export const closeDatabaseConnection =
  async (): Promise<void> => {
    if (!pool) {
      return;
    }

    await pool.end();

    logger.info(
      "PostgreSQL database connection closed",
    );
  };
