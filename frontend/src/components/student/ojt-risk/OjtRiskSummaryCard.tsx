import { Activity, ArrowRight, HandHeart, Heart, Info, ShieldAlert, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RiskAssessment } from '@/services/studentService';
import type { CourseResult } from '@/types/student/portal';
import { RiskLevelChart } from '../dashboard/DashboardCharts';
import { OjtCompletionCelebration } from './OjtCompletionCelebration';
import { focusClass, riskTheme } from './risk-ui';

const progressLabels = {
  ON_TRACK: 'Đúng tiến độ',
  DELAYED: 'Chậm tiến độ',
  AHEAD: 'Vượt tiến độ',
  UNKNOWN: 'Chưa xác định',
};

function FailedOjtResult({ attempt }: { attempt: CourseResult }) {
  const period = attempt.periodName || attempt.periodCode;
  const score = attempt.score != null && Number.isFinite(attempt.score)
    ? attempt.score.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : null;

  return (
    <div className="my-auto pt-4 motion-safe:animate-[ojt-result-enter_420ms_ease-out_both]">
      <div className="rounded-2xl border border-rose-100 bg-gradient-to-br from-rose-50 via-white to-violet-50/70 p-4 sm:p-5">
        <div className="flex flex-col items-center text-center">
          <span className="relative grid size-[4.5rem] place-items-center" aria-hidden="true">
            <span className="absolute inset-1.5 rounded-full border border-rose-200/80" />
            <span className="absolute inset-1.5 hidden rounded-full border border-rose-300 motion-safe:block motion-safe:animate-[ojt-support-ripple_1.45s_ease-out_2_both]" />
            <span className="absolute inset-1.5 hidden rounded-full border border-violet-300 motion-safe:block motion-safe:animate-[ojt-support-ripple_1.45s_ease-out_240ms_2_both]" />
            <span className="relative grid size-12 place-items-center rounded-full bg-white text-rose-600 shadow-sm ring-1 ring-rose-100 motion-safe:animate-[ojt-support-float_1.7s_ease-in-out_2]">
              <HandHeart size={27} strokeWidth={1.6} />
            </span>
            <Heart size={15} strokeWidth={1.7} className="absolute -left-3 top-3 text-rose-500 motion-safe:animate-[ojt-support-spark_1.45s_ease-in-out_2]" />
            <Sparkles size={17} strokeWidth={1.7} className="absolute -right-3 bottom-3 text-violet-500 motion-safe:animate-[ojt-support-spark_1.45s_ease-in-out_240ms_2]" />
          </span>
          <p className="mt-2.5 text-base font-semibold text-slate-900">Chưa đạt học phần OJT</p>
          <p className="mt-0.5 text-xs text-slate-600">OJT202 · Lần học {attempt.attemptNumber}</p>
          <p className="mt-2 max-w-xs text-sm leading-5 text-slate-700">Cố gắng lên nhé! Hãy ôn lại những phần còn vướng và chuẩn bị từng bước cho kỳ OJT sau.</p>
        </div>
        {(score !== null || period) && (
          <dl className="mt-4 space-y-2 rounded-xl border border-white bg-white/80 p-3 text-sm">
            {score !== null && <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-slate-600">Điểm học phần</dt><dd className="font-semibold tabular-nums text-slate-900">{score} / 10</dd></div>}
            {period && <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-slate-600">Học kỳ</dt><dd className="min-w-0 break-words font-semibold text-slate-900">{period}</dd></div>}
          </dl>
        )}
      </div>
      <Link to="/student/academic-profile" className={`group mt-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-blue-700 hover:underline ${focusClass}`}>
        Xem bảng điểm <ArrowRight size={15} className="motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

export function OjtRiskSummaryCard({ risk, compact = false, failedAttempt }: {
  risk: RiskAssessment | null;
  compact?: boolean;
  failedAttempt?: CourseResult;
}) {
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
      ) : failedAttempt ? (
        <FailedOjtResult attempt={failedAttempt} />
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
