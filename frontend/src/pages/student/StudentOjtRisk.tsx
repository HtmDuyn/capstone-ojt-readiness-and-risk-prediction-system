import { StudentPage } from '@/components/student/PortalUI';
import { StudentBanner } from '@/components/student/StudentBanner';
import { OjtRiskPanel } from '@/components/student/dashboard/OjtRiskPanel';
import { useStudentPortal } from '@/contexts/StudentPortalContext';
import { useStudentRisk } from '@/hooks/student/useStudentRisk';
import { AlertTriangle, Check } from 'lucide-react';

export default function StudentOjtRisk(){
  const {profile,revision}=useStudentPortal();
  const assessment=useStudentRisk();
  const level=assessment.data?.risk.level;
  const riskLabel=level==='LOW'?'Rủi ro thấp':level==='MEDIUM'?'Rủi ro trung bình':level==='HIGH'?'Rủi ro cao':level==='INSUFFICIENT_DATA'?'Chưa đủ dữ liệu':null;
  const RiskIcon = level === 'LOW' ? Check : AlertTriangle;
  const riskBadge = riskLabel && <><RiskIcon size={16} aria-hidden="true" />{riskLabel}</>;
  const riskTone = level === 'LOW' ? 'bg-emerald-50 text-emerald-800' : level === 'MEDIUM' ? 'bg-amber-50 text-amber-900' : level === 'HIGH' ? 'bg-rose-50 text-rose-800' : 'bg-slate-100 text-slate-700';
  const header=<StudentBanner title="Rủi ro và lộ trình OJT" description="Đánh giá mức độ sẵn sàng OJT dựa trên học kỳ đang học và tiến độ tích lũy hiện tại." badge={riskBadge} badgeClassName={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold ${riskTone}`} />;
  return <StudentPage header={header} title="Rủi ro và lộ trình OJT" description="Đánh giá mức độ sẵn sàng OJT dựa trên học kỳ đang học và tiến độ tích lũy hiện tại." needsSemester={false} showSemesterInBanner={false} compactTopSpacing>
    <OjtRiskPanel key={`${profile?.id??'pending'}:${revision}`} assessment={assessment} compactLayout />
  </StudentPage>;
}
