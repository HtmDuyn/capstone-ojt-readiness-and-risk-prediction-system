import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRightLeft, Eye, CircleX, BadgeCheck, Clock3, UserRound, Target, Users, BriefcaseBusiness, TriangleAlert, ChevronDown, Star } from 'lucide-react';
import { QhdnPageHeader } from '@/components/qhdn/QhdnPageHeader';
import { WorkflowModal, workflowInput, workflowPrimary, workflowSecondary } from '@/components/qhdn/StudentWorkflowUi';
import { Field, Notice, Pager, errorMessage } from '@/components/qhdn/QhdnUi';
import { StudentProfileModal } from '@/components/qhdn/StudentProfileModal';
import { SingleCoordinationDestination, type CoordinationPosition } from '@/components/qhdn/SingleCoordinationDestination';
import { isQhdnPlacement, placementStatus, placementStatuses, placementStatusLabels, placementStatusColors, type PlacementStatus } from '@/utils/qhdn/qhdnPlacement';
import { canSelectForCoordination, coordinateBatch, coordinationStudentKey } from '@/utils/qhdn/qhdnCoordination';
import { notifyQhdn } from '@/utils/qhdn/qhdnToast';
import { summarizeCoordinationCompanies, summarizePlacementCompanies } from '@/utils/qhdn/qhdnCompanySummary';
import { paginateItems, selectPage } from '@/utils/qhdn/qhdnPagination';
import { loadAllPages } from '@/utils/shared/loadAllPages';
import { getCoordinationStudentsPage, listPositions, submitQhdnBulkPlacements, submitQhdnPlacement } from '@/services/qhdnService';
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';
import type { QhdnCoordinationHistoryEntry } from '@/types/qhdn/qhdnTypes';
import './coordination.css';

type Student = {
  id: number;
  studentCode: string;
  fullName: string;
  majorName: string | null;
  ojtSemesterId: number | null;
  semesterName: string | null;
  semesterStatus: string | null;
  coordinationId?: number;
  registrationId?: number | null;
  registrationStatus?: string | null;
  applicationId?: number | null;
  applicationStatus?: string | null;
  decision?: string;
  source?: string | null;
  history?: QhdnCoordinationHistoryEntry[];
  companyName?: string;
  companyId?:number;
  positionId?:number;
  positionTitle?: string;
  receivedAt?: string;
  hasAssignment: boolean;
  needsFollowUp?: boolean;
  rejectReason?: string;
  canCoordinate?: boolean;
  coordinationBlockedReason?: string | null;
  bulkCoordinationBlockedReason?: string | null;
};
type Company = { id:number;name:string;isPriorityPartner:boolean;availableSlots:number;capacity:number;actualCount:number };
type SemesterBoard = { ojtSemesterId: number; canCoordinate: boolean; context: { roundCount: number; unfinished: number }; companies:Company[];positions: CoordinationPosition[]; items: Student[] };
type SemesterStatusFilter = 'ALL' | 'ACTIVE' | 'CLOSED';
type SlotFilter = 'ALL' | 'AVAILABLE' | 'FULL';
type CompanyTypeFilter = 'ALL' | 'PRIORITY' | 'STANDARD';
type Semester = { id: number; name: string; status: string };
type Board = { items: Student[]; semesters: Semester[]; semesterBoards: SemesterBoard[]; total: number; limit: number; page: number };
const canSelectForBulkCoordination = (student: Student) => student.bulkCoordinationBlockedReason === null;
const cell = 'px-4 py-4 align-middle';
const filterInput = 'qhdn-page-field truncate';
const compactAction = 'qhdn-page-button size-9 !min-h-0 shrink-0 !p-0';

const statusIcons = { REJECTED: CircleX, ACCEPTED: BadgeCheck, WAITING_RESPONSE: Clock3, NOT_APPLIED: UserRound };
const coordinationTabs = [
  ['students', 'Danh sách điều phối'],
  ['companies', 'Chỉ tiêu và thực nhận'],
] as const;
type CoordinationTab = typeof coordinationTabs[number][0];

