import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluationTableColumns, evaluationAverage } from '../src/utils/enterprise/enterpriseEvaluation.ts';
const criteria = (weights = [40, 30, 30]) => weights.map((weight, index) => ({ key: `criterion_${index + 1}`, label: ['Kỹ năng chuyên ngành', 'Kỹ năng mềm', 'Thái độ'][index], weight }));

test('Đổi trọng số không nhân đôi cột khi hồ sơ dùng nhiều phiên bản', () => {
  const rows = [{ templateId: 1, criteria: criteria() }, { templateId: 2, criteria: criteria([60, 20, 20]) }];
  const columns = evaluationTableColumns(rows);
  assert.equal(columns.length, 3);
  assert.deepEqual(columns.map(column => column.key), ['criterion_1', 'criterion_2', 'criterion_3']);
  assert.ok(columns.every(column => column.weight === null));
  assert.equal(columns[0].criteriaByTemplate.get(1).weight, 40);
  assert.equal(columns[0].criteriaByTemplate.get(2).weight, 60);
});

test('Phiên bản mới cùng trọng số vẫn dùng một bộ cột và một trọng số ở tiêu đề', () => {
  const columns = evaluationTableColumns([{ templateId: 1, criteria: criteria() }, { templateId: 2, criteria: criteria() }]);
  assert.equal(columns.length, 3);
  assert.deepEqual(columns.map(column => column.weight), [40, 30, 30]);
});

test('Chỉ tiêu chí được thêm thật mới tạo cột mới; hồ sơ cũ không mượn tiêu chí bản mới', () => {
  const newer = [...criteria([30, 30, 20]), { key: 'criterion_4', label: 'Báo cáo', weight: 20 }];
  const columns = evaluationTableColumns([{ templateId: 1, criteria: criteria() }, { templateId: 2, criteria: newer }]);
  assert.equal(columns.length, 4);
  assert.equal(columns[3].criteriaByTemplate.has(1), false);
  assert.equal(columns[3].criteriaByTemplate.get(2).label, 'Báo cáo');
});

test('Nhãn mới của cùng mã tiêu chí không tạo cột và không phụ thuộc thứ tự hồ sơ', () => {
  const newer = [{ key: 'criterion_1', label: 'Chuyên môn', weight: 100 }];
  const old = [{ key: 'criterion_1', label: 'Kỹ năng chuyên ngành', weight: 100 }];
  const columns = evaluationTableColumns([{ templateId: 2, criteria: newer }, { templateId: 1, criteria: old }]);
  assert.equal(columns.length, 1);
  assert.equal(columns[0].label, 'Chuyên môn');
  assert.equal(columns[0].criteriaByTemplate.get(1).label, 'Kỹ năng chuyên ngành');
});

test('Hai mã khác nhau dù trùng nhãn vẫn là hai tiêu chí riêng', () => {
  const columns = evaluationTableColumns([{ templateId: 1, criteria: [{ key: 'a', label: 'Kỹ năng', weight: 50 }, { key: 'b', label: 'Kỹ năng', weight: 50 }] }]);
  assert.equal(columns.length, 2);
});

test('Ghép cột không đổi điểm, trọng số hoặc tổng của từng hồ sơ', () => {
  const rows = [
    { templateId: 1, criteria: criteria(), scoreDetails: { criterion_1: '10', criterion_2: '0', criterion_3: '0' } },
    { templateId: 2, criteria: criteria([60, 20, 20]), scoreDetails: { criterion_1: '10', criterion_2: '0', criterion_3: '0' } },
  ];
  const snapshot = structuredClone(rows);
  evaluationTableColumns(rows);
  assert.deepEqual(rows, snapshot);
  assert.equal(evaluationAverage(rows[0]), 4);
  assert.equal(evaluationAverage(rows[1]), 6);
});

