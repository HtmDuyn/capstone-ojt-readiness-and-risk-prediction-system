import { ArrowLeft, UserRound, GraduationCap, BookOpen, X } from 'lucide-react';
import { useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { PageBanner } from '@/components/common/PageBanner';
import { useImportedStudentDetail } from '@/hooks/education/useEducationImportedStudents';
import type { ImportedRelation } from '@/types/education/import.types';
import { savedOjtLabel } from '@/utils/education/savedOjtEligibility';
import { educationPanelBodyClass, educationPanelClass, educationSecondaryButtonClass, educationTableHeadClass, educationTableRowClass } from '@/components/education/EducationWorkspaceUi';
import { EducationDialogPortal } from '@/components/education/EducationDialogPortal';
import { EducationStatCard } from '@/components/education/EducationStatCard';
import { educationDialogBackdropClass, educationDialogBodyClass, educationDialogCloseClass, educationDialogFooterClass, educationDialogHeaderClass, educationDialogPanelClass, educationDialogTitleClass } from '@/components/education/EducationFormUi';
import { educationTableCellClass, educationTableClass, educationTableCodeClass, educationTableHeaderCellClass, educationTableScrollClass } from '@/components/education/EducationTableUi';
import { EducationNotice, EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';

const text = (value: unknown) => value === null || value === undefined || value === '' ? '—' : String(value);
const relation = (row: ImportedRelation | null, fallback?: number | null) => row ? [row.code, row.name].filter(Boolean).filter((value, index, all) => all.indexOf(value) === index).join(' — ') || text(row.id) : text(fallback);
const courseStatus: Record<string, string> = { PASSED: 'Đạt', FAILED: 'Không đạt', IN_PROGRESS: 'Đang học', WITHDRAWN: 'Rút môn', RECOGNIZED: 'Được công nhận' };

function StudentDetailContent({ id, onBack, dialog = false }: { id: number; onBack: () => void; dialog?: boolean }) {
  const detail = useImportedStudentDetail(id, 0);
  const row = detail.profile;
  return <div className="space-y-6">
    {detail.profileLoading && <LoadingState framed title="Đang tải hồ sơ sinh viên…" />}
    {detail.error && <ErrorNotice title="Không tìm thấy hoặc không tải được hồ sơ sinh viên" message={detail.error} action={<button type="button" onClick={onBack} className={`${educationSecondaryButtonClass} w-full max-w-full sm:w-auto`}><ArrowLeft size={17} aria-hidden="true" className="shrink-0" />Quay lại danh sách sinh viên</button>} />}
    {row && <>
      <section className={`${educationPanelClass} ${educationPanelBodyClass}`}>
        {!dialog && <button onClick={onBack} className={`${educationSecondaryButtonClass} mb-5 w-full max-w-full sm:w-auto`}><ArrowLeft size={17} className="shrink-0" />Quay lại danh sách sinh viên</button>}
        <div className="flex min-w-0 items-start gap-3 border-b border-slate-100 pb-5"><div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-orange-100 bg-orange-50 text-orange-600"><UserRound size={24} /></div><div className="min-w-0 flex-1"><p className="break-all text-sm font-semibold text-orange-700">{row.studentCode}</p><h2 className="break-words text-xl font-bold leading-7 tracking-tight text-slate-900">{row.fullName}</h2><p className="mt-1 break-words text-sm text-slate-500">Hồ sơ sinh viên trên hệ thống</p></div></div>
        <div className="mt-6 flex min-w-0 items-start gap-2"><GraduationCap size={20} className="shrink-0 text-orange-600" /><h3 className="min-w-0 break-words font-bold text-slate-900">Thông tin sinh viên và học vụ</h3></div>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-3">{[
          ['Mã sinh viên', row.studentCode], ['Họ và tên', row.fullName], ['Email', row.email], ['Số điện thoại', row.phone],
          ['Mã chương trình đào tạo', row.program?.code], ['Chuyên ngành', row.program?.majorName],
          ['Khóa', relation(row.cohort, row.cohortId)], ['Nhóm', row.groupCode],
          ['Kết quả OJT đã lưu', row.calculatedEligibility ? savedOjtLabel(row.calculatedEligibility) : !row.latestOjtCheck ? 'Chưa xét' : row.latestOjtCheck.isStale ? 'Cần xét lại' : ({ ELIGIBLE: 'Đủ điều kiện', NOT_ELIGIBLE: 'Chưa đủ điều kiện', REVIEW_REQUIRED: 'Chưa đủ dữ liệu' }[row.latestOjtCheck.status])], ['Năm nhập học', row.enrollmentYear],
        ].map(([label, value]) => <div key={label} className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3.5"><dt className="text-xs leading-5 text-slate-500">{label}</dt><dd className="mt-1.5 break-words font-semibold leading-6 text-slate-900">{text(value)}</dd></div>)}</dl>
        {row.academicProgress && <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <EducationStatCard label="GPA" value={text(row.academicProgress.gpa)} unit={row.academicProgress.gpaScale ? `/ ${row.academicProgress.gpaScale}` : undefined} icon={<GraduationCap size={21} />} tone="orange" />
          <EducationStatCard label="Tín chỉ tích lũy" value={text(row.academicProgress.credits.earned)} unit={`/ ${text(row.academicProgress.credits.total)}`} icon={<BookOpen size={21} />} tone="blue" />
          {Boolean(row.academicProgress.issues?.length) && <EducationNotice tone="warning" role="status" className="sm:col-span-2">Vấn đề dữ liệu học vụ: {row.academicProgress.issues!.join(', ')}.</EducationNotice>}
        </div>}
      </section>
      <section className={`${educationPanelClass} ${educationPanelBodyClass} space-y-5`}>
        <div className="flex min-w-0 items-start gap-2"><BookOpen size={20} className="shrink-0 text-orange-600" /><div className="min-w-0 flex-1"><h3 className="break-words font-bold text-slate-900">Toàn bộ bảng điểm đã lưu {detail.results ? `(${detail.results.items.length} kết quả)` : ''}</h3><p className="mt-1 break-words text-xs text-slate-500">Bao gồm đầy đủ các lần học và học lại.</p></div></div>
        {detail.resultsLoading && <LoadingState compact title="Đang tải bảng điểm…" />}
        {detail.resultsError && <ErrorNotice message={detail.resultsError} />}
        {detail.results && <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200"><div role="region" aria-label="Bảng điểm đã lưu" tabIndex={0} className={educationTableScrollClass}>
          <table className={`${educationTableClass} min-w-[650px]`}>
            <thead className={educationTableHeadClass}><tr>{['Mã môn', 'Tên môn', 'Kỳ học', 'Lần học', 'Trạng thái', 'Điểm số'].map(label => <th key={label} scope="col" className={`${educationTableHeaderCellClass} whitespace-nowrap ${label === 'Điểm số' ? 'text-right' : label === 'Lần học' ? 'text-center' : ''}`}>{label}</th>)}</tr></thead>
            <tbody>{detail.results.items.map(result => <tr key={result.id} className={educationTableRowClass}>
              <td className={educationTableCellClass}><span className={`${educationTableCodeClass} max-w-48 break-all`}>{result.courseCode}</span></td>
              <td className={`${educationTableCellClass} max-w-72 font-medium text-slate-800 [overflow-wrap:anywhere]`}>{result.courseName}</td>
              <td className={`${educationTableCellClass} max-w-64 break-all`}>{(result.periodCode ?? result.academicPeriod?.code ?? result.academicPeriod?.name)?.toUpperCase() ?? text(result.academicPeriodId)}</td>
              <td className={`${educationTableCellClass} text-center tabular-nums`}>{result.attemptNumber}</td>
              <td className={`${educationTableCellClass} whitespace-nowrap`}>{courseStatus[result.status] ?? result.status}</td>
              <td className={`${educationTableCellClass} text-right font-semibold tabular-nums text-slate-800`}>{text(result.score)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {!detail.results.items.length && <EmptyState compact title="Chưa có kết quả học tập đã lưu" icon={<BookOpen size={22} />} />}
        </div>}
      </section>
    </>}
  </div>;
}

export function EducationStudentDetailDialog({ id, onClose }: { id: number; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  return <EducationDialogPortal><div className={educationDialogBackdropClass} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-labelledby="student-detail-dialog-title" className={`${educationDialogPanelClass} max-w-6xl`}>
      <header className={educationDialogHeaderClass}><div className="flex min-w-0 flex-1 items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-orange-100 bg-white text-orange-600"><UserRound size={21} aria-hidden="true" /></span><h2 id="student-detail-dialog-title" className={`${educationDialogTitleClass} min-w-0 break-words pt-1.5`}>Hồ sơ và bảng điểm sinh viên</h2></div><button type="button" aria-label="Đóng hồ sơ" onClick={onClose} className={educationDialogCloseClass}><X size={20} /></button></header>
      <div className={educationDialogBodyClass}><StudentDetailContent id={id} onBack={onClose} dialog /></div>
      <footer className={educationDialogFooterClass}><button type="button" onClick={onClose} className={educationSecondaryButtonClass}>Đóng</button></footer>
    </div>
  </div></EducationDialogPortal>;
}

export default function EducationStudentDetail() {
  const { studentId } = useParams();
  useEffect(() => { window.scrollTo(0, 0); }, [studentId]);
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as { returnTo?: string; scrollY?: number } | null;
  const backTo = state?.returnTo?.startsWith('/education/student-import') ? state.returnTo : `/education/student-import${location.search}`;
  const onBack = () => navigate(backTo, { state: typeof state?.scrollY === 'number' ? { restoreScrollY: state.scrollY } : null });
  const id = Number(studentId);
  return <div className="space-y-5 pb-8"><PageBanner variant="education" title="Hồ sơ và bảng điểm sinh viên" description="Thông tin học vụ và toàn bộ kết quả học tập đã lưu trên hệ thống." badge="Phòng Đào tạo" />{Number.isSafeInteger(id) && id > 0 ? <StudentDetailContent id={id} onBack={onBack} /> : <ErrorNotice message="Mã định danh sinh viên không hợp lệ." action={<button type="button" onClick={onBack} className={`${educationSecondaryButtonClass} w-full max-w-full sm:w-auto`}><ArrowLeft size={17} aria-hidden="true" className="shrink-0" />Quay lại danh sách sinh viên</button>} />}</div>;
}
