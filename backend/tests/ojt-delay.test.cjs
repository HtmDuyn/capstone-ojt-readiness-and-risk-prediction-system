const assert = require('node:assert/strict');
const { test } = require('node:test');
const { assessAcademicWarning } = require('../src/modules/student-portal/risk/academic-warning.policy.ts');
const { buildRiskAndRoadmap } = require('../src/modules/student-portal/risk/ojt-risk.service.ts');

const input = {
  available: false,
  gateReasons: ['ACADEMIC_DATA_INVALID'],
  semester: 6,
  status: 'NOT_APPLICABLE',
  earnedCredits: 72,
  missingCredits: null,
  debt: 0,
  maxDebt: null,
  overdueCredits: null,
  overdueCourses: [],
  blockingCourses: null,
  projectedStatus: null,
  projectedCredits: null,
  projectedDebt: null,
  deadline: null,
};

test('reports late OJT from expected semester 7 even when eligibility is not applicable', () => {
  for (const expectedActualSemester of [7, 8, 9, 10, 14]) {
    const academicWarning = assessAcademicWarning({
      ...input,
      context: { expectedActualSemester, actualSemester: 6, issues: ['ACTUAL_SEMESTER_STALE'] },
      hasStudiedOjt202: false,
    });
    assert.equal(academicWarning.level, 'HIGH');
    assert.equal(academicWarning.reasons[0].code, 'OJT202_NOT_STARTED_ON_TIME');
    assert.match(academicWarning.reasons[0].message, new RegExp(`kỳ ${expectedActualSemester}`));

    const assessment = buildRiskAndRoadmap({ academic: { academicWarning, earlyWarning: { available: false } } }, null);
    assert.equal(assessment.status, 'ASSESSED');
    assert.equal(assessment.risk.level, 'HIGH');
    assert.equal(assessment.roadmap.status, 'NOT_AVAILABLE');
  }
});

test('keeps the existing warning before semester 7 or when OJT202 was studied without passing', () => {
  for (const [expectedActualSemester, hasStudiedOjt202] of [[null, false], [6, false], [8, true], [8, undefined]]) {
    const warning = assessAcademicWarning({ ...input, context: { expectedActualSemester }, hasStudiedOjt202 });
    assert.equal(warning.level, 'NOT_APPLICABLE');
    assert.equal(warning.reasons[0].code, 'OJT_CONDITION_NOT_APPLICABLE');
  }
});

test('exposes the completed OJT202 label and reason at later semesters', () => {
  const academicWarning = assessAcademicWarning({
    ...input,
    context: { expectedActualSemester: 14, hasPassedOjt202: true, issues: [] },
    hasStudiedOjt202: true,
  });
  const assessment = buildRiskAndRoadmap({ academic: { academicWarning } }, null);
  assert.equal(assessment.risk.level, 'NOT_APPLICABLE');
  assert.equal(assessment.risk.label, 'Đã đạt OJT202');
  assert.equal(assessment.risk.reasons[0].code, 'OJT202_ALREADY_PASSED');
});
