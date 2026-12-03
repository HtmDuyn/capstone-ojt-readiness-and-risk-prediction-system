import { runManualOjtAssessment } from '../../../modules/eligibility/assessments/automatic-assessment.service';
import { listOjtEligibilityResults } from '../../../modules/eligibility/official-results/frontend-results.service';
import { inputError as invalid } from '../../../shared/errors';
import { respond } from './response';

export const getEligibilityResults = respond(req => listOjtEligibilityResults(req.query));

export const runEligibilityAssessment = respond(req => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length) {
    throw invalid('Không cần gửi kết quả xét; hệ thống tự đọc dữ liệu học vụ hiện tại.');
  }
  return runManualOjtAssessment(req.user!.userId);
});