export default function QhdnOjtCoordination() {
  const [tab, setTab] = useState<CoordinationTab>('students');
  const [data, setData] = useState<Board | null>(null), [loading, setLoading] = useState(false);
  const [error, setError] = useState(''), [revision, setRevision] = useState(0);
  useQhdnCacheRefresh(['/qhdn/coordination-students:'],()=>setRevision(value=>value+1),300);
  const [search, setSearch] = useState(''), [filter, setFilter] = useState<PlacementStatus | 'ALL'>('ALL'), [busy, setBusy] = useState(false);
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [semesterStatusFilter, setSemesterStatusFilter] = useState<SemesterStatusFilter>('ACTIVE');
  const [followUpOnly, setFollowUpOnly] = useState(false);
  const [page, setPage] = useState(1), [limit, setLimit] = useState(10);
  const [companyPage, setCompanyPage] = useState(1), [companyLimit, setCompanyLimit] = useState(10);
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('ALL');
  const [taskCompanyTypeFilter, setTaskCompanyTypeFilter] = useState<CompanyTypeFilter>('ALL');
  const [taskCompanyId, setTaskCompanyId] = useState('');
  const [taskPositionId, setTaskPositionId] = useState('');
  const [taskCompanyDropdownOpen, setTaskCompanyDropdownOpen] = useState(false);
  const [task, setTask] = useState<{ students: Student[];bulk:boolean } | null>(null);
  const [legacyPositionCheck, setLegacyPositionCheck] = useState<{ semesterId: number; eligibleIds?: Set<number>; error?: string } | null>(null);
  const [detail, setDetail] = useState<Student | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchErrors, setBatchErrors] = useState<string[]>([]);
  const [completed, setCompleted] = useState(0);
  const request = useRef<AbortController | null>(null);
  const companies=useMemo(()=>data?data.semesterBoards.filter(board => {
    const semester = data.semesters.find(item => item.id === board.ojtSemesterId);
    return (semesterFilter === 'ALL' || String(board.ojtSemesterId) === semesterFilter)
      && (semesterStatusFilter === 'ALL' || semester?.status === semesterStatusFilter);
  }).flatMap(board=>{
    const label=data.semesters.find(semester=>semester.id===board.ojtSemesterId)?.name??`Kỳ OJT #${board.ojtSemesterId}`;
    return summarizePlacementCompanies(board).map(company => ({
      ...company,
      key: `${board.ojtSemesterId}:${company.key}`,
      name: `${company.name} · ${label}`,
      overCapacity: Math.max(0, company.actualCount - company.capacity),
    }));
  }):[],[data,semesterFilter,semesterStatusFilter]);
  const companyTotals = useMemo(() => companies.reduce((totals, company) => ({
    capacity: totals.capacity + company.capacity,
    actualCount: totals.actualCount + company.actualCount,
    availableSlots: totals.availableSlots + company.availableSlots,
    overCapacity: totals.overCapacity + company.overCapacity,
  }), { capacity: 0, actualCount: 0, availableSlots: 0, overCapacity: 0 }), [companies]);
  const taskSemesterId = task?.students[0]?.ojtSemesterId ?? null;
  const taskBoard = data?.semesterBoards.find(board => board.ojtSemesterId === taskSemesterId);
  const taskPosition = !task?.bulk && taskBoard?.positions.find(position =>
    String(position.id) === taskPositionId && position.canReceiveCoordination !== false);
  const legacySemesterId = task?.bulk && taskBoard?.positions.some(position => position.canReceiveCoordination === undefined)
    ? taskSemesterId : null;
  const legacyCheck = legacyPositionCheck?.semesterId === legacySemesterId ? legacyPositionCheck : null;
  const checkingPositions = legacySemesterId !== null && !legacyCheck;
  const taskCompanies = task?.bulk && taskBoard ? summarizeCoordinationCompanies(taskBoard, legacyCheck?.eligibleIds) : [];
  const filteredTaskCompanies = taskCompanies.filter(company =>
    taskCompanyTypeFilter === 'ALL' ||
    (taskCompanyTypeFilter === 'PRIORITY' ? company.isPriorityPartner : !company.isPriorityPartner),
  );
  const taskCompany = filteredTaskCompanies.find(company => String(company.id) === taskCompanyId);

  useEffect(() => {
    if (legacySemesterId === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Older placement boards omit eligibility but already scope positions to active companies in this semester.
    loadAllPages(page => listPositions({ ojtSemesterId: legacySemesterId, page, limit: 100 }, signal)
      .then(response => response.data), signal)
      .then(positions => {
        if (signal.aborted) return;
        const eligibleIds = new Set(positions.filter(position => position.status && position.status !== 'ARCHIVED').map(position => position.id));
        setLegacyPositionCheck({ semesterId: legacySemesterId, eligibleIds });
      })
      .catch(error => {
        if (!signal.aborted) setLegacyPositionCheck({ semesterId: legacySemesterId, error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [legacySemesterId]);

  useEffect(() => { setSelectedIds(new Set()); }, [search, filter, followUpOnly, semesterFilter, semesterStatusFilter]);
  useEffect(() => { setPage(1); }, [search, filter, followUpOnly, semesterFilter, semesterStatusFilter, limit]);
  useEffect(() => { setCompanyPage(1); }, [semesterFilter, semesterStatusFilter, slotFilter, companyLimit]);
  useEffect(() => {
    const selectable = new Set(data?.items.filter(canSelectForBulkCoordination).map(coordinationStudentKey));
    setSelectedIds(previous => new Set([...previous].filter(id => selectable.has(id))));
  }, [data]);

  useEffect(() => {
    setData(null);
    setDetail(null);
    setTask(null);
    setLoading(true);
  }, []);
  useEffect(() => {
    setError('');
    const controller = new AbortController();
    request.current = controller;
    if (!data) setLoading(true);
    Promise.resolve().then(() => {
      controller.signal.throwIfAborted();
      let firstPage: Board | null = null;
      const semesterBoards = new Map<number, SemesterBoard>();
      return loadAllPages(async page => {
        const result = await getCoordinationStudentsPage<Board>({page,limit:100},controller.signal);
        if (page === 1) firstPage = result;
        for (const board of result.semesterBoards ?? []) semesterBoards.set(board.ojtSemesterId, board);
        return result;
      }, controller.signal).then(items => {
        if (!firstPage) throw new Error('Không tải được danh sách sinh viên điều phối.');
        return { ...(firstPage as Board), items, semesterBoards: [...semesterBoards.values()] };
      });
    }).then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(e => { if (!controller.signal.aborted) setError(errorMessage(e)); })
      .finally(() => {
        if (request.current === controller) request.current = null;
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

  const refresh = () => setRevision(v => v + 1);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!task || busy) return;
    setBusy(true);
    setError('');
    setBatchErrors([]);
    setCompleted(0);
    const form = new FormData(e.currentTarget);
    try {
      const ojtSemesterId = task.students[0]?.ojtSemesterId;
      if (!ojtSemesterId || task.students.some(student => student.ojtSemesterId !== ojtSemesterId)) {
        throw new Error('Chỉ điều phối các sinh viên có cùng kỳ OJT.');
      }
      const companyId = taskCompany?.id;
      if (task.bulk && (checkingPositions || !companyId)) {
        throw new Error('Chọn doanh nghiệp có vị trí tiếp nhận trong kỳ OJT này.');
      }
      if (!task.bulk && (!taskPosition || String(taskPosition.id) !== form.get('positionId'))) {
        throw new Error('Chọn vị trí thực tập để gửi hồ sơ điều phối.');
      }
      const reason = String(form.get('reason') ?? '');
      const result = await coordinateBatch(task.students, task.bulk && companyId
        ? studentIds => submitQhdnBulkPlacements({ studentIds, ojtSemesterId, companyId, reason })
        : ([studentId]) => submitQhdnPlacement({ studentId, ojtSemesterId, positionId: Number(form.get('positionId')), reason }), setCompleted);

      // Chỉ giữ lại hồ sơ chưa có xác nhận thành công để tránh gửi lại cả danh sách.
      const sent = new Set(result.succeeded.map(coordinationStudentKey));
      setSelectedIds(previous => new Set([...previous].filter(id => !sent.has(id))));
      const sentCount = result.succeeded.length;
      const failedCount = result.failed.length;
      refresh();
      if (failedCount) {
        const summary = sentCount ? `Đã gửi ${sentCount} hồ sơ đến doanh nghiệp.` : 'Chưa xác nhận được hồ sơ nào đã gửi thành công.';
        notifyQhdn(`${summary} Xem kết quả của ${failedCount} hồ sơ còn lại để thử lại.`, sentCount ? 'warning' : 'error');
        setBatchErrors(result.failed.map(({ student, error }) => `${student.fullName} (${student.studentCode}): ${errorMessage(error)}`));
        setTask({ students: result.failed.map(item => item.student), bulk: task.bulk });
        return;
      }
      notifyQhdn(`Đã điều phối ${sentCount} sinh viên. Hồ sơ đang chờ doanh nghiệp phản hồi.`);
      setTask(null);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };
  const availableSemesters = (data?.semesters ?? []).filter(semester =>
    semesterStatusFilter === 'ALL' || semester.status === semesterStatusFilter);
  const semesterStudents = (data?.items ?? []).filter(student =>
    (semesterFilter === 'ALL' || String(student.ojtSemesterId) === semesterFilter) &&
    (semesterStatusFilter === 'ALL' || student.semesterStatus === semesterStatusFilter));
  const students = semesterStudents.filter(s => (!followUpOnly || s.needsFollowUp) &&
    (filter === 'ALL' || placementStatus(s) === filter) &&
    `${s.studentCode} ${s.fullName}`.toLowerCase().includes(search.toLowerCase()),
  );
  const selectable = students.filter(canSelectForBulkCoordination);
  const selected = selectable.filter(student => selectedIds.has(coordinationStudentKey(student)));
  const paged = paginateItems(students, page, limit);
  const filteredCompanies = companies.filter(company =>
    slotFilter === 'ALL' || (slotFilter === 'AVAILABLE' ? company.availableSlots > 0 : company.availableSlots === 0),
  );
  const pagedCompanies = paginateItems(filteredCompanies, companyPage, companyLimit);
  const selectedSemesterId = selected[0]?.ojtSemesterId ?? null;
  const pageCandidateStudents = paged.items.filter(canSelectForBulkCoordination);
  const pageSemesterId = selectedSemesterId ?? pageCandidateStudents[0]?.ojtSemesterId ?? null;
  const pageSelectable = pageCandidateStudents.filter(student => student.ojtSemesterId === pageSemesterId);
  const pageSelectedCount = pageSelectable.filter(student => selectedIds.has(coordinationStudentKey(student))).length;
  const allSelected = pageSelectable.length > 0 && pageSelectedCount === pageSelectable.length;
  useEffect(() => { setPage(current => Math.min(current, paged.pages)); }, [paged.pages]);
  useEffect(() => { setCompanyPage(current => Math.min(current, pagedCompanies.pages)); }, [pagedCompanies.pages]);
  const openCoordination = (students: Student[],bulk=false) => {
    setError(''); setBatchErrors([]); setCompleted(0);
    setTaskPositionId('');
    if (bulk) {
      setLegacyPositionCheck(null);
      const board = data?.semesterBoards.find(item => item.ojtSemesterId === students[0]?.ojtSemesterId);
      const companies = board ? summarizeCoordinationCompanies(board) : [];
      setTaskCompanyTypeFilter('ALL');
      setTaskCompanyId(String(companies[0]?.id ?? ''));
      setTaskCompanyDropdownOpen(false);
    }
    setTask({ students,bulk });
  };
  const summaryCards = tab === 'students'
    ? placementStatuses.map(status => ({
      Icon: statusIcons[status],
      label: placementStatusLabels[status],
      count: semesterStudents.filter(student => placementStatus(student) === status).length,
      tone: placementStatusColors[status],
    }))
    : [
      { Icon: Target, label: 'Tổng chỉ tiêu', count: companyTotals.capacity, tone: 'border-[var(--qhdn-panel-accent)] bg-[var(--qhdn-panel-tint)] text-[var(--ojt-accent)]' },
      { Icon: Users, label: 'Sinh viên thực nhận', count: companyTotals.actualCount, tone: 'border-[var(--qhdn-panel-accent)] bg-[var(--qhdn-panel-tint)] text-[var(--ojt-accent)]' },
      { Icon: BriefcaseBusiness, label: 'Slot còn lại', count: companyTotals.availableSlots, tone: 'border-[var(--qhdn-page-success-line)] bg-[var(--qhdn-page-success-tint)] text-[var(--qhdn-page-success)]' },
      { Icon: TriangleAlert, label: 'Sinh viên vượt chỉ tiêu', count: companyTotals.overCapacity, tone: 'border-[var(--qhdn-page-danger-line)] bg-[var(--qhdn-page-danger-tint)] text-[var(--ojt-danger)]' },
    ];

  return <div className="qhdn-page qhdn-page--warm">
    <QhdnPageHeader title="Điều phối sinh viên và quản lý thực nhận" description="Theo dõi hồ sơ và phản hồi doanh nghiệp theo từng kỳ OJT; điều phối sinh viên có kết quả xét OJT hợp lệ." />
    {error && <Notice>{error}</Notice>}
    <section aria-label={tab === 'students' ? 'Thống kê trạng thái điều phối' : 'Thống kê chỉ tiêu và thực nhận'}
      className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {summaryCards.map(({ Icon, label, count, tone }) => (
        <div key={label} className="qhdn-page-panel qhdn-page-stat max-sm:!px-3">
          <div className="flex items-start justify-between gap-2"><p className="qhdn-page-stat-label">{label}</p><span className={'shrink-0 rounded-md p-1 ' + tone}><Icon size={16} aria-hidden="true" /></span></div>
          <p className="mt-2"><strong>{loading || !data ? '—' : count.toLocaleString('vi-VN')}</strong></p>
        </div>
      ))}
    </section>
    <div className="qhdn-page-panel coordination-panel">
      <div role="tablist" aria-label="Nội dung điều phối OJT" className="qhdn-page-tabs [&>button]:flex-1 sm:[&>button]:flex-none">
        {coordinationTabs.map(([id, label]) => (
          <button key={id} id={`coordination-tab-${id}`} type="button" role="tab"
            aria-selected={tab === id} aria-controls={`coordination-panel-${id}`} tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={event => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === 'Home' || (id === 'companies' && event.key !== 'End')
                ? 'students'
                : 'companies';
              setTab(next);
              document.getElementById(`coordination-tab-${next}`)?.focus();
            }}>
            {label}
          </button>
        ))}
      </div>
      <fieldset disabled={busy} aria-label="Tìm kiếm và bộ lọc"
        className={`qhdn-page-toolbar coordination-filters coordination-filters--${tab} grid min-w-0 items-end gap-3`}>
        {tab === 'students' && (
          <div className="coordination-search min-w-0">
            <Field label="Tìm sinh viên">
              <input className={filterInput} placeholder="Tìm mã hoặc tên sinh viên…" value={search} onChange={e => setSearch(e.target.value)} />
            </Field>
          </div>
        )}
        <Field label="Trạng thái kỳ OJT">
          <select className={filterInput} value={semesterStatusFilter} onChange={e => { setSemesterStatusFilter(e.target.value as SemesterStatusFilter); setSemesterFilter('ALL'); }}>
            <option value="ALL">Tất cả trạng thái kỳ</option>
            <option value="ACTIVE">Đang diễn ra</option>
            <option value="CLOSED">Đã đóng</option>
          </select>
        </Field>
        <Field label="Kỳ OJT">
          <select className={filterInput} value={semesterFilter} onChange={e => setSemesterFilter(e.target.value)}>
            <option value="ALL">Tất cả kỳ OJT</option>
            {availableSemesters.map(semester => <option key={semester.id} value={semester.id}>{semester.name}</option>)}
          </select>
        </Field>
        {tab === 'students' ? (
          <Field label="Trạng thái hồ sơ">
            <select className={filterInput} value={filter} onChange={e => setFilter(e.target.value as PlacementStatus | 'ALL')}>
              <option value="ALL">Tất cả trạng thái</option>
              {placementStatuses.map(status => <option key={status} value={status}>{placementStatusLabels[status]}</option>)}
            </select>
          </Field>
        ) : (
          <Field label="Trạng thái slot">
            <select className={filterInput} value={slotFilter} onChange={e => setSlotFilter(e.target.value as SlotFilter)}>
              <option value="ALL">Tất cả trạng thái slot</option>
              <option value="AVAILABLE">Còn slot</option>
              <option value="FULL">Hết slot</option>
            </select>
          </Field>
        )}
      </fieldset>
    <section id="coordination-panel-students" role="tabpanel" aria-labelledby="coordination-tab-students" hidden={tab !== 'students'}>
      <p className="border-b border-[var(--ojt-line)] px-5 py-3 text-xs text-[var(--ojt-muted)]">Khi đợt tuyển còn hạn, chỉ điều phối hồ sơ đã bị doanh nghiệp từ chối. Sau hạn phản hồi, có thể điều phối thêm sinh viên chưa ứng tuyển hoặc có hồ sơ quá hạn phản hồi.</p>
      <label className="flex items-center gap-2 border-b border-[var(--ojt-line)] px-4 py-3 text-sm text-[var(--ojt-muted)] sm:px-5"><input type="checkbox" className="size-4 shrink-0 accent-[var(--ojt-accent)]" disabled={busy} checked={followUpOnly} onChange={e => setFollowUpOnly(e.target.checked)} />Chỉ hồ sơ doanh nghiệp quá hạn phản hồi ({semesterStudents.filter(s => s.needsFollowUp).length})</label>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ojt-line)] bg-[var(--qhdn-panel-tint)] px-4 py-3 sm:px-5">
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-[var(--ojt-muted)]" aria-live="polite">Đã chọn <strong className="text-[var(--ojt-accent)]">{selected.length}</strong> sinh viên / {selectable.length} hồ sơ có thể điều phối hàng loạt</p>
          {!!paged.items.length && <label className="inline-flex min-h-10 items-center gap-2 text-sm text-[var(--ojt-muted)]">
            <input type="checkbox" className="size-4 shrink-0 accent-[var(--ojt-accent)]" aria-label="Chọn hồ sơ đủ điều kiện trên trang này trong cùng một kỳ OJT" disabled={!pageSelectable.length || busy} checked={allSelected}
              ref={element => { if (element) element.indeterminate = pageSelectedCount > 0 && !allSelected; }}
              onChange={e => { const checked = e.target.checked; setSelectedIds(previous => selectPage(previous, pageSelectable.map(coordinationStudentKey), checked)); }} />
            Chọn hồ sơ đủ điều kiện trên trang
          </label>}
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {selected.length > 0 && <button type="button" className={workflowSecondary} disabled={busy} onClick={() => setSelectedIds(new Set())}>Bỏ chọn</button>}
          <button type="button" className="qhdn-page-button qhdn-page-primary flex-1 sm:flex-none" disabled={!selected.length || busy || loading} onClick={() => openCoordination(selected,true)}><ArrowRightLeft size={16} className="shrink-0" aria-hidden="true" />Điều phối hàng loạt{selected.length > 0 && ` (${selected.length})`}</button>
        </div>
      </div>
      {loading ? <p className="p-8 text-center text-[var(--ojt-muted)]">Đang tải danh sách…</p> : !students.length ?
        <p className="p-8 text-center text-[var(--ojt-muted)]">{!data ? 'Chưa tải được danh sách hồ sơ.' : semesterStudents.length
          ? 'Không có hồ sơ sinh viên phù hợp với bộ lọc.'
          : 'Chưa có hồ sơ điều phối trong các kỳ đã chọn.'}</p> :
        <div role="region" tabIndex={0} aria-label="Bảng điều phối sinh viên" className="qhdn-page-table-region">
          <table role="table" className="coordination-table coordination-table--students w-full table-fixed text-left text-sm">
            <colgroup><col className="w-12" /><col className="w-14" /><col className="w-[23%]" /><col className="w-[17%]" /><col /><col className="w-48" /><col className="w-[6.5rem]" /></colgroup>
            <thead role="rowgroup" className="bg-[var(--ojt-paper)] text-xs text-[var(--ojt-muted)]"><tr role="row">
              <th scope="col" role="columnheader"><span className="sr-only">Chọn hồ sơ</span></th>
              {['STT', 'Sinh viên', 'Chuyên ngành', 'Doanh nghiệp / Vị trí', 'Trạng thái', 'Thao tác'].map((label, index) =>
                <th scope="col" role="columnheader" key={label} className={'px-4 py-4 font-semibold ' + (index === 0 || index === 4 ? 'text-center' : index === 5 ? 'text-right' : '')}>{label}</th>)}
            </tr></thead>
            <tbody role="rowgroup" className="divide-y divide-[var(--ojt-line)]">
              {paged.items.map((student, index) => {
                const status = placementStatus(student);
                const canCoordinate = canSelectForCoordination(student);
                const canSelectInBulk = canSelectForBulkCoordination(student);
                const isSelected = canSelectInBulk && selectedIds.has(coordinationStudentKey(student));
                const bulkSelectionHint = student.bulkCoordinationBlockedReason
                  ?? (canSelectInBulk ? 'Chọn hồ sơ để điều phối hàng loạt' : 'Chưa xác định điều kiện điều phối hàng loạt');
                return <tr role="row" key={coordinationStudentKey(student)} className={isSelected ? 'bg-[var(--qhdn-panel-tint)] hover:bg-[var(--qhdn-panel-tint)]' : 'hover:bg-[var(--ojt-paper)]'}>
                  <td role="cell" className="coordination-select px-4 py-4 text-center"><label className="inline-grid size-5 place-items-center"><input type="checkbox" className="size-4 accent-[var(--ojt-accent)]" aria-label={'Chọn điều phối ' + student.fullName + ' ' + student.studentCode}
                    title={bulkSelectionHint} disabled={!canSelectInBulk || busy || (selectedSemesterId !== null && student.ojtSemesterId !== selectedSemesterId)} checked={isSelected}
                    onChange={e => { const checked = e.target.checked; setSelectedIds(previous => { const next = new Set(previous); if (checked) { for (const id of [...next]) { const existing = data?.items.find(item => coordinationStudentKey(item) === id); if (existing?.ojtSemesterId !== student.ojtSemesterId) next.delete(id); } next.add(coordinationStudentKey(student)); } else next.delete(coordinationStudentKey(student)); return next; }); }} /></label></td>
                  <td role="cell" className={cell + ' coordination-index text-center tabular-nums text-[var(--ojt-muted)]'}>{paged.offset + index + 1}</td>
                  <td role="cell" className={cell + ' coordination-card-title [overflow-wrap:anywhere]'}><p className="font-semibold text-[var(--ojt-ink)]">{student.fullName}</p><p className="mt-1 text-xs text-[var(--ojt-muted)]">{student.studentCode}</p><p className="mt-1 text-xs text-[var(--ojt-accent)]">{student.semesterName ?? 'Chưa xác định kỳ OJT'}</p></td>
                  <td role="cell" data-label="Chuyên ngành" className={cell + ' break-words'}>{student.majorName || '—'}</td>
                  <td role="cell" data-label="Doanh nghiệp / Vị trí" className={cell}><p className="break-words text-[var(--ojt-muted)]">{student.companyName || 'Chưa có doanh nghiệp'}</p>{student.positionTitle && <p className="mt-1 break-words text-xs text-[var(--ojt-muted)]">{student.positionTitle}</p>}</td>
                  <td role="cell" data-label="Trạng thái" className={cell + ' text-center'}>
                    <span className={'inline-block rounded-full border px-2.5 py-1 text-xs font-semibold ' + placementStatusColors[status]}>
                      {placementStatusLabels[status]}
                    </span>
                    {isQhdnPlacement(student, status) && <p className="mt-1 text-[10px] text-slate-500/90">QHDN điều phối</p>}
                    {student.receivedAt && <p className="mt-2 text-xs text-[var(--ojt-muted)]">{new Date(student.receivedAt).toLocaleString('vi-VN')}</p>}
                    {student.needsFollowUp && <p className="mt-2 text-xs font-medium text-[var(--ojt-danger)]">Doanh nghiệp quá hạn phản hồi · Cần QHDN theo dõi điều phối</p>}
                  </td>
                  <td role="cell" className={cell + ' coordination-actions text-right'}>
                    <div className="flex items-center justify-end gap-1.5">
                    {status !== 'ACCEPTED' &&
                      <button type="button" className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--ojt-line)] bg-transparent text-red-600 hover:border-[var(--qhdn-page-danger-line)] hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50" disabled={!canCoordinate || busy}
                        aria-label={'Điều phối ' + student.fullName} title={student.coordinationBlockedReason || 'Điều phối sinh viên đến doanh nghiệp'}
                        onClick={() => openCoordination([student])}><ArrowRightLeft size={16} className="shrink-0" aria-hidden="true" /></button>}
                    <button type="button" aria-label={'Xem hồ sơ ' + student.fullName} title="Xem hồ sơ sinh viên và CV"
                      disabled={!student.ojtSemesterId}
                      className={compactAction}
                      onClick={() => setDetail(student)}><Eye size={16} /></button>
                    </div>
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>}
      <div className="border-t border-[var(--ojt-line)] bg-[var(--ojt-paper)] px-5 py-4">
        <Pager page={paged.page} total={students.length} limit={limit} busy={loading || busy} onChange={setPage} onLimitChange={setLimit} />
      </div>
    </section>
    <section id="coordination-panel-companies" role="tabpanel" aria-labelledby="coordination-tab-companies" hidden={tab !== 'companies'}>
      <div className="qhdn-page-section-heading"><div><h2>Chỉ tiêu và số lượng thực nhận</h2><p className="mt-1 text-sm text-[var(--ojt-muted)]">Số thực nhận tính sinh viên doanh nghiệp đã nhận hoặc đã có phân công, mỗi sinh viên một lần. Số này có thể thấp hơn, bằng hoặc vượt chỉ tiêu; chỉ tiêu ban đầu được giữ nguyên.</p></div></div>
      <div role="region" tabIndex={0} aria-label="Bảng chỉ tiêu và thực nhận" className="qhdn-page-table-region"><table role="table" className="coordination-table coordination-table--companies w-full text-left text-sm">
        <thead role="rowgroup" className="bg-[var(--ojt-paper)] text-xs text-[var(--ojt-muted)]"><tr role="row">{['STT', 'Doanh nghiệp', 'Chỉ tiêu', 'Sinh viên thực nhận', 'Slot còn lại', 'Vượt chỉ tiêu'].map((label, index) => <th scope="col" role="columnheader" key={label} className={'px-4 py-3 font-semibold ' + (index === 0 ? 'w-16 text-center' : index > 1 ? 'text-center' : '')}>{label}</th>)}</tr></thead>
        <tbody role="rowgroup" className="divide-y divide-[var(--ojt-line)]">{pagedCompanies.items.map((company, index) => <tr role="row" key={company.key}>
          <td role="cell" className={cell + ' coordination-index text-center tabular-nums text-[var(--ojt-muted)]'}>{pagedCompanies.offset + index + 1}</td>
          <td role="cell" className={cell + ' coordination-card-title font-medium text-[var(--ojt-muted)] [overflow-wrap:anywhere]'}>{company.name}</td>
          <td role="cell" data-label="Chỉ tiêu" className={cell + ' text-center tabular-nums'}>{company.capacity}</td>
          <td role="cell" data-label="Sinh viên thực nhận" className={cell + ' text-center tabular-nums'}>{company.actualCount}</td>
          <td role="cell" data-label="Slot còn lại" className={cell + ' text-center font-semibold tabular-nums ' + (company.availableSlots > 0 ? 'text-[var(--qhdn-page-success)]' : 'text-[var(--ojt-muted)]')}>{company.availableSlots}</td>
          <td role="cell" data-label="Vượt chỉ tiêu" className={cell + ' text-center tabular-nums'}>{company.overCapacity}</td>
        </tr>)}</tbody>
      </table></div>
      {!companies.length && <p className="p-6 text-center text-sm text-[var(--ojt-muted)]">{loading?'Đang tải chỉ tiêu và số lượng thực nhận…':error?'Không tải được dữ liệu.':'Chưa có doanh nghiệp tiếp nhận trong các kỳ OJT này.'}</p>}
      {companies.length > 0 && !filteredCompanies.length && <p className="p-6 text-center text-sm text-[var(--ojt-muted)]">Không có doanh nghiệp phù hợp với bộ lọc slot.</p>}
      <div className="border-t border-[var(--ojt-line)] bg-[var(--ojt-paper)] px-5 py-4">
        <Pager page={pagedCompanies.page} total={filteredCompanies.length} limit={companyLimit} busy={loading} onChange={setCompanyPage} onLimitChange={setCompanyLimit} />
      </div>
    </section>
    </div>
    {detail?.ojtSemesterId && <StudentProfileModal key={detail.id + ':' + detail.ojtSemesterId} studentId={detail.id} ojtSemesterId={detail.ojtSemesterId} fullName={detail.fullName} history={detail.history} onClose={() => setDetail(null)} />}
    {task && <WorkflowModal appearance="enterprise" wide={task.bulk} title={task.bulk ? `Điều phối hàng loạt ${task.students.length} sinh viên` : 'Điều phối sinh viên đến doanh nghiệp'} busy={busy} onClose={() => setTask(null)}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Notice>{error}</Notice>}
        {batchErrors.length > 0 && <div role="alert" className="rounded-xl border border-[var(--qhdn-page-danger-line)] bg-[var(--qhdn-page-danger-tint)] p-4 text-sm text-[var(--ojt-danger)]"><p className="font-semibold">Có {batchErrors.length} hồ sơ chưa được xác nhận gửi thành công. Có thể thử lại các hồ sơ này.</p><ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5">{batchErrors.map(item => <li key={item}>{item}</li>)}</ul></div>}
        {task.bulk ? (
          <div><p className="font-semibold text-[var(--ojt-ink)]">Danh sách điều phối ({task.students.length} sinh viên)</p><ul className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-xl bg-[var(--ojt-paper)] p-3 text-sm text-[var(--ojt-muted)]">{task.students.map(student => <li key={student.id}>{student.fullName} · {student.studentCode}</li>)}</ul></div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-[var(--ojt-paper)] px-3 py-2.5">
            <UserRound size={18} className="shrink-0 text-[var(--ojt-menu-accent-ink)]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold text-[var(--ojt-ink)]">{task.students[0].fullName}</p>
              <p className="break-words text-xs text-[var(--ojt-muted)]">{task.students[0].studentCode}{task.students[0].majorName && ` / ${task.students[0].majorName}`}</p>
            </div>
            {task.students[0].semesterName && <span className="rounded-md border border-[var(--ojt-line)] bg-[var(--ojt-surface)] px-2 py-1 text-xs font-medium text-[var(--ojt-muted)]">{task.students[0].semesterName}</span>}
          </div>
        )}
        <fieldset disabled={busy} className="min-w-0 space-y-4">
        <>
          {task.bulk?<>
            <Notice>Hồ sơ điều phối được gửi ở trạng thái chờ phản hồi. Doanh nghiệp sẽ xác nhận việc tiếp nhận sinh viên.</Notice>
            <p className="text-sm text-[var(--ojt-muted)]">Doanh nghiệp và lý do được áp dụng cho tất cả sinh viên đã chọn. Có thể điều phối vượt chỉ tiêu. Số thực nhận cập nhật khi doanh nghiệp đồng ý nhận.</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 [&>label]:min-w-0">
              <Field label="Loại doanh nghiệp"><select className={workflowInput} value={taskCompanyTypeFilter} onChange={event => {
                const nextFilter = event.target.value as CompanyTypeFilter;
                const nextCompanies = taskCompanies.filter(company =>
                  nextFilter === 'ALL' || (nextFilter === 'PRIORITY' ? company.isPriorityPartner : !company.isPriorityPartner),
                );
                setTaskCompanyTypeFilter(nextFilter);
                if (!nextCompanies.some(company => String(company.id ?? '') === taskCompanyId))
                  setTaskCompanyId(String(nextCompanies[0]?.id ?? ''));
              }}>
                <option value="ALL">Tất cả loại doanh nghiệp</option>
                <option value="PRIORITY">Đối tác ưu tiên</option>
                <option value="STANDARD">Tiêu chuẩn</option>
              </select></Field>
              <Field label={'Doanh nghiệp nhận hồ sơ · ' + (task.students[0].semesterName ?? 'Kỳ OJT')}>
                <div className="min-w-0">
                  <button type="button" className={workflowInput + ' flex items-center justify-between gap-2 text-left'}
                    disabled={checkingPositions || !filteredTaskCompanies.length}
                    aria-haspopup="listbox" aria-expanded={taskCompanyDropdownOpen} aria-label="Chọn doanh nghiệp tiếp nhận"
                    onClick={() => setTaskCompanyDropdownOpen(open => !open)}
                    onKeyDown={event => { if (event.key === 'Escape') setTaskCompanyDropdownOpen(false); }}>
                    <span className="flex min-w-0 items-center gap-2 overflow-hidden">
                      <span className="truncate">{taskCompany?.name ?? 'Chọn doanh nghiệp tiếp nhận'}</span>
                      {taskCompany?.isPriorityPartner &&
                        <Star size={15} className="shrink-0 text-[var(--qhdn-page-priority)]" aria-hidden="true" />}
                    </span>
                    <ChevronDown size={16} className="shrink-0 text-[var(--ojt-muted)]" aria-hidden="true" />
                  </button>
                  {taskCompanyDropdownOpen && <div role="listbox" aria-label="Doanh nghiệp tiếp nhận" className="mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-[var(--ojt-line)] bg-[var(--ojt-surface)] py-1 sm:max-h-56">
                    {filteredTaskCompanies.map(company=><button key={company.key} type="button" role="option"
                      aria-selected={String(company.id ?? '') === taskCompanyId}
                      aria-label={`${company.name}${company.isPriorityPartner ? ' · Đối tác ưu tiên' : ''} · Còn ${company.availableSlots} slot`}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--ojt-muted)] hover:bg-[var(--enterprise-warm)]"
                      onClick={() => { setTaskCompanyId(String(company.id ?? '')); setTaskCompanyDropdownOpen(false); }}>
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{company.name}</span>
                      {company.isPriorityPartner && <Star size={15} className="shrink-0 text-[var(--qhdn-page-priority)]" aria-hidden="true" />}
                      <span className="shrink-0 text-xs text-[var(--ojt-muted)]">Còn {company.availableSlots} slot</span>
                    </button>)}
                  </div>}
                </div>
              </Field>
            </div>
            {checkingPositions && <p role="status" className="text-sm text-[var(--ojt-muted)]">Đang kiểm tra vị trí tiếp nhận trong kỳ OJT này…</p>}
            {legacyCheck?.error && <Notice>Không tải được trạng thái vị trí tiếp nhận. {legacyCheck.error}</Notice>}
            {!checkingPositions && !legacyCheck?.error && !taskCompanies.length && <p className="text-sm text-[var(--ojt-warning)]">Không có doanh nghiệp nào có vị trí tiếp nhận trong kỳ OJT này.</p>}
            {!checkingPositions && taskCompanies.length > 0 && !filteredTaskCompanies.length && <p className="text-sm text-[var(--ojt-warning)]">Không có doanh nghiệp phù hợp với loại đã chọn.</p>}
          </> : <SingleCoordinationDestination companies={taskBoard?.companies ?? []} positions={taskBoard?.positions ?? []}
            positionId={taskPositionId} onPositionChange={setTaskPositionId} />}
        </>
        <Field label="Lý do điều phối"><textarea name="reason" defaultValue="Điều phối sinh viên theo nguyện vọng đăng ký và vị trí phù hợp với chuyên ngành đào tạo." className={workflowInput} required maxLength={2000} rows={3} /></Field>
        </fieldset>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 sm:flex sm:flex-wrap sm:justify-end">
          {!task.bulk && !busy && <p className="col-span-2 mr-auto text-xs text-[var(--ojt-muted)]">Sau khi gửi, hồ sơ sẽ chờ doanh nghiệp xác nhận.</p>}
          {busy && <p role="status" className="col-span-2 mr-auto text-sm text-[var(--ojt-muted)]">{completed ? `Đã xử lý ${completed}/${task.students.length} hồ sơ.` : 'Đang kiểm tra và gửi hồ sơ…'}</p>}
          <button type="button" className={workflowSecondary} disabled={busy} onClick={() => setTask(null)}>Đóng</button>
          <button className={workflowPrimary} disabled={busy || (task.bulk ? checkingPositions || !taskCompany : !taskPosition)}>
            {busy ? 'Đang điều phối…' : task.bulk ? `Xác nhận điều phối (${task.students.length})` : 'Xác nhận điều phối'}
          </button>
        </div>
      </form>
    </WorkflowModal>}
  </div>;
}
