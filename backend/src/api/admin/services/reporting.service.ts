import { invalid } from '../../../modules/students/student.validation';
import { findDashboardSummary } from '../repositories/admin.repository';

// Operational counts only. Eligibility decisions are stored by the batch checker.
export async function systemDashboard(params:Record<string,unknown>) {
 if(Object.keys(params).some(key=>key!=='section') || (params.section!==undefined&&!['all','summary'].includes(String(params.section))))throw invalid('Dashboard accepts only section=summary or all; prediction filters are no longer supported.');
 const summary = await findDashboardSummary();
 return {summary:{scope:'ALL_SYSTEM',...summary}};
}
