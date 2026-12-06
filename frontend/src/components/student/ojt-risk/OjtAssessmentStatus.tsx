import { Link } from 'react-router-dom';
import type { RiskAssessment } from '@/services/studentService';

export function StudySemesterSummary({ assessment }: { assessment: RiskAssessment }) {
  const { currentSemester, actualSemester } = assessment.student;
  const delayed = assessment.risk.evidence.delayedSemesters;
  return <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
    <div><dt className="text-xs text-slate-600">Kỳ đang học</dt><dd className="mt-1 font-semibold text-slate-900">{currentSemester == null ? 'Chưa xác định' : `Kỳ ${currentSemester}`}</dd></div>
    <div><dt className="text-xs text-slate-600">Kỳ thực tế theo lịch</dt><dd className="mt-1 font-semibold text-slate-900">{actualSemester == null ? 'Chưa xác định' : `Kỳ ${actualSemester}`}</dd></div>
    {delayed != null && delayed > 0 && <div className="col-span-2 border-t border-slate-200 pt-2 text-xs font-medium text-amber-800"><dt className="sr-only">Tiến độ</dt><dd>Chậm {delayed} kỳ</dd></div>}
  </dl>;
}

export function OjtAssessmentStatus({ assessment, showResultsLink = true }: { assessment: RiskAssessment; showResultsLink?: boolean }) {
  const progress = assessment.ojtProgress;
  const passed = progress?.status === 'PASSED';
  const failed = progress?.status === 'FAILED';
  const eligible = assessment.eligibilityStatus === 'ELIGIBLE';
  const notEligible = assessment.eligibilityStatus === 'NOT_ELIGIBLE';
  const label = progress?.label ?? (eligible ? 'Đủ điều kiện học vụ' : notEligible ? 'Chưa đủ điều kiện OJT' : 'Chưa xác định điều kiện OJT');
  const tone = passed || eligible ? 'bg-emerald-50 text-emerald-800'
    : failed ? 'bg-rose-50 text-rose-800' : notEligible ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-800';
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <p className={`rounded-full px-3 py-1 text-sm font-semibold ${tone}`}>{label}</p>
      {progress?.score != null && <p className="text-sm font-semibold tabular-nums text-slate-700">{progress.score.toFixed(2)}/10</p>}
    </div>
    {progress ? <>
      <p className="text-sm leading-6 text-slate-700">{progress.message}</p>
      {progress.actions.map(action => <p key={action} className="text-sm leading-6 text-slate-600">{action}</p>)}
      {showResultsLink && <Link to="/student/evaluation-results" className="inline-block text-sm font-semibold text-blue-700 hover:underline">Xem kết quả OJT</Link>}
    </> : eligible ? <p className="text-xs text-slate-600">Đăng ký OJT theo kết quả xét chính thức của nhà trường.</p> : null}
  </div>;
}
