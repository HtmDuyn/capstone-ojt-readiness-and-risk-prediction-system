import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { QhdnPageHeader } from '@/components/qhdn/QhdnPageHeader';
import { RecruitmentRounds } from '@/components/qhdn/RecruitmentRounds';
import { RecruitmentSemesterNotice } from '@/components/qhdn/RecruitmentConfirmation';
import { AcademicPeriodFilter, WorkflowModal, workflowInput, workflowPrimary, workflowSecondary } from '@/components/qhdn/StudentWorkflowUi';
import { Field, Notice, Pager, errorMessage } from '@/components/qhdn/QhdnUi';
import { useQhdnAcademicPeriods } from '@/hooks/qhdn/useQhdnAcademicPeriods';
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';
import { closeRegistrationWindow, listRegistrationWindows, openRegistrationWindow, updateRegistrationWindow } from '@/services/qhdnService';
import { loadAllPages } from '@/utils/shared/loadAllPages';
import { notifyQhdn } from '@/utils/qhdn/qhdnToast';
import type { RegistrationWindowItem } from '@/types/qhdn/qhdnTypes';

const localDate = (value: string) => new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const localDateTimeInput = (value: string) => {
  const date = new Date(value);
  date.setDate(date.getDate() + 7);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};
const windowLabels: Record<string, string> = { OPEN: 'Đang mở', DRAFT: 'Bản nháp', CLOSED: 'Đã đóng' };
const cell = 'px-4 py-4 align-middle';
const openPeriodMessage = 'Chỉ mở đợt đăng ký OJT trong học kỳ đang diễn ra.';

