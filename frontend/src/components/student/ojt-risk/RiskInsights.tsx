import { BookOpenCheck,CalendarClock,CheckCircle2,GitBranch,Layers3,Route,TriangleAlert,type LucideIcon } from 'lucide-react';
import type { RiskAssessment } from '@/services/studentService';
import { Badge,cardClass,SectionTitle } from './risk-ui';

const labels:Record<string,{title:string;icon:LucideIcon}>={
  CREDIT_SHORTFALL:{title:'Tín chỉ cần bổ sung',icon:Layers3},EXCESS_DEBT:{title:'Số môn chưa đạt vượt giới hạn',icon:BookOpenCheck},
  CURRENT_REQUIREMENTS_MET:{title:'Đáp ứng ngưỡng hiện tại',icon:CheckCircle2},ON_TRACK_FOR_CURRENT_STAGE:{title:'Tiến độ phù hợp',icon:Route},
  MONITORING_UNAVAILABLE:{title:'Cần bổ sung thông tin học vụ',icon:TriangleAlert},ASSESSMENT_DEADLINE_PASSED:{title:'Đã đến hạn xét OJT',icon:CalendarClock},
  OJT_STAGE_REACHED:{title:'Đã đến giai đoạn thực tập',icon:CalendarClock},CURRENT_COURSES_COULD_CLOSE_GAP:{title:'Theo dõi kết quả môn đang học',icon:BookOpenCheck},
  CURRENT_COURSES_DO_NOT_CLOSE_GAP:{title:'Cần bổ sung kế hoạch học tập',icon:Route},LATE_STAGE_PREREQUISITE_BOTTLENECK:{title:'Môn tiên quyết đang chặn lộ trình',icon:GitBranch},
  PATHWAY_FOLLOW_UP_REQUIRED:{title:'Tiến độ cần được theo dõi',icon:Route},SCENARIO_UNAVAILABLE:{title:'Chưa đủ dữ liệu môn đang học',icon:TriangleAlert},
  PATHWAY_BASELINE_INCOMPLETE:{title:'Lộ trình cần được đối soát',icon:Route},
};
export function RiskInsights({data,embedded=false,rows=false,profileStyle=false}:{data:RiskAssessment;embedded?:boolean;rows?:boolean;profileStyle?:boolean}){
  const level=data.risk.level;
  return <section aria-label="Phân tích nguyên nhân rủi ro" className={embedded?'min-w-0':`${cardClass} p-5 sm:p-6`}>{embedded ? <><h3 className="text-base font-semibold text-slate-900">Phân tích nguyên nhân rủi ro</h3><p className="mt-1 text-sm leading-relaxed text-slate-500">Các yếu tố được ghi nhận từ tiến độ học tập và điều kiện OJT của bạn.</p></> : <SectionTitle eyebrow="Hiểu rõ đánh giá" title="Phân tích nguyên nhân rủi ro" description="Các yếu tố được ghi nhận từ tiến độ học tập và điều kiện OJT của bạn."/>}
    {profileStyle?<div className="mt-3 grid items-start gap-2 sm:grid-cols-2">{data.risk.reasons.map(r=>{
      const {title,icon:Icon}=labels[r.code]??(/^L\d{2}$/.test(r.code)?{title:'Tiến độ và điều kiện thuận lợi',icon:CheckCircle2}:/^H\d{2}$/.test(r.code)?{title:'Nguy cơ không kịp kỳ OJT',icon:TriangleAlert}:/^M\d{2}$/.test(r.code)?{title:'Cần theo dõi kế hoạch học tập',icon:Route}:{title:'Thông tin cần lưu ý',icon:TriangleAlert});
      const positive=/^L\d{2}$/.test(r.code)||['CURRENT_REQUIREMENTS_MET','ON_TRACK_FOR_CURRENT_STAGE'].includes(r.code);
      const tone=positive?'bg-emerald-50 text-emerald-700':level==='INSUFFICIENT_DATA'?'bg-slate-100 text-slate-600':level==='HIGH'?'bg-rose-50 text-rose-700':'bg-amber-50 text-amber-700';
      return <article key={r.code} className={`flex min-w-0 items-start gap-2.5 rounded-xl border p-3 ${positive?'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/60':'border-slate-200 bg-white'}`}><span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}><Icon size={16} aria-hidden="true"/></span><div className="min-w-0"><h4 className="text-sm font-bold text-slate-800">{title}</h4><p className="mt-1 text-xs leading-relaxed text-slate-600">{r.message}</p></div></article>;
    })}{data.risk.reasons.length===0&&<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 sm:col-span-2">Chưa có thông tin phân tích chi tiết trong đánh giá hiện tại.</p>}</div>:<><div className={rows?'mt-4 space-y-2':embedded?'mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3':'mt-5 grid gap-3 md:grid-cols-2'}>{data.risk.reasons.map(r=>{
      const {title,icon:Icon}=labels[r.code]??(/^L\d{2}$/.test(r.code)?{title:'Tiến độ và điều kiện thuận lợi',icon:CheckCircle2}:/^H\d{2}$/.test(r.code)?{title:'Nguy cơ không kịp kỳ OJT',icon:TriangleAlert}:/^M\d{2}$/.test(r.code)?{title:'Cần theo dõi kế hoạch học tập',icon:Route}:{title:'Thông tin cần lưu ý',icon:TriangleAlert});
      const positive=/^L\d{2}$/.test(r.code)||['CURRENT_REQUIREMENTS_MET','ON_TRACK_FOR_CURRENT_STAGE'].includes(r.code);
      const tone=positive?'bg-emerald-50 text-emerald-700':data.risk.level==='INSUFFICIENT_DATA'?'bg-slate-100 text-slate-600':rows&&data.risk.level==='HIGH'?'bg-rose-50 text-rose-700':rows&&data.risk.level==='LOW'?'bg-blue-50 text-blue-700':'bg-amber-50 text-amber-700';
      return <article key={r.code} className={`flex items-start gap-3 rounded-xl border ${positive?'border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50/70':'border-slate-100 bg-slate-50/70'} ${embedded?'p-3':'rounded-2xl p-4'}`}><span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={18} aria-hidden="true"/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold text-slate-800">{title}</h4><Badge className={`${tone} border-transparent text-[10px]`}>{positive?'Duy trì':data.risk.level==='INSUFFICIENT_DATA'?'Cần đối soát':'Cần lưu ý'}</Badge></div><p className="mt-2 text-sm leading-relaxed text-slate-600">{r.message}</p></div></article>;
    })}</div>{data.risk.reasons.length===0&&<p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Chưa có thông tin phân tích chi tiết trong đánh giá hiện tại.</p>}</>}
  </section>;
}
