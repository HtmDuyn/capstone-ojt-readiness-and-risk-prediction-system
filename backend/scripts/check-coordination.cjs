const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function frontendUtility(name) {
  const filename = path.join(__dirname, '../../frontend/src/utils/qhdn', `${name}.ts`);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = { exports: {} };
  new Function('exports', 'module', code)(loaded.exports, loaded);
  return loaded.exports;
}
const { placementStatus } = frontendUtility('qhdnPlacement');
const { coordinationStudentKey } = frontendUtility('qhdnCoordination');
const { selectPage } = frontendUtility('qhdnPagination');
const actor = { userId: 1, roleCode: 'ADMIN' };

test('Phân biệt đăng ký OJT với ứng tuyển thực tế và giữ đủ trạng thái doanh nghiệp', () => {
  assert.equal(placementStatus({ registrationId: 1, registrationStatus: 'SUBMITTED' }), 'NOT_APPLIED');
  assert.equal(placementStatus({ applicationId: 1, applicationStatus: 'SUBMITTED' }), 'APPLIED');
  assert.equal(placementStatus({ applicationId: 1, applicationStatus: 'WITHDRAWN' }), 'NOT_APPLIED');
  assert.equal(placementStatus({ decision: 'PENDING' }), 'WAITING_RESPONSE');
  assert.equal(placementStatus({ decision: 'ACCEPTED' }), 'ACCEPTED');
  assert.equal(placementStatus({ decision: 'REJECTED', registrationStatus: 'APPROVED' }), 'REJECTED');
  assert.equal(placementStatus({ applicationId: 1, applicationStatus: 'REJECTED' }), 'REJECTED');
  assert.equal(placementStatus({ decision: 'SUPERSEDED' }), 'NOT_APPLIED');
});

test('Chọn hàng loạt không chọn nhầm cùng sinh viên ở kỳ khác', () => {
  const oldKey = coordinationStudentKey({ id: 5, ojtSemesterId: 7 });
  const currentKey = coordinationStudentKey({ id: 5, ojtSemesterId: 16 });
  assert.notEqual(oldKey, currentKey);
  const selected = selectPage(new Set([oldKey]), [currentKey], true);
  assert.equal(selected.size, 2);
  assert.deepEqual([...selectPage(selected, [currentKey], false)], [oldKey]);
  assert.deepEqual([...selectPage(new Set([1]), [2], true)], [1, 2]);
});