export default function QhdnRegistrationWindows() {
  const [url] = useSearchParams();
  const semester = useQhdnAcademicPeriods(url.get('semester') || '', false, true);
  const [windows, setWindows] = useState<RegistrationWindowItem[]>([]);
  const [loading, setLoading] = useState(false), [error, setError] = useState('');
  const [revision, setRevision] = useState(0), [page, setPage] = useState(1);
  useQhdnCacheRefresh(['/ojt-registration-windows:', '/recruitment/windows:'], () => setRevision(value => value + 1), 300);
  const [busy, setBusy] = useState(false), [taskError, setTaskError] = useState('');
  const [task, setTask] = useState<{ kind: 'extend' | 'toggle'; window: RegistrationWindowItem } | null>(null);
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    setWindows([]); setError('');
    if (!semester.semesterId) { setLoading(false); return; }
    setLoading(true);
    Promise.resolve().then(() => loadAllPages(page => listRegistrationWindows(
      { ojtSemesterId: Number(semester.semesterId), page, limit: 100 }, controller.signal,
    ).then(response => response.data), controller.signal))
      .then(items => { if (!controller.signal.aborted) setWindows(items.filter(window => !window.recruitmentRoundId)); })
      .catch(error => { if (!controller.signal.aborted) setError(errorMessage(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [semester.semesterId, revision]);

  useEffect(() => { setTask(null); setTaskError(''); setPage(1); }, [semester.periodId]);

  const cannotOpen = (window: RegistrationWindowItem) => window.status !== 'OPEN' && !semester.canOpenRecruitment;
  const openTask = (kind: 'extend' | 'toggle', window: RegistrationWindowItem) => {
    if (kind === 'toggle' && cannotOpen(window)) return;
    setTask({ kind, window }); setTaskError('');
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!task || busy || !semester.semesterId || (task.kind === 'toggle' && cannotOpen(task.window))) return;
    const form = new FormData(event.currentTarget), reason = String(form.get('reason') || '').trim();
    if (!reason) return;
    setBusy(true); setTaskError('');
    try {
      if (task.kind === 'extend') {
        const end = new Date(String(form.get('endsAt') || ''));
        if (!Number.isFinite(end.getTime()) || end <= new Date(task.window.endsAt)) throw new Error('Hạn mới phải sau hạn hiện tại.');
        await updateRegistrationWindow(task.window.id, { endsAt: end.toISOString(), reason });
        notifyQhdn('Đã gia hạn đợt đăng ký.');
      } else {
        if (task.window.status === 'OPEN') await closeRegistrationWindow(task.window.id, reason);
        else await openRegistrationWindow(task.window.id, reason);
        notifyQhdn(task.window.status === 'OPEN' ? 'Đã đóng đợt đăng ký.' : 'Đã mở đợt đăng ký.');
      }
      setTask(null); refresh();
    } catch (error) { setTaskError(errorMessage(error)); refresh(); }
    finally { setBusy(false); }
  };
  const safePage = Math.min(page, Math.max(1, Math.ceil(windows.length / 10)));

  return <div className="qhdn-page qhdn-page--warm">
    <QhdnPageHeader title="Quản lý các đợt OJT" description="Mở đăng ký trong học kỳ đang diễn ra. Sinh viên được tiếp nhận sẽ thực tập chính thức trong học kỳ kế tiếp." />
    <section className="qhdn-page-panel qhdn-page-toolbar">
      <div className="grid max-w-2xl gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <AcademicPeriodFilter selection={semester} disabled={busy} layout="grid" controlClassName="qhdn-page-field" />
      </div>
    </section>
    {semester.error && <Notice>{semester.error}</Notice>}
    <RecruitmentRounds key={semester.periodId} selection={semester} refreshKey={revision} onChanged={refresh} />
    <details className="qhdn-page-panel qhdn-page-disclosure">
      <summary className="cursor-pointer px-4 py-3.5 font-semibold sm:px-5">Các đợt đăng ký cũ <span className="ml-2 rounded-md bg-[var(--ojt-paper)] px-2 py-1 text-xs tabular-nums text-[var(--ojt-muted)]">{windows.length}</span></summary>
      <div className="space-y-4 p-4 sm:p-5">
        <p className="text-sm text-[var(--ojt-muted)]">Gia hạn, mở hoặc đóng các đợt đăng ký đã tạo trước đây. Đợt OJT mới được tạo ở phần trên.</p>
        {error && <Notice>{error}</Notice>}
        {loading || semester.loading ? <p role="status" className="py-6 text-center text-sm text-[var(--ojt-muted)]">Đang tải các đợt đăng ký…</p> : error ? null : !windows.length ?
          <p className="rounded-xl bg-[var(--ojt-paper)] p-6 text-center text-sm text-[var(--ojt-muted)]">Chưa có đợt đăng ký cũ trong học kỳ này.</p> : <>
            <div role="region" tabIndex={0} aria-label="Bảng các đợt đăng ký cũ" className="qhdn-page-table-region"><table className="w-full min-w-[740px] text-left text-sm">
              <thead className="bg-[var(--ojt-paper)] text-xs text-[var(--ojt-muted)]"><tr>{['STT', 'Đợt đăng ký', 'Bắt đầu', 'Kết thúc', 'Trạng thái', 'Thao tác'].map((label, index) => <th scope="col" key={label} className={'px-4 py-3 font-semibold ' + (index === 0 ? 'w-16 text-center' : index === 5 ? 'text-right' : '')}>{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-[var(--ojt-line)]">{windows.slice((safePage - 1) * 10, safePage * 10).map((window, index) => <tr key={window.id}>
                <td className={cell + ' text-center tabular-nums text-[var(--ojt-muted)]'}>{(safePage - 1) * 10 + index + 1}</td>
                <td className={cell + ' font-medium text-[var(--ojt-ink)]'}>
                  {window.name}
                  {window.officialSemesterName && <p className="mt-1 text-xs text-[var(--ojt-muted)]">Kỳ thực tập chính thức {window.officialSemesterName}</p>}
                </td>
                <td className={cell + ' whitespace-nowrap text-[var(--ojt-muted)]'}>{localDate(window.startsAt)}</td>
                <td className={cell + ' whitespace-nowrap text-[var(--ojt-muted)]'}>{localDate(window.endsAt)}</td>
                <td className={cell}><span className={'whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ' + (window.status === 'OPEN' ? 'bg-emerald-50 text-emerald-700' : 'bg-[var(--ojt-paper)] text-[var(--ojt-muted)]')}>{windowLabels[window.status] || window.status}</span></td>
                <td className={cell}><div className="flex justify-end gap-2">
                  <button type="button" className="qhdn-page-button !px-3 !text-xs" disabled={busy} onClick={() => openTask('extend', window)}>Gia hạn</button>
                  <button type="button" className={'qhdn-page-button whitespace-nowrap !px-3 !text-xs' + (window.status === 'OPEN' ? '' : ' qhdn-page-primary')} disabled={busy || cannotOpen(window)} title={cannotOpen(window) ? openPeriodMessage : undefined} onClick={() => openTask('toggle', window)}>{window.status === 'OPEN' ? 'Đóng đợt' : 'Mở đợt'}</button>
                </div></td>
              </tr>)}</tbody>
            </table></div>
            <Pager page={safePage} total={windows.length} limit={10} busy={loading || busy} onChange={setPage} />
          </>}
      </div>
    </details>
    {task && <WorkflowModal appearance="enterprise" title={task.kind === 'extend' ? 'Gia hạn đăng ký' : task.window.status === 'OPEN' ? 'Đóng đợt đăng ký' : 'Mở lại đợt đăng ký'} subtitle={task.window.name} busy={busy} onClose={() => setTask(null)}>
      <form onSubmit={submit} className="space-y-4">
        {taskError && <Notice>{taskError}</Notice>}
        {task.kind==='toggle'&&task.window.status!=='OPEN'&&<RecruitmentSemesterNotice semesterName={semester.selectedPeriod?.name} />}
        {task.kind === 'extend' ? <Field label={'Hạn mới (sau ' + localDate(task.window.endsAt) + ')'}><input name="endsAt" type="datetime-local" defaultValue={localDateTimeInput(task.window.endsAt)} min={localDateTimeInput(task.window.endsAt)} className={workflowInput} required /></Field> :
          <Notice>{task.window.status === 'OPEN' ? 'Sinh viên sẽ ngừng nộp hồ sơ trong đợt này.' : 'Đợt cần còn hạn và có sinh viên đủ điều kiện trong phạm vi.'}</Notice>}
        <Field label="Lý do"><textarea name="reason" defaultValue={task.kind === 'extend' ? 'Điều chỉnh thời hạn để sinh viên có thêm thời gian hoàn thiện và nộp hồ sơ.' : task.window.status === 'OPEN' ? 'Tạm dừng tiếp nhận hồ sơ theo kế hoạch tuyển dụng của học kỳ.' : 'Mở lại đợt đăng ký theo kế hoạch tiếp nhận của học kỳ.'} className={workflowInput} required maxLength={2000} rows={3} /></Field>
        <div className="flex justify-end gap-2 border-t border-[var(--ojt-line)] pt-4">
          <button type="button" className={workflowSecondary} disabled={busy} onClick={() => setTask(null)}>Hủy</button>
          <button className={workflowPrimary} disabled={busy || !semester.semesterId || (task.kind === 'toggle' && cannotOpen(task.window))}><CheckCircle2 size={16} />{busy ? 'Đang xử lý…' : 'Xác nhận'}</button>
        </div>
      </form>
    </WorkflowModal>}
  </div>;
}
