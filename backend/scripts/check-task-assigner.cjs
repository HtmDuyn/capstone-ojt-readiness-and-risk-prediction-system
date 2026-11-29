const assert = require('node:assert/strict');
const { test } = require('node:test');
const repository = require('../dist/modules/academic/academic.repository');
const { fingerprint } = require('../dist/modules/eligibility/eligibility.service');
const { assignTasks } = require('../dist/modules/qhdn/task.service');
const actor = { userId: 9, roleCode: 'ENTERPRISE' };
let activeClient;
repository.academicTransaction = async work => work(activeClient);

function fixture({ companyId = 7, prior } = {}) {
  let previous = prior;
  const inserts = [];
  activeClient = { async query(sql, args = []) {
    const result = rows => ({ rows, rowCount: rows.length });
    if (sql.startsWith('SELECT "UserID","Detail"')) return result(previous ? [{ UserID: actor.userId, data: previous }] : []);
    if (sql.startsWith('SELECT eu.')) return result([{ EnterpriseID: 7 }]);
    if (sql.startsWith('SELECT a."AssignmentID",a."EnterpriseID"')) return result(args[0].map(id => ({ AssignmentID: id, EnterpriseID: companyId, Status: 'ACTIVE', EvaluationFinalized: false })));
    if (sql.startsWith('SELECT to_char(clock_timestamp()')) return result([{ instant: '2026-11-29T09:00:00.000000' }]);
    if (sql.startsWith('SELECT a."AssignmentID" AS "assignmentId"')) return result([]);
    if (sql.includes('FROM pg_attribute')) return result([{ ready: true }]);
    if (sql.startsWith('INSERT INTO "InternshipTasks"')) {
      inserts.push(args);
      return result(args[0].flatMap(assignmentId => args[1].map((name, index) => ({ id: assignmentId * 100 + index, assignmentId, assignedAt: args[4], assignedByName: args[5][index] }))));
    }
    if (sql.startsWith('INSERT INTO "AuditLogs"')) { previous = JSON.parse(args[4]).after; return result([]); }
    throw Error('Unexpected SQL: ' + sql.slice(0, 100));
  }};
  return { inserts };
}
const request = (assignedByName = 'Trần Minh Anh (Tech Lead)') => ({
  assignmentIds: [1, 2], tasks: [{ name: 'Task A', dueDate: '2026-12-02T17:00', assignedByName }], idempotencyKey: 'test-mentor',
});

test('Lưu đúng tên mentor đã trim cho từng sinh viên và từng task', async () => {
  const f = fixture();
  const body = request('  Trần Minh Anh (Tech Lead)  ');
  body.tasks.push({ name: 'Task B', dueDate: '2026-12-03T17:00', assignedByName: 'Nguyễn Thị Mai' });
  const result = await assignTasks(body, actor);
  assert.equal(result.created, 4);
  assert.deepEqual(f.inserts[0][5], ['Trần Minh Anh (Tech Lead)', 'Nguyễn Thị Mai']);
  assert.deepEqual(result.tasks.map(task => task.assignedByName), ['Trần Minh Anh (Tech Lead)', 'Nguyễn Thị Mai', 'Trần Minh Anh (Tech Lead)', 'Nguyễn Thị Mai']);
});

test('Bỏ trống tên mentor giữ null, không tự gán tên mẫu', async () => {
  fixture();
  const result = await assignTasks(request('   '), actor);
  assert.ok(result.tasks.every(task => task.assignedByName === null));
});

test('Tên mentor quá dài hoặc sai kiểu bị chặn trước khi ghi dữ liệu', async () => {
  const f = fixture();
  for (const value of ['a'.repeat(151), 1, {}, []]) {
    await assert.rejects(assignTasks(request(value), actor), { errorCode: 'INVALID_ACADEMIC_INPUT' });
  }
  assert.equal(f.inserts.length, 0);
});

test('Retry cùng nội dung không tạo task trùng; đổi mentor với cùng key bị từ chối', async () => {
  const f = fixture();
  const first = await assignTasks(request(), actor);
  const retry = await assignTasks(request(), actor);
  assert.equal(retry.replayed, true);
  assert.deepEqual(retry.tasks, first.tasks);
  await assert.rejects(assignTasks(request('Leader khác'), actor), { statusCode: 409 });
  assert.equal(f.inserts.length, 1);
});

test('Request cũ chưa có mentor vẫn dùng được hash idempotency trước đây', async () => {
  const body = request(); delete body.tasks[0].assignedByName;
  const prior = { key: body.idempotencyKey, hash: fingerprint({ ids: [1, 2], tasks: [{ name: 'Task A', description: null, dueDate: '2026-12-02T17:00' }] }), result: { created: 2, tasks: [{ id: 1, assignmentId: 1 }, { id: 2, assignmentId: 2 }] } };
  const f = fixture({ prior });
  assert.equal((await assignTasks(body, actor)).replayed, true);
  assert.equal(f.inserts.length, 0);
});

test('Không giao task ngoài phạm vi doanh nghiệp', async () => {
  const f = fixture({ companyId: 8 });
  await assert.rejects(assignTasks(request(), actor), { errorCode: 'FORBIDDEN' });
  assert.equal(f.inserts.length, 0);
});
