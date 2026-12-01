import { listOjtEligibilityResults } from '../../../modules/eligibility/frontend-results.service';
import { runManualOjtAssessment } from '../../../modules/eligibility/automatic-assessment.service';
import { invalid } from '../../../modules/students/student.validation';
import { respond } from './response';

export const getEligibilityResults = respond(req => listOjtEligibilityResults(req.query));
export const runEligibilityAssessment = respond(req => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length) {
    throw invalid('Không cần gửi kết quả xét; hệ thống tự đọc dữ liệu học vụ hiện tại.');
  }
  return runManualOjtAssessment(req.user!.userId);
});
