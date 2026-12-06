import { Building2, CheckCircle2, GraduationCap, MessageSquareText } from 'lucide-react';
import { dateText } from '@/components/student/PortalUI';
import type { RiskAssessment } from '@/services/studentService';
import type { OjtResult } from '@/types/student/portal';

const scoreValue = (value: number | null | undefined) => value == null || !Number.isFinite(Number(value)) ? null : Number(value);
const scoreText = (value: number | null | undefined) => scoreValue(value)?.toFixed(2) ?? '—';
export const ojtOutcomeTextColor = (outcome: string | null | undefined) => {
  if (outcome === 'PASSED') return 'text-[#16a34a]';
  if (outcome === 'FAILED') return 'text-red-600';
  return 'text-slate-700';
};

export function OjtOutcomeBadge({ outcome }: { outcome: string | null | undefined }) {
  if (outcome !== 'PASSED' && outcome !== 'FAILED') return null;
  const passed = outcome === 'PASSED';
  return <span className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${passed ? 'bg-green-50' : 'bg-red-50/70'} ${ojtOutcomeTextColor(outcome)}`}>
    {passed ? 'Đạt OJT' : 'Không đạt OJT'}
  </span>;
}

type EvaluationCardProps =
  | { result: OjtResult; academicResult?: never }
  | { academicResult: NonNullable<RiskAssessment['ojtProgress']>; result?: never };

export function PublishedOjtEvaluation({ result, academicResult }: EvaluationCardProps) {
  const criteria = result?.template?.criteria?.length
    ? result.template.criteria.map(field => ({ ...field, score: result.scoreDetails?.[field.key] }))
    : [
      { key: 'completionScore', label: 'Kỹ năng chuyên ngành', weight: null, score: result?.completionScore },
      { key: 'skillScore', label: 'Kỹ năng mềm', weight: null, score: result?.skillScore },
      { key: 'attitudeScore', label: 'Thái độ', weight: null, score: result?.attitudeScore },
    ];
  const comments = result?.comments?.trim();
  const heading = result?.enterpriseName ?? 'Kết quả OJT';
  const period = result?.semesterName ?? academicResult?.periodName;
  const date = result?.publishedAt ? `Ngày công bố: ${dateText(result.publishedAt)}` : null;
  const details = [period, date].filter(Boolean).join(' · ');
  const outcome = result?.outcome ?? academicResult?.status;
  const score = result?.overallScore ?? academicResult?.score;
  const Icon = result ? Building2 : GraduationCap;

  return <article aria-label={heading} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <header className="flex flex-wrap items-start justify-between gap-3 bg-gradient-to-r from-slate-50 via-white to-orange-50/50 px-4 py-4 sm:px-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-orange-600 shadow-sm ring-1 ring-slate-200/70"><Icon size={21} aria-hidden="true"/></span>
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold text-slate-900">{heading}</h3>
          {details && <p className="mt-1 text-xs leading-relaxed text-slate-500">{details}</p>}
        </div>
      </div>
    </header>

    <div className="grid gap-5 border-t border-slate-100 px-4 py-5 sm:px-5 md:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] md:gap-6">
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-100 bg-gradient-to-br from-slate-50 to-white p-5 text-center">
        <CheckCircle2 size={22} className={ojtOutcomeTextColor(outcome)} aria-hidden="true" />
        <p className="text-sm font-medium text-slate-600">Điểm OJT</p>
        <p className="flex items-baseline gap-1.5"><strong className={`text-5xl font-extrabold tracking-tight tabular-nums ${ojtOutcomeTextColor(outcome)}`}>{scoreText(score)}</strong><span className="text-base text-slate-500">/10</span></p>
        <OjtOutcomeBadge outcome={outcome} />
      </div>
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-slate-800">Tiêu chí đánh giá</h4>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">{criteria.map(field => {
          const score = scoreValue(field.score);
          return <li key={field.key} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium text-slate-700">{field.label}</p>
                {field.weight != null && <p className="mt-0.5 text-xs text-slate-500">Trọng số: {field.weight}%</p>}
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">
                {score === null ? <span aria-label="Chưa có điểm">_</span> : <>{score.toFixed(2)} <span className="text-xs font-normal text-slate-400">/10</span></>}
              </p>
            </div>
            {score !== null && <div role="progressbar" aria-label={`Điểm ${field.label}`} aria-valuemin={0} aria-valuemax={10} aria-valuenow={Math.max(0, Math.min(10, score))} aria-valuetext={`${score.toFixed(2)} trên 10`} className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-slate-400" style={{ width: `${Math.max(0, Math.min(10, score)) * 10}%` }} /></div>}
          </li>;
        })}</ul>
      </div>
    </div>

    <div className="mx-4 mb-4 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3.5 sm:mx-5">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><MessageSquareText size={16} className="text-slate-400" aria-hidden="true"/>{result ? 'Nhận xét của doanh nghiệp' : 'Nhận xét'}</h4>
      <p className={`mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed ${comments ? 'text-slate-600' : 'italic text-slate-400'}`}>{comments || (result ? 'Doanh nghiệp chưa ghi nhận nhận xét.' : '—')}</p>
    </div>
    {academicResult?.actions.map(action => <p key={action} className="mx-4 mb-4 text-sm text-slate-600 sm:mx-5">{action}</p>)}
  </article>;
}