test('Hồ sơ chưa có tiêu chí và nhiều sinh viên cùng phiên bản không sinh thêm cột', () => {
  assert.deepEqual(evaluationTableColumns([{ templateId: null, criteria: [] }]), []);
  assert.equal(evaluationTableColumns(Array.from({ length: 50 }, () => ({ templateId: 1, criteria: criteria() }))).length, 3);
});

const legacyCriteria = [
  { key: 'completionScore', label: 'Hoàn thành công việc', weight: 40 },
  { key: 'skillScore', label: 'Năng lực chuyên môn', weight: 35 },
  { key: 'attitudeScore', label: 'Thái độ và kỷ luật', weight: 25 },
];

test('Sinh viên chưa chấm chỉ có cột theo bộ mới khi danh sách có điểm đã chốt theo bộ cũ', () => {
  const rows = [
    { templateId: 1, status: 'SUBMITTED', criteria: legacyCriteria },
    { templateId: 2, status: 'NEW', criteria: criteria([40, 20, 40]) },
  ];
  const columns = evaluationTableColumns(rows);
  assert.deepEqual(columns.map(column => column.key), ['criterion_1', 'criterion_2', 'criterion_3']);
  assert.deepEqual(columns.map(column => column.weight), [40, 20, 40]);
  assert.ok(columns.every(column => !column.criteriaByTemplate.has(1)));
});

test('Điểm nháp chưa gửi dùng cột mới; lọc chỉ hồ sơ đã chốt vẫn xem được cột cũ', () => {
  const submitted = { templateId: 1, status: 'SUBMITTED', criteria: legacyCriteria };
  assert.equal(evaluationTableColumns([submitted, { templateId: 2, status: 'DRAFT', criteria: criteria() }]).length, 3);
  assert.deepEqual(evaluationTableColumns([submitted]).map(column => column.key), ['completionScore', 'skillScore', 'attitudeScore']);
});

test('Cùng mã tiêu chí vẫn giữ trọng số riêng của hồ sơ đã chốt', () => {
  const columns = evaluationTableColumns([
    { templateId: 1, status: 'SUBMITTED', criteria: criteria() },
    { templateId: 2, status: 'NEW', criteria: criteria([60, 20, 20]) },
  ]);
  assert.equal(columns.length, 3);
  assert.equal(columns[0].weight, null);
  assert.equal(columns[0].criteriaByTemplate.get(1).weight, 40);
  assert.equal(columns[0].criteriaByTemplate.get(2).weight, 60);
});

test('Hồ sơ chưa chấm chưa có tiêu chí không mượn cột từ hồ sơ đã chốt', () => {
  assert.deepEqual(evaluationTableColumns([
    { templateId: null, status: 'NEW', criteria: [] },
    { templateId: 1, status: 'SUBMITTED', criteria: legacyCriteria },
  ]), []);
});

test('Lọc một đợt hiện đủ tiêu chí của hồ sơ đã gửi QHDN, không ẩn theo hồ sơ chưa chấm', () => {
  const rows = [
    { templateId: 1, status: 'SUBMITTED', criteria: legacyCriteria },
    { templateId: 2, status: 'NEW', criteria: criteria() },
  ];
  const columns = evaluationTableColumns(rows, { includeSubmittedCriteria: true });
  assert.equal(columns.length, 6);
  for (const criterion of legacyCriteria) {
    assert.deepEqual(columns.find(column => column.key === criterion.key).criteriaByTemplate.get(1), criterion);
  }
});

test('Cùng đợt dùng một bộ tiêu chí, điểm đã chốt và chưa chấm cùng dùng ba cột', () => {
  const rows = [
    { templateId: 1, status: 'SUBMITTED', criteria: legacyCriteria },
    { templateId: 1, status: 'NEW', criteria: legacyCriteria },
  ];
  const columns = evaluationTableColumns(rows, { includeSubmittedCriteria: true });
  assert.deepEqual(columns.map(column => column.key), ['completionScore', 'skillScore', 'attitudeScore']);
  assert.deepEqual(columns.map(column => column.weight), [40, 35, 25]);
});
