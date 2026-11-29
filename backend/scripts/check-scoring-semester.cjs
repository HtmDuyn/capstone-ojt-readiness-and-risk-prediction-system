const assert = require('node:assert/strict');
const { test } = require('node:test');
const { scoringSemesterJoin } = require('../dist/modules/ojt-results/scoring-semester');

// Read-only PostgreSQL fixtures: CTEs shadow production tables for this query.
test('Kỳ điểm theo ngày chấm, không theo kỳ tuyển dụng, ngày công bố hoặc timezone máy chủ',
  { skip: !process.argv.includes('--db') }, async () => {
    require('../dist/config/env');
    const { Client } = require('pg');
    const { databaseConfig, pool } = require('../dist/config/database');
    const client = new Client({ connectionString:databaseConfig.url, ssl:databaseConfig.ssl,
      connectionTimeoutMillis:5000, statement_timeout:5000 });
    try {
      assert.ok(databaseConfig.url,'Database must be configured for --db');
      await client.connect();
      await client.query('BEGIN READ ONLY');
      for (const timezone of ['UTC','Asia/Ho_Chi_Minh','America/Los_Angeles']) {
        await client.query("SELECT set_config('TimeZone',$1,true)",[timezone]);
        for (const alias of ['ev','t']) {
          const result=await client.query(`WITH
            "AcademicPeriods" ("AcademicPeriodID","Kind","StartDate","EndDate") AS (
              VALUES (1,'SEMESTER',DATE '2026-09-01',DATE '2026-12-31'),
                (2,'SEMESTER',DATE '2027-01-01',DATE '2027-04-30'),
                (3,'BLOCK3',DATE '2026-11-01',DATE '2026-12-31')),
            "OJTSemesters" ("OJTSemesterID","AcademicPeriodID","StartDate","EndDate") AS (
              VALUES (10,1,DATE '2026-09-01',DATE '2026-12-31'),
                (20,2,DATE '2027-01-01',DATE '2027-04-30'),
                (30,NULL,DATE '2026-09-01',DATE '2026-12-31'),
                (40,3,DATE '2026-11-01',DATE '2026-12-31'),
                (50,NULL,DATE '2025-01-01',DATE '2025-04-30')),
            evaluations (id,"EvaluatedAt","RecruitmentSemesterID") AS (
              VALUES (1,TIMESTAMP '2026-11-30 12:00:00',20),
                (2,TIMESTAMP '2026-12-31 23:59:59.999999',20),
                (3,TIMESTAMP '2027-01-01 00:00:00',10),
                (4,TIMESTAMP '2025-08-01 12:00:00',20),
                (5,NULL,20),
                (6,TIMESTAMP '2025-02-01 12:00:00',20))
            SELECT ${alias}.id,scoring_term."OJTSemesterID" AS semester
            FROM evaluations ${alias} ${scoringSemesterJoin(alias)} ORDER BY ${alias}.id`);
          assert.deepEqual(result.rows.map(row=>row.semester),[10,10,20,null,null,50],timezone+'/'+alias);
        }
      }
    } finally {
      await client.query('ROLLBACK').catch(()=>{});
      await client.end().catch(()=>{});
      await pool?.end();
    }
  });
