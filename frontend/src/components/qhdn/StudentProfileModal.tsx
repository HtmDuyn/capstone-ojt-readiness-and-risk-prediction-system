import { useEffect, useId, useState } from 'react';
import { ChevronDown, Download, Eye, FileText, GraduationCap, History, LoaderCircle, UserRound } from 'lucide-react';
import { getCvFile, getQhdnStudentDossier } from '@/services/qhdnService';
import type { QhdnCoordinationHistoryEntry, QhdnStudentCv, QhdnStudentDossier } from '@/types/qhdn/qhdnTypes';
import { placementSourceLabel, placementStatus, placementStatusColors, placementStatusLabels } from '@/utils/qhdn/qhdnPlacement';
import { downloadFile } from '@/utils/shared/downloadFile';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { Notice, errorMessage } from './QhdnUi';
import { WorkflowModal, workflowSecondary } from './StudentWorkflowUi';

const display = (value: string | number | null | undefined) => value === null || value === undefined || value === '' ? 'Chưa cập nhật' : String(value);
const dateTime = (value: string | null | undefined) => value ? new Date(value).toLocaleString('vi-VN') : 'Chưa ghi nhận';
const studentStatuses: Record<string, string> = { ACTIVE: 'Đang học', INACTIVE: 'Không hoạt động', SUSPENDED: 'Tạm ngừng học', GRADUATED: 'Đã tốt nghiệp', DROPPED_OUT: 'Đã thôi học' };
const certificateUrl = (value: string) => {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
  catch { return null; }
};

function ProfileFields({ fields }: { fields: [string, string | number | null | undefined][] }) {
  return <dl className="grid gap-x-8 text-sm sm:grid-cols-2">{fields.map(([label, value]) =>
    <div key={label} className="grid min-w-0 grid-cols-[minmax(6.5rem,0.42fr)_minmax(0,1fr)] items-start gap-2 border-b border-slate-100 py-2">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="break-words text-sm font-semibold text-slate-800">{display(value)}</dd>
    </div>,
  )}</dl>;
}

function CvDocument({ studentId, cv, label }: { studentId: number; cv: QhdnStudentCv; label: string }) {
  const [preview, setPreview] = useState(false), [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false), [downloading, setDownloading] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    setUrl('');
    if (!preview) return;
    const controller = new AbortController();
    let objectUrl = '';
    setLoading(true); setError('');
    getCvFile(studentId, cv.id, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob); setUrl(objectUrl);
    }).catch(async error => {
      if (controller.signal.aborted) return;
      const data = error.response?.data;
      const message = data instanceof Blob ? await data.text().then(text => { try { return JSON.parse(text).message; } catch { return null; } }) : null;
      if (!controller.signal.aborted) setError(friendlyErrorMessage(message || errorMessage(error), 'Không thể tải CV của sinh viên. Vui lòng thử lại.'));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [studentId, cv.id, preview]);
  const download = async () => {
    setDownloading(true); setError('');
    try { await downloadFile(() => getCvFile(studentId, cv.id), cv.fileName || 'cv.pdf'); }
    catch (error) { setError(errorMessage(error)); }
    finally { setDownloading(false); }
  };
  return <article className="space-y-3 rounded-xl border border-slate-200 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3"><FileText size={20} className="mt-1 shrink-0 text-orange-600" /><div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 break-all text-sm font-semibold text-slate-800">{cv.fileName}</p>
        <p className="mt-1 text-xs text-slate-500">{(cv.size / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 0 })} KB · Cập nhật {dateTime(cv.uploadedAt)}</p>
      </div></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={workflowSecondary + ' !rounded-lg !px-3 !py-2 !text-xs'} aria-expanded={preview} onClick={() => setPreview(value => !value)}><Eye size={14} />{preview ? 'Ẩn CV' : 'Xem CV'}</button>
        <button type="button" className={workflowSecondary + ' !rounded-lg !px-3 !py-2 !text-xs'} disabled={downloading} onClick={download}>{downloading ? <LoaderCircle size={14} className="motion-safe:animate-spin" /> : <Download size={14} />}Tải CV</button>
      </div>
    </div>
    {error && <Notice>{error}</Notice>}
    {preview && loading && <p role="status" className="flex items-center gap-2 py-4 text-sm text-slate-500"><LoaderCircle size={16} className="motion-safe:animate-spin" />Đang tải CV…</p>}
    {preview && url && <><iframe title={label + ' của sinh viên'} src={url} className="h-[60vh] min-h-80 w-full rounded-lg border border-slate-200" /><p className="text-xs text-slate-500">Nếu trình duyệt không hiển thị PDF, chọn “Tải CV” để mở file.</p></>}
  </article>;
}

