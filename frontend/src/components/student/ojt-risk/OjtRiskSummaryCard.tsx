import { ShieldAlert } from 'lucide-react';
import type { RiskAssessment } from '@/services/studentService';
import { RiskLevelChart } from '../dashboard/DashboardCharts';
import { OjtCompletionCelebration } from './OjtCompletionCelebration';

export function OjtRiskSummaryCard({ risk }: { risk: RiskAssessment | null }) {
  return <section className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-200/30" aria-label="Mức cảnh báo OJT">
    <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><ShieldAlert size={18} className="text-blue-600" aria-hidden="true"/>Mức cảnh báo OJT</h3>
    {risk?.risk.completed
      ? <div className="my-auto py-4"><OjtCompletionCelebration/></div>
      : <div className="flex flex-1 flex-col justify-center py-3"><RiskLevelChart level={risk?.risk.level??'INSUFFICIENT_DATA'}/></div>}
  </section>;
}
