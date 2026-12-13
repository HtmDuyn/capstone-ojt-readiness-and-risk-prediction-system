import { ChevronDown,ChevronUp,Info } from 'lucide-react';
import type { RiskAssessment } from '@/services/studentService';
import { cardClass,focusClass } from './risk-ui';

export function RecommendationSummary({data,embedded=false}:{data:RiskAssessment;embedded?:boolean}){
  if (data.roadmap.status === 'OUT_OF_SCOPE') return null;
  return <section aria-label="Lưu ý về đánh giá OJT" className={embedded?'min-w-0':`${cardClass} p-5 sm:p-6`}>
    <div className="flex items-start gap-2 text-xs leading-relaxed text-slate-500"><Info size={14} className="mt-0.5 shrink-0" aria-hidden="true"/><p>Lịch mở lớp, quyền đăng ký môn và kết quả xét OJT chính thức do nhà trường xác nhận.</p></div>
    {embedded ? <details className="group mt-4 rounded-lg border border-slate-200 bg-white" onToggle={event => event.currentTarget.querySelector('summary')?.setAttribute('aria-expanded', String(event.currentTarget.open))}>
      <summary aria-expanded={false} className={`flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100 [&::-webkit-details-marker]:hidden ${focusClass}`}>
        <span>Phạm vi đánh giá rủi ro</span>
        <span className="flex shrink-0 items-center gap-2 text-sm font-medium text-slate-700">
          <span className="group-open:hidden">Xem chi tiết</span><span className="hidden group-open:inline">Thu gọn</span>
          <ChevronDown size={20} className="group-open:hidden" aria-hidden="true"/><ChevronUp size={20} className="hidden group-open:block" aria-hidden="true"/>
        </span>
      </summary>
      <div className="border-t border-slate-200 px-4 py-4 text-sm leading-relaxed text-slate-700"><ul className="list-disc space-y-2 pl-4">{data.risk.limitations.map((l,i)=><li key={i}>{l}</li>)}</ul></div>
    </details> : <details className="mt-4 border-t border-slate-100 pt-4 text-xs text-slate-500"><summary className={`cursor-pointer rounded-md font-medium ${focusClass}`}>Phạm vi đánh giá rủi ro</summary><ul className="mt-3 list-disc space-y-2 pl-4 leading-relaxed">{data.risk.limitations.map((l,i)=><li key={i}>{l}</li>)}</ul></details>}
  </section>;
}