export function StudentProfileModal({ studentId, ojtSemesterId, fullName, history = [], onClose }: {
  studentId: number;
  ojtSemesterId: number;
  fullName: string;
  history?: QhdnCoordinationHistoryEntry[];
  onClose: () => void;
}) {
  const [profile, setProfile] = useState<QhdnStudentDossier | null>(null), [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyId = useId();
  useEffect(() => {
    const controller = new AbortController();
    setProfile(null); setLoading(true); setError('');
    getQhdnStudentDossier(studentId, ojtSemesterId, controller.signal)
      .then(profile => { if (!controller.signal.aborted) setProfile(profile); })
      .catch(error => { if (!controller.signal.aborted) setError(errorMessage(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [studentId, ojtSemesterId]);
  return <WorkflowModal appearance="enterprise" wide scrollable title="Chi tiết hồ sơ sinh viên" subtitle={fullName} onClose={onClose}>
    {loading && <p role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><LoaderCircle size={18} className="motion-safe:animate-spin" />Đang tải hồ sơ sinh viên…</p>}
    {error && <Notice>{error}</Notice>}
    {profile && <div className="min-h-0 max-h-[min(56dvh,32rem)] space-y-4 overflow-y-auto overscroll-contain pr-2">
      <section className="space-y-2"><h3 className="flex items-center gap-2 border-b border-slate-100 pb-2 font-semibold text-slate-800"><UserRound size={17} className="text-orange-600" />Thông tin sinh viên</h3>
        <ProfileFields fields={[
          ['Họ và tên', profile.fullName], ['Mã sinh viên', profile.studentCode], ['Email', profile.email], ['Số điện thoại', profile.phone],
          ['Trạng thái học vụ', studentStatuses[profile.status] || profile.status],
        ]} />
      </section>
      {history.length > 0 && (
        <section className="space-y-2">
          <h3 className="border-b border-slate-100 font-semibold text-slate-800">
            <button type="button" aria-expanded={historyOpen} aria-controls={historyId}
              onClick={() => setHistoryOpen(open => !open)}
              className="flex w-full items-center gap-2 rounded-md py-2 text-left hover:text-orange-700 focus-visible:outline-orange-500">
              <History size={17} className="shrink-0 text-orange-600" aria-hidden="true" />
              <span className="flex-1">Lịch sử ứng tuyển và điều phối</span>
              <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-slate-500 motion-safe:transition-transform ${historyOpen ? 'rotate-180' : ''}`} />
            </button>
          </h3>
          <ol id={historyId} hidden={!historyOpen} className="divide-y divide-slate-100">
            {history.map(entry => {
              const status = placementStatus({ decision: entry.decision });
              const decisionLabel = entry.decision === 'SUPERSEDED'
                ? 'Đã thay thế bằng hồ sơ khác'
                : status === 'NOT_APPLIED' ? 'Chưa xác định trạng thái' : placementStatusLabels[status];
              return (
                <li key={entry.id} className="space-y-1 break-words py-3 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="font-semibold text-slate-800">{placementSourceLabel(entry.source, entry.coordinatedByStaff)}</p>
                    <span className={'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ' + placementStatusColors[status]}>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
                      {decisionLabel}
                    </span>
                  </div>
                  <p className="text-slate-700">{entry.company} · {entry.position}</p>
                  <p className="text-xs text-slate-500">Ghi nhận {dateTime(entry.at)}{entry.decisionAt && ` · Phản hồi ${dateTime(entry.decisionAt)}`}</p>
                  {entry.reason && <p className="text-slate-600">Lý do điều phối · {entry.reason}</p>}
                  {entry.rejectReason && <p className="text-slate-600">Lý do từ chối · {entry.rejectReason}</p>}
                </li>
              );
            })}
          </ol>
        </section>
      )}
      <section className="space-y-2"><h3 className="flex items-center gap-2 border-b border-slate-100 pb-2 font-semibold text-slate-800"><GraduationCap size={17} className="text-orange-600" />Ngành học và chương trình đào tạo</h3>
        <ProfileFields fields={[
          ['Ngành / chuyên ngành', profile.majorName], ['Mã ngành', profile.majorCode], ['Chương trình đào tạo', profile.programName], ['Mã chương trình', profile.programCode],
          ['Khóa', profile.cohortName], ['Nhóm', profile.groupCode], ['Năm nhập học', profile.enrollmentYear],
          ['Kỳ thực tế', profile.actualSemester == null ? 'Chưa xác định' : `Kỳ ${profile.actualSemester}`],
          ['Học kỳ hiện tại', profile.currentPeriodName], ['Kỳ OJT đang xem', profile.semesterName],
        ]} />
      </section>
      <section className="space-y-2"><h3 className="flex items-center gap-2 border-b border-slate-100 pb-2 font-semibold text-slate-800"><FileText size={17} className="text-orange-600" />Hồ sơ ứng tuyển</h3>
        {profile.registeredAt || profile.companyName ? <>
          <ProfileFields fields={[
            ['Doanh nghiệp', profile.companyName], ['Vị trí', profile.positionTitle], ['Email liên hệ trong hồ sơ', profile.applicationEmail],
            ['Số điện thoại trong hồ sơ', profile.applicationPhone], ['Thời gian nộp hồ sơ', dateTime(profile.registeredAt)],
          ]} />
          {profile.coverLetter && <div className="border-l-2 border-orange-200 pl-3 text-sm"><p className="font-medium text-slate-800">Thư ứng tuyển</p><p className="mt-1 whitespace-pre-wrap break-words leading-relaxed text-slate-600">{profile.coverLetter}</p></div>}
          {!!profile.certificates?.length && <div className="space-y-2 text-sm"><p className="font-medium text-slate-700">Chứng chỉ đính kèm</p>{profile.certificates.map((certificate, index) => {
            const href = certificateUrl(certificate.url);
            return <div key={index} className="break-words">{href ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">{certificate.name}</a> : <span className="text-slate-500">{certificate.name} · Liên kết không hợp lệ</span>}</div>;
          })}</div>}
        </> : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Sinh viên chưa gửi hồ sơ ứng tuyển trong học kỳ này.</p>}
      </section>
      <section className="space-y-2"><h3 className="border-b border-slate-100 pb-2 font-semibold text-slate-800">CV của sinh viên</h3>
        {profile.submittedCv && <CvDocument key={'submitted-' + profile.submittedCv.id} studentId={studentId} cv={profile.submittedCv} label={profile.cv?.id === profile.submittedCv.id ? 'CV hiện tại · Đã gửi khi ứng tuyển' : 'CV đã gửi khi ứng tuyển'} />}
        {profile.cv && profile.cv.id !== profile.submittedCv?.id && <CvDocument key={profile.cv.id} studentId={studentId} cv={profile.cv} label="CV hiện tại" />}
        {!profile.cv && !profile.submittedCv && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Sinh viên chưa tải CV lên hệ thống.</p>}
      </section>
    </div>}
  </WorkflowModal>;
}
