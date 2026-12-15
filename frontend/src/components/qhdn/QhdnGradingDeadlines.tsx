import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarClock, Clock3, Download, Settings2 } from 'lucide-react';
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';
import { extendQhdnGradingWindow, getQhdnGradingOverview, saveQhdnGradingWindow,
  type QhdnGradingWindow, type QhdnInternshipReportRow } from '@/services/qhdnService';
import { displayTaskTime, vietnamTaskMinute } from '@/utils/shared/taskTime';
import { formatScheduleTimeInput, parseScheduleDate } from '@/utils/qhdn/qhdnRecruitmentSchedule';
import { notifyQhdn } from '@/utils/qhdn/qhdnToast';
import { errorMessage, Notice, Table } from './QhdnUi';
import { WorkflowModal, workflowPrimary, workflowSecondary } from './StudentWorkflowUi';
import { QhdnGradingAssignments } from './QhdnGradingAssignments';

type Dialog = { kind: 'semester' } | { kind: 'details' | 'extend'; company: QhdnInternshipReportRow };
type MomentDraft = { date: string; time: string };

const numberFormat = new Intl.NumberFormat('vi-VN');
const statusStyles = {
  neutral: 'bg-[var(--ojt-paper)] text-[var(--ojt-muted)]',
  success: 'bg-[var(--qhdn-page-success-tint)] text-[var(--qhdn-page-success)]',
  warning: 'bg-[var(--enterprise-warm)] text-[var(--ojt-menu-accent-ink)]',
  danger: 'bg-[var(--qhdn-page-danger-tint)] text-[var(--ojt-danger)]',
};
const companyHeaders = ['Doanh nghiệp', 'Tổng SV', 'Đã chấm', 'Chưa chấm', 'Hạn chấm điểm', 'Trạng thái', 'Thao tác'];
const remaining = (row: QhdnInternshipReportRow) => Math.max(0, row.assignedStudents - row.totalResults);
const asLocalMinute = (value?: string | null) => value ? vietnamTaskMinute(new Date(value)) : undefined;
const asTimestamp = (value: string) => `${value}:00+07:00`;

function momentDraft(value: string | undefined, defaultTime: string): MomentDraft {
  const [date = '', time = defaultTime] = value?.split('T') ?? [];
  return { date, time };
}

function parseMoment({ date, time }: MomentDraft) {
  const normalizedTime = formatScheduleTimeInput(time.trim());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(normalizedTime)) return null;
  const value = `${date}T${normalizedTime}`;
  return parseScheduleDate(displayTaskTime(value)) ? value : null;
}

function MomentFields({ label, id, value, onChange, minDate, maxDate }: {
  label: string;
  id: string;
  value: MomentDraft;
  onChange: (value: MomentDraft) => void;
  minDate?: string;
  maxDate?: string;
}) {
  return <fieldset className="min-w-0" aria-describedby="grading-deadline-zone">
    <legend className="text-sm font-semibold text-[var(--ojt-ink)]">{label}</legend>
    <div className="mt-2 grid gap-3 min-[400px]:grid-cols-[minmax(0,1fr)_7rem]">
      <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-[var(--ojt-muted)]">
        Ngày
        <input className="qhdn-page-field" name={`${id}Date`} type="date" lang="vi" required
          min={minDate} max={maxDate} value={value.date} onChange={event => onChange({ ...value, date: event.target.value })} />
      </label>
      <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-[var(--ojt-muted)]">
        Giờ
        <input className="qhdn-page-field tabular-nums" name={`${id}Time`} type="text" inputMode="numeric"
          placeholder="HH:mm" maxLength={5} autoComplete="off" required value={value.time}
          onChange={event => onChange({ ...value, time: event.target.value })} />
      </label>
    </div>
  </fieldset>;
}

