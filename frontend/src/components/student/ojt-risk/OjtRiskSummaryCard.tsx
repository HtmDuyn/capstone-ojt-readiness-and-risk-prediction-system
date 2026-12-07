import { Activity, Info, ShieldAlert } from 'lucide-react';
import type { RiskAssessment } from '@/services/studentService';
import { RiskLevelChart } from '../dashboard/DashboardCharts';
import { OjtCompletionCelebration } from './OjtCompletionCelebration';
import { riskTheme } from './risk-ui';

const progressLabels = {
  ON_TRACK: 'Đúng tiến độ',
  DELAYED: 'Chậm tiến độ',
  AHEAD: 'Vượt tiến độ',
  UNKNOWN: 'Chưa xác định',
};

export function OjtRiskSummaryCard({ risk, compact = false }: { risk: RiskAssessment | null; compact?: boolean }) {
  const assessment = risk?.risk;
  const level = assessment?.level ?? 'INSUFFICIENT_DATA';
  const evidence = assessment?.evidence;
  const progress = evidence?.progressStatus ?? 'UNKNOWN';
  const delayedSemesters = evidence?.delayedSemesters;
  const progressLabel = progress === 'DELAYED' && delayedSemesters != null && delayedSemesters > 0
    ? `Chậm ${delayedSemesters} kỳ`
    : progressLabels[progress];
  const reason = assessment?.reasons[0]?.message || (level === 'INSUFFICIENT_DATA'
    ? 'Chưa có đủ dữ liệu học vụ để xác định mức cảnh báo.'
    : 'Chưa có thông tin giải thích mức cảnh báo.');
  return (
    <section className={`flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-200/30 ${compact ? 'p-3' : 'p-5'}`} aria-label="Mức cảnh báo OJT">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <ShieldAlert size={18} className="text-blue-600" aria-hidden="true" />
        Mức cảnh báo OJT
      </h3>
      {assessment?.completed ? (
        <div className="my-auto py-4"><OjtCompletionCelebration /></div>
      ) : (
        <div className={compact ? 'mt-2 flex flex-wrap items-center gap-3' : 'flex flex-1 flex-col justify-center gap-4 pt-1'}>
          <div className={compact ? 'min-w-0 flex-[1_1_11.75rem]' : undefined}>
            <RiskLevelChart level={level} compact={compact} />
          </div>
          <div className={`grid min-w-0 ${compact ? 'flex-[2_1_13rem] gap-2' : 'gap-4'}`}>
            <div className={`flex items-start gap-2.5 rounded-xl border p-3 ${riskTheme[level].badge}`}>
              <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 break-words text-xs leading-5">
                <p className="font-semibold">Cơ sở cảnh báo</p>
                <p className="mt-0.5">{reason}</p>
              </div>
            </div>
            <dl className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-xl border border-slate-200 px-3 py-2 text-xs leading-5">
              <dt className="flex items-center gap-2 text-slate-600">
                <Activity size={15} className="shrink-0 text-slate-500" aria-hidden="true" />
                Tiến độ học tập
              </dt>
              <dd className="font-semibold tabular-nums text-slate-800">{progressLabel}</dd>
            </dl>
          </div>
        </div>
      )}
    </section>
  );
}
