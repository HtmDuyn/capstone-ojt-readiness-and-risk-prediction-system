// Run the canonical full-build SQL through a direct PostgreSQL connection.
// The default full build requires --confirm-reset. --grading-deadlines-only applies the additive schema block.
const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const { Client } = require('pg');

dotenv.config({ path: path.join(__dirname, '../.env'), quiet: true });

function connectionSettings() {
  const directUrl = process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL || process.env.LOCAL_DATABASE_URL;
  const user = process.env.DB_USER ? encodeURIComponent(process.env.DB_USER) : '';
  const password = process.env.DB_PASSWORD ? encodeURIComponent(process.env.DB_PASSWORD) : '';
  const connectionString = directUrl || (user && password
    ? `postgresql://${user}:${password}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'ojt_db'}`
    : null);
  if (!connectionString) throw new Error('Database is not configured in backend/.env.');

  const usesSupabaseUrl = Boolean(process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL);
  const ssl = process.env.DB_SSL === 'true' || usesSupabaseUrl
    ? { rejectUnauthorized: false }
    : false;
  return { connectionString, ssl };
}

async function main() {
  const gradingDeadlinesOnly = process.argv.includes('--grading-deadlines-only');
  const confirmReset = process.argv.includes('--confirm-reset');
  if (gradingDeadlinesOnly && confirmReset) {
    throw new Error('Choose either --grading-deadlines-only or --confirm-reset.');
  }
  if (!gradingDeadlinesOnly && !confirmReset) {
    throw new Error('This full-build script deletes application-owned tables. Rerun with --confirm-reset to continue.');
  }

  const sqlPath = path.resolve(__dirname, '../../db/database');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  if (!sql.startsWith('-- Canonical database script: db/database.')) {
    throw new Error(`Unexpected SQL file: ${sqlPath}`);
  }
  const { connectionString, ssl } = connectionSettings();
  if (gradingDeadlinesOnly) {
    const blocks = [...sql.matchAll(/^-- BEGIN OJT GRADING DEADLINE SCHEMA\r?\n([\s\S]*?)^-- END OJT GRADING DEADLINE SCHEMA\r?$/gm)];
    if (blocks.length !== 1 || !blocks[0][1].trim()) {
      throw new Error('Expected one grading deadline schema block in db/database.');
    }
    const client = new Client({ connectionString, ssl, connectionTimeoutMillis: 20_000,
      application_name: 'ojt-db-grading-deadlines' });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(blocks[0][1]);
      await client.query('COMMIT');
      console.log('Grading deadline schema applied from db/database.');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      await client.end();
    }
    return;
  }
  if (!/^BEGIN;/m.test(sql) || !/^COMMIT;/m.test(sql)) {
    throw new Error('Expected db/database to contain an atomic BEGIN/COMMIT transaction.');
  }
  const commitOffset = sql.lastIndexOf('\nCOMMIT;');
  if (commitOffset < 0) throw new Error('Expected the final COMMIT in db/database.');
  // Load the current backend policy before changing schema; there is no SQL copy of this rule.
  require('tsx/cjs');
  const { refreshStudentSemesters } = require('../src/modules/students/profiles/student-semester.repository.ts');

  const host = new URL(connectionString).hostname;
  if (!/(^|\.)supabase\.(co|com)$/i.test(host)) {
    throw new Error(`Configured host is not recognized as Supabase (${host}); refusing to reset another database.`);
  }

  const client = new Client({
    connectionString,
    ssl,
    connectionTimeoutMillis: 20_000,
    application_name: 'ojt-db-backend-fresh-build',
  });

  await client.connect();
  try {
    const target = await client.query('SELECT current_database() AS name, current_setting(\'server_version_num\') AS version');
    console.log(`Connected to Supabase PostgreSQL ${target.rows[0].version}; running db/database (${Buffer.byteLength(sql)} bytes).`);
    const results = await client.query(sql.slice(0, commitOffset));
    await refreshStudentSemesters(client);
    await client.query(sql.slice(commitOffset));
    console.log(`db/database completed successfully (${Array.isArray(results) ? results.length : 1} statement results).`);

    const summary = await client.query(`
      SELECT
        (SELECT count(*)::int FROM public."Students"
          WHERE "StudentCode" IN ('IS211621','SE211622','IS211641','SE211642')) AS "targetStudents",
        (SELECT count(*)::int FROM public."JobApplications" application
          JOIN public."Students" student ON student."StudentID"=application."StudentID"
          WHERE student."StudentCode" IN ('IS211621','SE211622','IS211641','SE211642')
            AND application."CVFileID" IS NOT NULL) AS "applicationsWithCV",
        (SELECT count(*)::int FROM public."RecruitmentPosts" post
          JOIN public."Enterprises" enterprise ON enterprise."EnterpriseID"=post."EnterpriseID"
          WHERE enterprise."EnterpriseCode"='FINBRIDGE'
            AND (post."SubmissionKey"='SEED-SPRING2027-POST-SEED-JOB-SPRING2027-FINBRIDGE'
              OR post."SubmissionKey" LIKE 'SEED-SPRING2027-POST-SEED-JOB-SPRING2027-FINBRIDGE-%')) AS "finBridgePosts"`);
    console.log(`Seed summary: ${JSON.stringify(summary.rows[0])}`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  const code = error.code ? ` [${String(error.code).replace(/[^A-Za-z0-9_]/g, '')}]` : '';
  console.error(`db/database failed${code}: ${error.message || 'unknown error'}`);
  process.exitCode = 1;
});
