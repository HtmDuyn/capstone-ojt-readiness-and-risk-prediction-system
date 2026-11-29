const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
const { pool } = require('../dist/config/database');

(async () => {
  if (!pool) throw new Error('DATABASE_UNAVAILABLE');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SET LOCAL statement_timeout = '15s'");
    // Chỉ bổ sung cột nullable; giữ nguyên nhiệm vụ, bài nộp và lịch sử đang có.
    await client.query('ALTER TABLE public."InternshipTasks" ADD COLUMN IF NOT EXISTS "AssignedByName" varchar(150)');
    await client.query('COMMIT');
    console.log('Đã bổ sung cột tên mentor/người giao nhiệm vụ. Dữ liệu hiện có được giữ nguyên.');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
})().catch(error => {
  console.error('Không cập nhật được cột người giao nhiệm vụ:', error.code || 'FAILED');
  process.exitCode = 1;
}).finally(() => pool?.end());