if (!process.argv.includes('--db')) {
  test('Ghép trạng thái đúng kỳ; hồ sơ cũ, hết hiệu lực và tài khoản ngừng hoạt động chỉ cho xem', async () => {
    const reads = require('../dist/modules/qhdn/read.repository');
    const placement = require('../dist/modules/qhdn/placement.service');
    const originalRead = reads.readTransaction, originalBoard = placement.placementBoard;
    const roster = {
      items: [
        { id: 5, ojtSemesterId: 7, semesterStatus: 'CLOSED', isActive: true, isFreshEligible: false },
        { id: 5, ojtSemesterId: 16, curriculumSemester: 6, semesterStatus: 'ACTIVE', isActive: true, isFreshEligible: true },
        { id: 6, ojtSemesterId: 16, semesterStatus: 'ACTIVE', isActive: true, isFreshEligible: false },
        { id: 7, ojtSemesterId: 16, semesterStatus: 'ACTIVE', isActive: false, isFreshEligible: true },
      ],
      semesters: [{ id: 15, name: 'Kỳ không có hồ sơ', status: 'ACTIVE' }], total: 4, page: 1, limit: 20,
    };
    reads.readTransaction = async () => roster;
    placement.placementBoard = async ({ ojtSemesterId }) => ({
      context: { roundCount: 0, unfinished: 0 },
      items: ojtSemesterId === 7 ? [{ id: 5, decision: 'ACCEPTED', companyId: 1 }]
        : [5, 6, 7].map(id => ({ id, decision: 'REJECTED', companyId: 2 })),
    });
    try {
      const { coordinationStudents } = require('../dist/modules/qhdn/coordination-students.service');
      const result = await coordinationStudents({}, actor);
      assert.deepEqual(result.items.map(s => s.decision), ['ACCEPTED', 'REJECTED', 'REJECTED', 'REJECTED']);
      assert.deepEqual(result.items.map(s => s.canCoordinate), [false, true, false, false]);
      assert.deepEqual(result.items.map(s => s.companyId), [1, 2, 2, 2]);
      assert.equal(result.semesters[0].id, 15);
      await assert.rejects(coordinationStudents({}, { userId: 1, roleCode: 'STUDENT' }));
    } finally {
      reads.readTransaction = originalRead;
      placement.placementBoard = originalBoard;
    }
  });
  test('API điều phối từ chối ghi vào kỳ đã đóng trước khi thay đổi hồ sơ sinh viên', async () => {
    const repository = require('../dist/modules/academic/academic.repository');
    const original = repository.academicTransaction;
    repository.academicTransaction = async work => work({ async query(sql) {
      if (sql.includes('to_regclass')) return { rows: [{ ready: true }] };
      if (sql.includes('FROM "OJTSemesters"')) return { rows: [{ Status: 'CLOSED' }] };
      throw Error('A closed semester must not reach student or write queries.');
    } });
    try {
      const { supplementPlacement } = require('../dist/modules/qhdn/placement.service');
      await assert.rejects(supplementPlacement({ studentId: 5, ojtSemesterId: 7, positionId: 1,
        source: 'QHDN_COORDINATION', reason: 'Kiểm tra kỳ đã đóng' }, actor), { errorCode: 'OJT_SEMESTER_CLOSED' });
    } finally { repository.academicTransaction = original; }
  });
} else {
  test('DB chỉ đọc: danh mục đủ kỳ, hồ sơ đủ trạng thái, phân trang và lọc kỳ đúng', async () => {
    require('../dist/config/env');
    const { pool } = require('../dist/config/database');
    const { coordinationStudents } = require('../dist/modules/qhdn/coordination-students.service');
    const { studentDossier } = require('../dist/modules/qhdn/student-profile.service');
    try {
      const client = await pool.connect();
      let expected, catalog;
      try {
        await client.query('BEGIN READ ONLY');
        expected = (await client.query(`SELECT r."StudentID" AS id,r."OJTSemesterID" AS "ojtSemesterId",
          co."CoordinationID" AS "coordinationId",co."Decision" AS decision
          FROM "OJTRegistrations" r JOIN "Students" s USING("StudentID") JOIN "OJTSemesters" t USING("OJTSemesterID")
          LEFT JOIN LATERAL(SELECT * FROM "StudentEnterpriseCoordination" c WHERE c."RegistrationID"=r."RegistrationID"
            ORDER BY c."CoordinationID" DESC LIMIT 1) co ON true
          WHERE s."DeletedAt" IS NULL AND t."Status" IN ('ACTIVE','OPEN','CLOSED')`)).rows;
        catalog = (await client.query(`SELECT "OJTSemesterID" AS id FROM "OJTSemesters"
          WHERE "Status" IN ('ACTIVE','OPEN','CLOSED') ORDER BY 1`)).rows;
        await client.query('ROLLBACK');
      } finally { client.release(); }
      const result = await coordinationStudents({ page: 1, limit: 100 }, actor);
      for (let page = 2; result.items.length < result.total; page++) {
        result.items.push(...(await coordinationStudents({ page, limit: 100 }, actor)).items);
      }
      assert.equal(result.items.length, result.total);
      const byKey = new Map(result.items.map(s => [coordinationStudentKey(s), s]));
      assert.ok(result.items.every(s => ['ACTIVE', 'CLOSED'].includes(s.semesterStatus)));
      assert.equal(byKey.size, result.total, 'Duplicate student/semester rows');
      assert.deepEqual(result.semesters.map(s => s.id).sort((a,b) => a-b), catalog.map(s => s.id));
      for (const expectedStudent of expected) {
        const student = byKey.get(coordinationStudentKey(expectedStudent));
        assert.ok(student, `Missing registration in semester ${expectedStudent.ojtSemesterId}`);
        assert.equal(student.coordinationId ?? null, expectedStudent.coordinationId);
        assert.equal(student.decision ?? null, expectedStudent.decision);
        if (student.semesterStatus === 'CLOSED') assert.equal(student.canCoordinate, false);
      }
      const first = await coordinationStudents({ page: 1, limit: 1 }, actor);
      const second = await coordinationStudents({ page: 2, limit: 1 }, actor);
      assert.equal(first.total, result.total);
      assert.equal(coordinationStudentKey(first.items[0]), coordinationStudentKey(result.items[0]));
      assert.equal(coordinationStudentKey(second.items[0]), coordinationStudentKey(result.items[1]));
      for (const id of new Set(result.items.map(s => s.ojtSemesterId))) {
        const scoped = await coordinationStudents({ ojtSemesterId: id, page: 1, limit: 100 }, actor);
        assert.deepEqual(scoped.items.map(coordinationStudentKey), result.items.filter(s => s.ojtSemesterId === id).map(coordinationStudentKey));
      }
      for (const student of [result.items.find(s => s.semesterStatus === 'CLOSED'), result.items.find(s => s.decision === 'REJECTED')].filter(Boolean)) {
        const dossier = await studentDossier(student.id, { ojtSemesterId: student.ojtSemesterId }, actor);
        assert.equal(dossier.ojtSemesterId, student.ojtSemesterId);
        assert.equal(dossier.decision, student.decision);
      }
      const counts = {};
      for (const student of result.items) { const status = placementStatus(student); counts[status] = (counts[status] ?? 0) + 1; }
      console.log('Verified DB roster:', JSON.stringify({ total: result.total, semesters: result.semesters.length, counts }));
    } finally { await pool?.end(); }
  });
}
