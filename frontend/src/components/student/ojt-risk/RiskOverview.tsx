import { AlertTriangle,Check,Clock3,ShieldAlert,ShieldCheck } from 'lucide-react';
import type { RiskAssessment } from '@/services/studentService';
import { Badge,cardClass,dateText,riskTheme } from './risk-ui';
import { StudentCurrentAcademicPeriod } from '@/components/student/PortalUI';
import { OjtCompletionCelebration } from './OjtCompletionCelebration';

export function RiskOverview({data}:{data:RiskAssessment;refreshing:boolean;onRefresh:()=>void;showRefreshAction?:boolean}){
  if(data.risk.completed)return <section aria-label="Chúc mừng hoàn thành OJT"><OjtCompletionCelebration/></section>;
  const theme=riskTheme[data.risk.level]??riskTheme.INSUFFICIENT_DATA;
  const Icon=data.risk.level==='LOW'?ShieldCheck:ShieldAlert;
  const meetsCurrentRequirements=data.risk.reasons.some(reason=>['L01','L06'].includes(reason.code));
  return <section aria-labelledby="risk-overview-heading" className={`${cardClass} overflow-hidden border-l-4 ${theme.border}`}>
    <div className="p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-5">
      <div className="flex min-w-0 items-start gap-3 sm:gap-4"><div className={`grid size-12 shrink-0 place-items-center rounded-2xl ${theme.icon}`}><Icon size={25} strokeWidth={1.8} aria-hidden="true"/></div><div><p className="mb-1 text-xs font-medium text-slate-500">Tổng quan học tập</p><h2 id="risk-overview-heading" className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">Đánh giá mức độ rủi ro OJT</h2><p className="mt-1 text-sm text-slate-500">{data.student.fullName}{data.student.studentCode&&<span className="ml-2 text-slate-400">· {data.student.studentCode}</span>}</p></div></div>
      <StudentCurrentAcademicPeriod currentSemester={data.student.currentSemester} />
    </div>
    <div className="mt-5"><Badge className={theme.badge}><span className="size-1.5 rounded-full bg-current"/>{theme.label}</Badge><p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">{theme.description}</p>{dateText(data.risk.computedAt)&&<p className="mt-3 flex items-center gap-2 text-xs text-slate-500"><Clock3 size={13} aria-hidden="true"/>Cập nhật: {dateText(data.risk.computedAt)}</p>}</div>
    </div>
    <div className="grid gap-3 border-t border-slate-100 px-5 py-4 text-sm sm:grid-cols-3 sm:px-6">
      <p>Kỳ thực tế: <strong>{data.risk.evidence.actualSemester??'Chưa cập nhật'}</strong><span className="block text-xs text-slate-500">Kỳ môn theo khung cao nhất có ít nhất 2 môn khác nhau trong bảng điểm</span></p>
      <p>Kỳ chương trình: <strong>{data.student.currentSemester??'Chưa cập nhật'}</strong><span className="block text-xs text-slate-500">Kỳ dự kiến nếu học đủ và không chậm kỳ · Kỳ đi OJT: 6</span><span className="block">{data.risk.evidence.progressStatus==='DELAYED'?`Chậm ${data.risk.evidence.delayedSemesters} kỳ`:data.risk.evidence.progressStatus==='AHEAD'?'Vượt tiến độ':data.risk.evidence.progressStatus==='ON_TRACK'?'Đúng tiến độ':'Cần đối soát'}</span></p>
      <p>Kỳ tiếp theo trước hạn: <strong>{data.risk.evidence.remainingByDeadline??'Chưa xác định'}</strong><span className="block text-xs text-slate-500">Hạn xét: {dateText(data.risk.evidence.assessmentDeadline)??'Chưa cấu hình'}</span></p>
      {data.risk.evidence.horizon?.available&&<p className="text-slate-600 sm:col-span-3">Dự kiến theo lộ trình: <strong>{data.risk.evidence.horizon.scheduled.earnedCredits} tín chỉ</strong>, {data.risk.evidence.horizon.scheduled.failedCourseCount} môn nợ. Kịch bản đạt môn đang học: {data.risk.evidence.horizon.enrolled.earnedCredits} tín chỉ. Các số dự kiến chưa được cộng vào kết quả thực tế.</p>}
    </div>
    <div className={`border-t border-slate-200 px-4 py-3 sm:px-6 sm:py-4 ${meetsCurrentRequirements?'bg-emerald-50/70':'bg-slate-50/60'}`}>
      <div className="min-w-0 space-y-2">{data.risk.reasons.slice(0,2).map(r=><p key={r.code} className={`flex items-start gap-2 text-sm leading-relaxed ${['L01','L06'].includes(r.code)?'font-medium text-emerald-800':'text-slate-600'}`}>{data.risk.level==='LOW'?<Check size={16} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true"/>:<AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true"/>}{['L01','L06'].includes(r.code)?'Hiện đáp ứng đủ tiêu chí để tham gia OJT.':r.message}</p>)}</div>
    </div>
  </section>;
}
