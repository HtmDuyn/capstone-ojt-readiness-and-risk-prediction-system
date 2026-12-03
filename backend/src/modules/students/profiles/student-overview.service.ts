import { inputError as invalid } from '../../../shared/errors';
import { positiveId } from '../../../shared/validation/primitives';
import { queryStudentOverview,type OverviewGroup } from './student-overview.repository';

export async function studentOverview(params: Record<string, unknown>) {
  for (const key of Object.keys(params)) {
    if (key !== 'majorId' && key !== 'cohortId' && key !== 'academicPeriodId') throw invalid(`Unknown query parameter: ${key}.`);
  }
  const majorId = params.majorId === undefined ? null : positiveId(params.majorId, 'majorId');
  const cohortId = params.cohortId === undefined ? null : positiveId(params.cohortId, 'cohortId');
  const academicPeriodId = params.academicPeriodId === undefined ? null : positiveId(params.academicPeriodId, 'academicPeriodId');
  const result = await queryStudentOverview(majorId, cohortId, academicPeriodId);

  const sum = (key: keyof OverviewGroup) => result.rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);
  const summary = {
    total: sum('total'), eligible: sum('eligible'), notEligible: sum('notEligible'),
    insufficientData: sum('insufficientData'), awaitingConfirmation: sum('awaitingConfirmation'),
    currentEvaluation: {
      eligible: sum('evaluationEligible'), notEligible: sum('evaluationNotEligible'),
      reviewRequired: sum('reviewRequired'),
    },
    staleConfirmations: sum('staleConfirmations'),
  };
  const groups = result.rows.map(row => ({
    id: row.cohortId,
    name: row.cohortId === null ? null : row.cohortName ?? row.cohortCode ?? String(row.cohortId),
    total: Number(row.total), eligible: Number(row.eligible), notEligible: Number(row.notEligible),
    insufficientData: Number(row.insufficientData), awaitingConfirmation: Number(row.awaitingConfirmation),
  }));
  const { total, eligible, notEligible, insufficientData, awaitingConfirmation } = summary;
  return {
    summary,
    statistics: {
      groupBy: 'cohort',
      overall: { total, eligible, notEligible, insufficientData, awaitingConfirmation },
      membershipCountsMayOverlap: false,
      groups,
    },
    unavailableProfiles: 0,
    warning: '',
  };
}