function Status({ label, tone }: { label: string; tone: keyof typeof statusStyles }) {
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold ${statusStyles[tone]}`}>
    <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
    {label}
  </span>;
}

function gradingStatus(end: string | undefined, now: string) {
  if (!end) return { label: 'Chưa thiết lập', tone: 'neutral' } as const;
  if (end < now) return { label: 'Đã hết hạn', tone: 'danger' } as const;
  return { label: 'Đang mở', tone: 'success' } as const;
}

function QhdnGradingWindowSummary({ window, now }: { window: QhdnGradingWindow; now: string }) {
  const end = asLocalMinute(window.closesAt);
  return <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--ojt-line)] bg-[var(--ojt-paper)] px-4 py-3">
    <div>
      <dt className="text-xs font-medium text-[var(--ojt-muted)]">Đóng chấm điểm</dt>
      <dd className="mt-1 text-sm font-semibold tabular-nums text-[var(--ojt-ink)]">{displayTaskTime(end)}</dd>
    </div>
    <div>
      <dt className="text-xs font-medium text-[var(--ojt-muted)]">Trạng thái</dt>
      <dd className="mt-1"><Status {...gradingStatus(end, now)} /></dd>
    </div>
  </dl>;
}

function Stat({ label, value }: { label: string; value?: number }) {
  return <div className="min-w-0 rounded-lg border border-[var(--ojt-line)] bg-[var(--ojt-surface)] px-3 py-2.5 sm:px-4">
    <dt className="text-xs font-medium text-[var(--ojt-muted)]">{label}</dt>
    <dd className="mt-1 text-xl font-bold tabular-nums text-[var(--ojt-ink)]">
      {value === undefined ? '—' : numberFormat.format(value)}
    </dd>
  </div>;
}

export function QhdnGradingDeadlines({ semesterId, semesterName, loadingSemester, now,
  semesterEndDate }: {
  semesterId: string;
  semesterName?: string;
  semesterEndDate?: string;
  loadingSemester: boolean;
  now: string;
}) {
  const [deadlines, setDeadlines] = useState<QhdnGradingWindow | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [endDraft, setEndDraft] = useState(() => momentDraft(undefined, '23:59'));
  const [formError, setFormError] = useState('');
  const [rows, setRows] = useState<QhdnInternshipReportRow[]>([]);
  const [loading, setLoading] = useState(Boolean(semesterId));
  const [reportError, setReportError] = useState('');
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);
  const reload = useCallback(() => setRevision(value => value + 1), []);

  useQhdnCacheRefresh(['/ojt-results:', '/qhdn/reports/export:'], reload, 300);
  useEffect(() => {
    if (!semesterId) return;
    const controller = new AbortController();
    setLoading(true);
    setReportError('');
    void getQhdnGradingOverview(semesterId, controller.signal)
      .then(({ companies, window }) => {
        if (controller.signal.aborted) return;
        setRows(companies);
        setDeadlines(window);
      })
      .catch(error => {
        if (!controller.signal.aborted) setReportError(errorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [semesterId, revision]);

  const semesterDeadline = asLocalMinute(deadlines?.closesAt);
  const maxDate = semesterEndDate?.slice(0, 10);
  const semesterStatus = gradingStatus(semesterDeadline, now);
  const effectiveDeadline = (row: QhdnInternshipReportRow) => {
    const extension = asLocalMinute(deadlines?.extensions[row.companyId]);
    return extension && (!semesterDeadline || extension > semesterDeadline) ? extension : semesterDeadline;
  };
  const companyStatus = (row: QhdnInternshipReportRow) => {
    if (!row.assignedStudents) return { label: 'Chưa có sinh viên', tone: 'neutral' } as const;
    if (!remaining(row)) return { label: 'Hoàn thành', tone: 'success' } as const;
    const deadline = effectiveDeadline(row);
    if (deadline && deadline < now) return { label: 'Quá hạn', tone: 'danger' } as const;
    return { label: 'Chưa hoàn thành', tone: 'warning' } as const;
  };
  const totals = rows.reduce((total, row) => ({
    students: total.students + row.assignedStudents,
    graded: total.graded + row.totalResults,
    pending: total.pending + remaining(row),
    published: total.published + row.publishedResults,
  }), { students: 0, graded: 0, pending: 0, published: 0 });
  const showTotals = !!semesterId && !loading && !reportError;
  const selectedCompany = dialog && dialog.kind !== 'semester' ? dialog.company : undefined;
  const currentDeadline = selectedCompany ? effectiveDeadline(selectedCompany) : semesterDeadline;
  const currentStatus = selectedCompany ? companyStatus(selectedCompany) : semesterStatus;
  const companyProgress = selectedCompany?.assignedStudents
    ? Math.round((1 - remaining(selectedCompany) / selectedCompany.assignedStudents) * 100) : null;
  const proposedDeadline = parseMoment(endDraft);
  const preview = proposedDeadline && proposedDeadline >= now && (!maxDate || endDraft.date <= maxDate)
    && (dialog?.kind !== 'extend' || !currentDeadline || proposedDeadline > currentDeadline);

  function openDialog(next: Dialog) {
    const initialDeadline = next.kind === 'semester' ? semesterDeadline ?? maxDate : undefined;
    setEndDraft(momentDraft(initialDeadline, '23:59'));
    setFormError('');
    setDialog(next);
  }

  async function saveDeadline(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!proposedDeadline) {
      setFormError('Nhập ngày và giờ đóng chấm điểm hợp lệ.');
      return;
    }
    if (maxDate && endDraft.date > maxDate) {
      setFormError('Hạn chấm điểm không được vượt ngày kết thúc kỳ OJT chính thức.');
      return;
    }
    if (proposedDeadline < vietnamTaskMinute()) {
      setFormError('Chọn hạn chấm điểm sau thời điểm hiện tại.');
      return;
    }
    if (selectedCompany && currentDeadline && proposedDeadline <= currentDeadline) {
      setFormError('Hạn gia hạn phải sau hạn chấm điểm hiện tại.');
      return;
    }
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
    if (selectedCompany && !reason) {
      setFormError('Nhập lý do gia hạn.');
      return;
    }
    setSaving(true);
    try {
      if (selectedCompany) {
        setDeadlines(await extendQhdnGradingWindow(semesterId, selectedCompany.companyId, asTimestamp(proposedDeadline), reason));
      } else {
        const savedWindow = await saveQhdnGradingWindow(semesterId, asTimestamp(proposedDeadline));
        setDeadlines(savedWindow);
      }
      setDialog(null);
      notifyQhdn(selectedCompany ? 'Đã gia hạn chấm điểm cho doanh nghiệp.' : 'Đã lưu hạn chấm điểm của kỳ OJT.');
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const xlsx = await import('xlsx');
      const sheet = xlsx.utils.aoa_to_sheet([
        ['Học kỳ', semesterName ?? semesterId],
        ['Đóng chấm điểm', displayTaskTime(semesterDeadline)],
        ['Tổng sinh viên', 'Đã chấm điểm', 'Chưa chấm điểm', 'Đã công bố'],
        [totals.students, totals.graded, totals.pending, totals.published],
        [],
        [...companyHeaders.slice(0, -1), 'Đã công bố'],
        ...rows.map(row => [row.companyName, row.assignedStudents, row.totalResults, remaining(row),
          displayTaskTime(effectiveDeadline(row)), companyStatus(row).label, row.publishedResults]),
      ]);
      sheet['!cols'] = [30, 16, 16, 16, 24, 23, 16].map(wch => ({ wch }));
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(workbook, sheet, 'Tiến độ chấm điểm');
      xlsx.writeFile(workbook, `ojt-tien-do-cham-diem-${semesterId}.xlsx`);
    } catch (error) {
      notifyQhdn(errorMessage(error), 'error');
    } finally {
      setExporting(false);
    }
  }

  return <section aria-labelledby="grading-deadlines-title">
    <div className="qhdn-page-section-heading">
      <div>
        <h2 id="grading-deadlines-title" className="flex items-center gap-2 text-[var(--ojt-ink)]">
          <CalendarClock size={19} className="text-[var(--ojt-accent)]" aria-hidden="true" />
          {semesterName ? `Hạn chấm điểm ${semesterName}` : 'Hạn chấm điểm theo kỳ thực tập'}
        </h2>
        {deadlines && !deadlines.canConfigure && <p className="mt-1 text-xs text-[var(--ojt-muted)]">Có thể thiết lập hạn chung khi kỳ điều phối liên quan đang diễn ra.</p>}
      </div>
      <button type="button" className="qhdn-page-button qhdn-page-primary" aria-haspopup="dialog"
        disabled={!semesterId || loadingSemester || loading || !!reportError || !deadlines?.canConfigure} onClick={() => openDialog({ kind: 'semester' })}>
        <Settings2 size={16} aria-hidden="true" /> Thiết lập hạn chấm điểm
      </button>
    </div>

    <div className="space-y-4 px-4 pb-4 sm:px-5">
      {deadlines && <QhdnGradingWindowSummary window={deadlines} now={now} />}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <Stat label="Tổng sinh viên" value={showTotals ? totals.students : undefined} />
        <Stat label="Đã chấm điểm" value={showTotals ? totals.graded : undefined} />
        <Stat label="Chưa chấm điểm" value={showTotals ? totals.pending : undefined} />
        <Stat label="Đã công bố" value={showTotals ? totals.published : undefined} />
      </dl>
    </div>

    <div className="qhdn-page-section-heading !pt-0">
      <h3 className="text-sm font-semibold text-[var(--ojt-ink)]">Tiến độ chấm điểm theo doanh nghiệp</h3>
      <button type="button" className="qhdn-page-button" disabled={!showTotals || !rows.length || exporting}
        onClick={() => void exportExcel()}>
        <Download size={16} aria-hidden="true" /> {exporting ? 'Đang xuất…' : 'Xuất Excel'}
      </button>
    </div>
    {reportError ? <div className="space-y-3 px-5 pb-4">
      <Notice>{reportError}</Notice>
      <button type="button" className="qhdn-page-button" onClick={reload}>Tải lại tiến độ</button>
    </div> : <Table regionLabel="Tiến độ chấm điểm theo doanh nghiệp" headers={companyHeaders} align="center"
      leftAlignedHeaders={['Doanh nghiệp']}>
      {loading || loadingSemester || !rows.length ? <tr>
        <td colSpan={companyHeaders.length} className="text-sm text-[var(--ojt-muted)]" role="status">
          {loading || loadingSemester ? 'Đang tải tiến độ…' : semesterId
            ? 'Chưa có doanh nghiệp tuyển dụng hoặc có sinh viên được phân công cho kỳ này.'
            : 'Chọn học kỳ có kỳ OJT để xem tiến độ.'}
        </td>
      </tr> : rows.map(row => {
        const status = companyStatus(row);
        return <tr key={row.companyId} className="hover:bg-[var(--ojt-paper)]">
          <td className="min-w-40 text-left font-medium text-[var(--ojt-ink)]">{row.companyName}</td>
          <td className="tabular-nums">{numberFormat.format(row.assignedStudents)}</td>
          <td className="tabular-nums">{numberFormat.format(row.totalResults)}</td>
          <td className="tabular-nums">{numberFormat.format(remaining(row))}</td>
          <td className="whitespace-nowrap tabular-nums">{displayTaskTime(effectiveDeadline(row))}</td>
          <td><Status {...status} /></td>
          <td>
            <button type="button" className="qhdn-page-button whitespace-nowrap !min-h-9 !px-2.5 !py-1.5 !text-xs"
              aria-haspopup="dialog" aria-label={`Chi tiết cho ${row.companyName}`}
              onClick={() => openDialog({ kind: 'details', company: row })}>
              Chi tiết
            </button>
            {semesterDeadline && remaining(row) > 0 && (!maxDate || now < `${maxDate}T23:59`)
              && (!maxDate || (effectiveDeadline(row) ?? '') < `${maxDate}T23:59`) && <button type="button" className="qhdn-page-button ml-2 whitespace-nowrap !min-h-9 !px-2.5 !py-1.5 !text-xs"
              aria-haspopup="dialog" aria-label={`Gia hạn cho ${row.companyName}`}
              onClick={() => openDialog({ kind: 'extend', company: row })}>Gia hạn</button>}
          </td>
        </tr>;
      })}
    </Table>}

    {dialog && <WorkflowModal appearance="enterprise" compact={dialog.kind !== 'details'} busy={saving}
      title={dialog.kind === 'semester' ? 'Thiết lập hạn chấm điểm'
        : dialog.kind === 'extend' ? 'Gia hạn chấm điểm' : 'Chi tiết tiến độ chấm điểm'}
      subtitle={[dialog.kind === 'details' ? selectedCompany?.companyName : undefined, semesterName].filter(Boolean).join(' · ')}
      onClose={() => setDialog(null)}>
      <div className="mb-4 rounded-lg border border-[var(--ojt-line)] bg-[var(--ojt-paper)] px-3 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Clock3 size={18} className="shrink-0 text-[var(--ojt-accent)]" aria-hidden="true" />
            <dl className="flex flex-wrap gap-x-4 gap-y-2">
              <div>
                <dt className="text-xs font-medium text-[var(--ojt-muted)]">Đóng chấm điểm</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--ojt-ink)]">{displayTaskTime(currentDeadline)}</dd>
              </div>
            </dl>
          </div>
          <Status {...currentStatus} />
        </div>
        {selectedCompany && currentDeadline && <p className="mt-2 text-xs text-[var(--ojt-muted)]">
          {currentDeadline === semesterDeadline ? 'Áp dụng hạn chung của học kỳ' : 'Áp dụng hạn gia hạn riêng của doanh nghiệp'}
        </p>}
      </div>
      {dialog.kind === 'details' && selectedCompany ? <div className="space-y-4">
        {companyProgress !== null && <div>
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--ojt-ink)]">
            <span>Tiến độ chấm điểm</span>
            <span className="tabular-nums">{companyProgress}%</span>
          </div>
          <progress aria-label="Tỷ lệ sinh viên đã được chấm điểm" value={companyProgress} max={100}
            className="mt-2 block h-2 w-full appearance-none overflow-hidden rounded-full bg-[var(--ojt-paper)] [&::-moz-progress-bar]:bg-[var(--enterprise-action)] [&::-webkit-progress-bar]:bg-[var(--ojt-paper)] [&::-webkit-progress-value]:bg-[var(--enterprise-action)]" />
        </div>}
        <dl className="grid grid-cols-2 gap-2">
          <Stat label="Tổng sinh viên" value={selectedCompany.assignedStudents} />
          <Stat label="Đã chấm điểm" value={selectedCompany.totalResults} />
          <Stat label="Chưa chấm điểm" value={remaining(selectedCompany)} />
          <Stat label="Đã công bố" value={selectedCompany.publishedResults} />
        </dl>
        {selectedCompany.assignedStudents > 0
          ? <QhdnGradingAssignments semesterId={semesterId} companyId={selectedCompany.companyId} />
          : <p className="text-sm text-[var(--ojt-muted)]">Doanh nghiệp chưa có sinh viên được phân công trong kỳ này.</p>}
        <div className="flex justify-end"><button type="button" className={workflowSecondary} onClick={() => setDialog(null)}>Đóng</button></div>
      </div> : <form noValidate onSubmit={event => void saveDeadline(event)} onChange={() => setFormError('')} className="space-y-4">
        {maxDate && <dl className="flex flex-wrap justify-between gap-2 text-sm">
          <dt className="text-[var(--ojt-muted)]">Ngày kết thúc học kỳ</dt>
          <dd className="font-semibold tabular-nums text-[var(--ojt-ink)]">{displayTaskTime(maxDate)}</dd>
        </dl>}
        <dl className="text-sm">
          <dt className="text-xs font-medium text-[var(--ojt-muted)]">Phạm vi áp dụng</dt>
          <dd className="mt-1 font-semibold text-[var(--ojt-ink)]">
            {selectedCompany ? selectedCompany.companyName : 'Các doanh nghiệp trong học kỳ'}
          </dd>
          <dd className="mt-1 text-xs leading-relaxed text-[var(--ojt-muted)]">
            {selectedCompany
              ? `${numberFormat.format(remaining(selectedCompany))} trên ${numberFormat.format(selectedCompany.assignedStudents)} sinh viên chưa được chấm điểm.`
              : 'Doanh nghiệp đã được gia hạn sẽ áp dụng mốc muộn hơn giữa hạn chung và hạn riêng.'}
          </dd>
        </dl>
        <div className="space-y-3">
          <MomentFields label={dialog.kind === 'extend' ? 'Gia hạn đến' : 'Đóng chấm điểm vào'} id="deadline"
            value={endDraft} onChange={setEndDraft} minDate={now.slice(0, 10)} maxDate={maxDate} />
          <p id="grading-deadline-zone" className="text-xs text-[var(--ojt-muted)]">Giờ Việt Nam (UTC+7), định dạng 24 giờ.</p>
          {formError && <p role="alert" className="text-sm text-[var(--ojt-danger)]">{formError}</p>}
        </div>
        {dialog.kind === 'extend' && <label className="flex flex-col gap-1.5 text-sm font-medium">
          Lý do gia hạn
          <textarea name="reason" className="qhdn-page-field" rows={2} maxLength={2000} required />
        </label>}
        {preview && proposedDeadline && <dl className="space-y-1 rounded-lg border border-[var(--ojt-line)] bg-[var(--ojt-paper)] px-3 py-2.5">
          <dt className="text-xs font-medium text-[var(--ojt-muted)]">Hạn chấm điểm sau khi lưu</dt>
          <dd className="text-sm font-semibold tabular-nums text-[var(--ojt-ink)]">
            <time dateTime={`${proposedDeadline}+07:00`}>{displayTaskTime(proposedDeadline)}</time>
          </dd>
        </dl>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--ojt-line)] pt-4">
          <button type="button" className={workflowSecondary} disabled={saving} onClick={() => setDialog(null)}>Hủy</button>
          <button type="submit" className={workflowPrimary} disabled={saving}>
            {saving ? 'Đang lưu…' : dialog.kind === 'extend' ? 'Lưu gia hạn' : 'Lưu hạn chấm điểm'}
          </button>
        </div>
      </form>}
    </WorkflowModal>}
  </section>;
}
