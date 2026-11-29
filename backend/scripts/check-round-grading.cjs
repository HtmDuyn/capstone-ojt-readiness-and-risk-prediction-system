const assert = require('node:assert/strict');
const { test } = require('node:test');
const repository = require('../dist/modules/academic/academic.repository');
const catalog = require('../dist/modules/qhdn/catalog.service');
const grading = require('../dist/modules/academic/grading-criteria.service');
const { bulkEvaluate, submitEvaluation } = require('../dist/modules/enterprise/bulk-evaluation.service');
const actor = { userId: 9, roleCode: 'ENTERPRISE' };
let state;
const criteria = [{ key: 'skillScore', label: 'Năng lực chuyên môn', weight: 100 }];
repository.academicTransaction = async work => work({ async query(sql, params) {
  if (sql.includes('FROM "OJTResults"')) return { rows: [], rowCount: 0 };
  if (sql.includes('FROM "InternshipEvaluations"')) return { rows: state.before ? [state.before] : [], rowCount: state.before ? 1 : 0 };
  if (sql.includes('AS "EvaluatedAt"')) {
    state.scoringLookups++;
    return { rows: state.noCurrentSemester ? [] : [{ AcademicPeriodID:20, EvaluatedAt:'2026-11-30T23:59:59.123456' }] };
  }
  if (sql.includes('SELECT * FROM "AcademicPeriods"')) return { rows:[{ AcademicPeriodID:params[0], Kind:'SEMESTER' }] };
  if (sql.includes('FROM "OJTSemesters"')) {
    state.scoringPeriods.push(params[0]);
    return { rows:[{ OJTSemesterID:40 }] };
  }
  throw Error('Unexpected SQL: ' + sql);
} });
catalog.record = async (_client, _resource, id) => ({ AssignmentID:id, EnterpriseID:7, CoordinationID:id, Status:'ACTIVE' });
catalog.assertScope = async () => {};
catalog.log = async () => {};
catalog.persist = async (_client, _resource, values) => {
  state.saved.push(values);
  return { ...values, EvaluationID:state.saved.length };
};
grading.assignmentGradingCriteria = async (_client, assignmentId) => {
  state.lookups.push(assignmentId);
  return { id:state.templateId, criteria:state.templateId ? criteria : [] };
};
const reset = (overrides = {}) => state = { templateId:1, saved:[], lookups:[], before:null, scoringLookups:0, scoringPeriods:[], ...overrides };
const item = (assignmentId, templateId=1) => ({ assignmentId, templateId, scoreDetails:{skillScore:8.5} });
const request = (items, status='DRAFT') => ({ items, status, confirmed:status==='SUBMITTED', reason:'Chấm cùng bộ tiêu chí theo đợt' });

test('Sinh viên cùng đợt lưu theo bộ đã cố định, dù bộ toàn hệ thống đã thay đổi', async () => {
  reset();
  const result = await bulkEvaluate(request([item(2), item(1)]), actor);
  assert.equal(result.saved, 2);
  assert.deepEqual(state.lookups, [1,2]);
  assert.ok(state.saved.every(row => row.TemplateID===1 && row.OverallScore===8.5));
});

test('Từ chối bộ toàn hệ thống mới nếu khác bộ đã cố định của đợt', async () => {
  reset();
  await assert.rejects(bulkEvaluate(request([item(2,2)]), actor), {errorCode:'GRADING_TEMPLATE_CHANGED'});
  assert.equal(state.saved.length, 0);
});

test('Gửi điểm hàng loạt và gửi đơn đều kiểm tra bộ tiêu chí của đúng sinh viên/đợt', async () => {
  reset();
  await bulkEvaluate(request([item(2),item(3)],'SUBMITTED'), actor);
  const {assignmentId,...scores} = item(4);
  await submitEvaluation(assignmentId,{...scores,reason:'Gửi điểm cùng bộ tiêu chí'},actor);
  assert.deepEqual(state.lookups,[2,3,4]);
  assert.ok(state.saved.every(row=>row.Status==='SUBMITTED'&&row.TemplateID===1));
});

test('Giữ điểm đã chốt và cho phép gửi lại cùng nội dung khi mất phản hồi', async () => {
  reset({before:{ EvaluationID:1, AssignmentID:2, TemplateID:1, Status:'SUBMITTED', ScoreDetails:{skillScore:8.5}, Comments:null }});
  const result = await bulkEvaluate(request([item(2)],'SUBMITTED'),actor);
  assert.equal(result.items[0].replayed,true);
  assert.equal(state.saved.length,0);
  await assert.rejects(bulkEvaluate(request([item(2,2)],'SUBMITTED'),actor),{errorCode:'OJT_SCORE_FINALIZED'});
});

test('Không chấm khi đợt chưa có bộ tiêu chí áp dụng', async () => {
  reset({templateId:null});
  await assert.rejects(bulkEvaluate(request([item(2)]),actor),{errorCode:'GRADING_CRITERIA_NOT_PUBLISHED'});
  assert.equal(state.saved.length,0);
});

test('Gửi đơn và hàng loạt lưu giờ Việt Nam tại kỳ đang chấm, dù kỳ phân công khác', async () => {
  reset();
  await bulkEvaluate(request([item(2),item(3)],'SUBMITTED'), actor);
  const { assignmentId,...scores } = item(4);
  await submitEvaluation(assignmentId,{...scores,reason:'Gửi điểm trong kỳ hiện tại'},actor);
  assert.deepEqual(state.scoringPeriods,[20,20,20]);
  assert.ok(state.saved.every(row => row.EvaluatedAt==='2026-11-30T23:59:59.123456'));
});

test('Thiếu lịch học kỳ đang chấm phải báo lỗi, không gán điểm sang kỳ phân công tương lai', async () => {
  reset({noCurrentSemester:true});
  await assert.rejects(bulkEvaluate(request([item(2)],'SUBMITTED'),actor),{errorCode:'SCORING_SEMESTER_NOT_FOUND'});
  assert.equal(state.saved.length,0);
});

test('Bản nháp chưa chốt thời điểm; gửi lại điểm chính thức giữ nguyên kỳ đã chấm', async () => {
  reset();
  await bulkEvaluate(request([item(2)]),actor);
  assert.equal(state.saved[0].EvaluatedAt,null);
  assert.equal(state.scoringLookups,0);
  state.before={ ...state.saved[0], Status:'SUBMITTED', EvaluatedAt:'2026-09-01T08:00:00', EvaluationID:1 };
  const result=await bulkEvaluate(request([item(2)],'SUBMITTED'),actor);
  assert.equal(result.items[0].evaluatedAt,'2026-09-01T08:00:00');
  assert.equal(state.scoringLookups,0);
});
