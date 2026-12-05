import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRightLeft, Eye, CircleX, BadgeCheck, Clock3, UserRound, Target, Users, BriefcaseBusiness, TriangleAlert, ChevronDown, Star } from 'lucide-react';
import { submitQhdnCoordination } from '@/services/qhdnService';
import { PageBanner } from '@/components/common/PageBanner';
import { WorkflowModal, workflowInput, workflowPrimary, workflowSecondary } from '@/components/qhdn/StudentWorkflowUi';
import { Field, Notice, Pager, errorMessage } from '@/components/qhdn/QhdnUi';
import { StudentProfileModal } from '@/components/qhdn/StudentProfileModal';
import { isQhdnPlacement, placementStatus, placementStatuses, placementStatusLabels, placementStatusColors, type PlacementStatus } from '@/utils/qhdn/qhdnPlacement';
import { canSelectForCoordination, coordinateBatch, coordinationStudentKey } from '@/utils/qhdn/qhdnCoordination';
import { notifyQhdn } from '@/utils/qhdn/qhdnToast';
import { summarizePlacementCompanies, type CompanySummary } from '@/utils/qhdn/qhdnCompanySummary';
import { paginateItems, selectPage } from '@/utils/qhdn/qhdnPagination';
import { useQhdnCoordinationBoard, type CoordinationStudent as Student } from '@/hooks/qhdn/useQhdnCoordinationBoard';

type SemesterStatusFilter = 'ALL' | 'ACTIVE' | 'CLOSED';
type SlotFilter = 'ALL' | 'AVAILABLE' | 'FULL';
type CompanyTypeFilter = 'ALL' | 'PRIORITY' | 'STANDARD';
function filterCompanyType(companies: readonly CompanySummary[], filter: CompanyTypeFilter) {
  if (filter === 'ALL') return companies;
  return companies.filter(company => company.isPriorityPartner === (filter === 'PRIORITY'));
}

const canSelectForBulkCoordination = (student: Student) => student.bulkCoordinationBlockedReason === null;
const cell = 'px-4 py-4 align-middle';
const filterInput = workflowInput + ' h-11 min-w-0 truncate';
const compactAction = 'inline-flex size-9 shrink-0 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-50';

const statusIcons = { REJECTED: CircleX, ACCEPTED: BadgeCheck, WAITING_RESPONSE: Clock3, NOT_APPLIED: UserRound };
const coordinationTabs = [
  ['students', 'Danh sách điều phối'],
  ['companies', 'Chỉ tiêu và thực nhận'],
] as const;
type CoordinationTab = typeof coordinationTabs[number][0];

export default function QhdnOjtCoordination() {
  const [tab, setTab] = useState<CoordinationTab>('students');
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const [search, setSearch] = useState(''), [filter, setFilter] = useState<PlacementStatus | 'ALL'>('ALL'), [busy, setBusy] = useState(false);
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [semesterStatusFilter, setSemesterStatusFilter] = useState<SemesterStatusFilter>('ACTIVE');
  const [followUpOnly, setFollowUpOnly] = useState(false);
  const [page, setPage] = useState(1), [limit, setLimit] = useState(10);
  const [companyPage, setCompanyPage] = useState(1), [companyLimit, setCompanyLimit] = useState(10);
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('ALL');
  const [taskCompanyTypeFilter, setTaskCompanyTypeFilter] = useState<CompanyTypeFilter>('ALL');
  const [taskCompanyId, setTaskCompanyId] = useState('');
  const [taskCompanyDropdownOpen, setTaskCompanyDropdownOpen] = useState(false);
  const [task, setTask] = useState<{ students: Student[];bulk:boolean } | null>(null);
  const [detail, setDetail] = useState<Student | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchErrors, setBatchErrors] = useState<string[]>([]);
  const [completed, setCompleted] = useState(0);
  // Khi chọn một kỳ cụ thể, giới hạn yêu cầu tại API. Bộ lọc trạng thái vẫn áp dụng trên danh sách đã tải.
  const semesterId = semesterFilter === 'ALL' ? undefined : Number(semesterFilter);
  const {
    data, semesters: semesterCatalog, loading, complete, error: boardError, reload: refresh,
  } = useQhdnCoordinationBoard(semesterId, busy);
  const semesters = useMemo(() => new Map(semesterCatalog?.map(semester => [semester.id, semester])), [semesterCatalog]);
  const boards = useMemo(() => new Map(data?.semesterBoards.map(board => [board.ojtSemesterId, board])), [data?.semesterBoards]);
  const studentsByKey = useMemo(() => new Map(data?.items.map(student => [coordinationStudentKey(student), student])), [data?.items]);

  // Tổng hợp mỗi kỳ một lần để bảng chỉ tiêu và hộp điều phối dùng chung số liệu.
  const companiesBySemester = useMemo(() => new Map(Array.from(boards, ([id, board]) =>
    [id, summarizePlacementCompanies(board)] as const,
  )), [boards]);
  const companies = useMemo(() => {
    if (!complete) return [];
    return Array.from(companiesBySemester).flatMap(([id, list]) => {
      const semester = semesters.get(id);
      if (semesterStatusFilter !== 'ALL' && semester?.status !== semesterStatusFilter) return [];
      return list.map(company => ({
        ...company,
        key: `${id}:${company.key}`,
        name: `${company.name} · ${semester?.name ?? `Kỳ OJT #${id}`}`,
        overCapacity: Math.max(0, company.actualCount - company.capacity),
      }));
    });
  }, [complete, companiesBySemester, semesters, semesterStatusFilter]);
  const companyTotals = useMemo(() => companies.reduce((totals, company) => ({
    capacity: totals.capacity + company.capacity,
    actualCount: totals.actualCount + company.actualCount,
    availableSlots: totals.availableSlots + company.availableSlots,
    overCapacity: totals.overCapacity + company.overCapacity,
  }), { capacity: 0, actualCount: 0, availableSlots: 0, overCapacity: 0 }), [companies]);

  const taskSemesterId = task?.students[0]?.ojtSemesterId ?? null;
  const taskBoard = taskSemesterId === null ? undefined : boards.get(taskSemesterId);
  const taskCompanies = taskSemesterId === null ? [] : companiesBySemester.get(taskSemesterId) ?? [];
  const filteredTaskCompanies = filterCompanyType(taskCompanies, taskCompanyTypeFilter);
  const currentTaskCompany = taskCompanies.find(company => String(company.id) === taskCompanyId);

  useEffect(() => { setSelectedIds(new Set()); }, [search, filter, followUpOnly, semesterFilter, semesterStatusFilter]);
  useEffect(() => { setPage(1); }, [search, filter, followUpOnly, semesterFilter, semesterStatusFilter, limit]);
  useEffect(() => { setCompanyPage(1); }, [semesterFilter, semesterStatusFilter, slotFilter, companyLimit]);
  useEffect(() => {
    if (!complete) return;
    setSelectedIds(previous => {
      const ids = [...previous].filter(id => {
        const student = studentsByKey.get(id);
        return student && canSelectForBulkCoordination(student);
      });
      return ids.length === previous.size ? previous : new Set(ids);
    });
  }, [complete, studentsByKey]);

  // Xác nhận điều phối và giữ lại đúng các hồ sơ thất bại để gửi lại.
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!task || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    setBatchErrors([]);
    setCompleted(0);
    const form = new FormData(event.currentTarget);
    try {
      const semesterId = task.students[0]?.ojtSemesterId;
      if (!semesterId || task.students.some(student => student.ojtSemesterId !== semesterId)) {
        throw new Error('Chỉ điều phối các sinh viên có cùng kỳ OJT.');
      }
      const reason = String(form.get('reason') ?? '').trim();
      const companyId = Number(form.get('companyId'));
      const positionId = Number(form.get('positionId'));
      if (task.bulk && !taskCompanies.some(company => company.id === companyId)) {
        throw new Error('Chọn doanh nghiệp tiếp nhận hồ sơ.');
      }
      if (!task.bulk && !positionId) throw new Error('Chọn vị trí tiếp nhận sinh viên.');

      const destination = task.bulk ? { companyId } : { positionId };
      const result = await coordinateBatch(
        task.students,
        student => submitQhdnCoordination(student.id, semesterId, destination, reason),
        setCompleted,
      );
      const succeeded = new Set(result.succeeded.map(coordinationStudentKey));
      setSelectedIds(previous => new Set([...previous].filter(id => !succeeded.has(id))));
      const sentCount = result.succeeded.length;
      const failedCount = result.failed.length;
      refresh();

      if (failedCount) {
        if (sentCount) {
          notifyQhdn(`Đã gửi ${sentCount} hồ sơ đến doanh nghiệp. ${failedCount} hồ sơ chưa gửi được.`, 'warning');
        } else {
          notifyQhdn(`Không gửi được ${failedCount} hồ sơ điều phối. Xem lỗi từng hồ sơ để thử lại.`, 'error');
        }
        setBatchErrors(result.failed.map(({ student, error }) => `${student.fullName} (${student.studentCode}): ${errorMessage(error)}`));
        setTask({ students: result.failed.map(item => item.student), bulk: task.bulk });
        return;
      }
      notifyQhdn(`Đã điều phối ${sentCount} sinh viên. Hồ sơ đang chờ doanh nghiệp phản hồi.`);
      setTask(null);
    } catch (e) { setError(errorMessage(e)); }
    finally { submitting.current = false; setBusy(false); }
  };
  const availableSemesters = useMemo(() => (semesterCatalog ?? []).filter(semester =>
    semesterStatusFilter === 'ALL' || semester.status === semesterStatusFilter,
  ), [semesterCatalog, semesterStatusFilter]);

  // Tính trạng thái và số liệu một lần trên phạm vi kỳ, rồi mới lọc bảng theo từ khóa.
  const studentSummary = useMemo(() => {
    const rows = [];
    const counts: Record<PlacementStatus, number> = { ACCEPTED: 0, WAITING_RESPONSE: 0, NOT_APPLIED: 0, REJECTED: 0 };
    let followUp = 0;
    for (const student of data?.items ?? []) {
      if (semesterStatusFilter !== 'ALL' && student.semesterStatus !== semesterStatusFilter) continue;
      const status = placementStatus(student);
      counts[status]++;
      if (student.needsFollowUp) followUp++;
      rows.push({ student, status });
    }
    return { rows, counts, followUp };
  }, [data?.items, semesterStatusFilter]);
  const students = useMemo(() => {
    const query = search.toLowerCase();
    return studentSummary.rows.filter(({ student, status }) =>
      (!followUpOnly || student.needsFollowUp) &&
      (filter === 'ALL' || status === filter) &&
      (!query || `${student.studentCode} ${student.fullName}`.toLowerCase().includes(query)),
    ).map(({ student }) => student);
  }, [studentSummary.rows, followUpOnly, filter, search]);
  const selectable = useMemo(() => students.filter(canSelectForBulkCoordination), [students]);
  const selected = useMemo(() => selectable.filter(student => selectedIds.has(coordinationStudentKey(student))), [selectable, selectedIds]);
  const paged = paginateItems(students, page, limit);
  const filteredCompanies = useMemo(() => companies.filter(company =>
    slotFilter === 'ALL' || (slotFilter === 'AVAILABLE' ? company.availableSlots > 0 : company.availableSlots === 0),
  ), [companies, slotFilter]);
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
    if (bulk) {
      const id = students[0]?.ojtSemesterId;
      const companies = id == null ? [] : companiesBySemester.get(id) ?? [];
      setTaskCompanyTypeFilter('ALL');
      setTaskCompanyId(String(companies.find(company => company.id)?.id ?? ''));
      setTaskCompanyDropdownOpen(false);
    }
    setTask({ students,bulk });
  };
  const summaryCards = tab === 'students'
    ? placementStatuses.map(status => ({
      Icon: statusIcons[status],
      label: placementStatusLabels[status],
      count: studentSummary.counts[status],
      tone: placementStatusColors[status],
    }))
    : [
      { Icon: Target, label: 'Tổng chỉ tiêu', count: companyTotals.capacity, tone: 'border-orange-200 bg-orange-50 text-orange-700' },
      { Icon: Users, label: 'Sinh viên thực nhận', count: companyTotals.actualCount, tone: 'border-blue-200 bg-blue-50 text-blue-700' },
      { Icon: BriefcaseBusiness, label: 'Slot còn lại', count: companyTotals.availableSlots, tone: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
      { Icon: TriangleAlert, label: 'Sinh viên vượt chỉ tiêu', count: companyTotals.overCapacity, tone: 'border-rose-200 bg-rose-50 text-rose-700' },
    ];

  return <div className="space-y-5 pb-10">
    <PageBanner variant="qhdn" title="Điều phối sinh viên và quản lý thực nhận" description="Theo dõi hồ sơ và phản hồi doanh nghiệp theo từng kỳ OJT; điều phối sinh viên có kết quả xét OJT hợp lệ." badge="Phòng QHDN" />
    {boardError && <div className="space-y-2"><Notice>{boardError}</Notice><button type="button" className={workflowSecondary} onClick={refresh}>Tải lại danh sách</button></div>}
    {error && <Notice>{error}</Notice>}
    <section aria-label={tab === 'students' ? 'Thống kê trạng thái điều phối' : 'Thống kê chỉ tiêu và thực nhận'}
      className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {summaryCards.map(({ Icon, label, count, tone }) => (
        <div key={label} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className={'flex size-10 items-center justify-center rounded-xl border ' + tone}><Icon size={20} aria-hidden="true" /></span>
          <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-slate-900">{complete ? count.toLocaleString('vi-VN') : '—'}</p>
          <p className="mt-1 text-sm font-medium leading-5 text-slate-600">{label}</p>
        </div>
      ))}
    </section>
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div role="tablist" aria-label="Nội dung điều phối OJT" className="flex flex-wrap gap-x-5 border-b border-slate-200 px-4 sm:px-5">
        {coordinationTabs.map(([id, label]) => (
          <button key={id} id={`coordination-tab-${id}`} type="button" role="tab"
            aria-selected={tab === id} aria-controls={`coordination-panel-${id}`} tabIndex={tab === id ? 0 : -1}
            className={`border-b-2 px-1 py-3 text-sm font-semibold transition focus-visible:outline-orange-500 ${tab === id
              ? 'border-orange-600 text-orange-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'}`}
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
        className={`grid min-w-0 grid-cols-1 items-end gap-3 border-b border-slate-100 p-4 sm:px-5 ${tab === 'students' ? 'sm:grid-cols-2 lg:grid-cols-5' : 'sm:grid-cols-3'}`}>
        {tab === 'students' && (
          <div className="min-w-0 lg:col-span-2">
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
      {tab === 'students' && <>
      <p className="border-b border-slate-100 px-5 py-3 text-xs text-slate-500">Trước hạn kết thúc đợt 1, chỉ chọn hồ sơ đã bị từ chối. Sau hạn, có thể chọn thêm sinh viên chưa ứng tuyển hoặc hồ sơ doanh nghiệp chưa chốt kết quả. Chỉ chọn sinh viên đủ điều kiện trong cùng kỳ OJT đang mở.</p>
      <label className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 text-sm text-slate-600"><input type="checkbox" disabled={busy} checked={followUpOnly} onChange={e => setFollowUpOnly(e.target.checked)} />Chỉ hồ sơ doanh nghiệp quá hạn phản hồi ({complete ? studentSummary.followUp : '—'})</label>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-orange-50/50 px-5 py-3">
        <p className="text-sm text-slate-600" aria-live="polite">Đã chọn <strong className="text-orange-700">{selected.length}</strong> sinh viên <span className="text-slate-500">· {complete ? selectable.length : '—'} hồ sơ có thể điều phối hàng loạt</span></p>
        <div className="flex flex-wrap gap-2">
          {selected.length > 0 && <button type="button" className={workflowSecondary} disabled={busy} onClick={() => setSelectedIds(new Set())}>Bỏ chọn</button>}
          <button type="button" className={workflowPrimary} disabled={!selected.length || busy || !complete} onClick={() => openCoordination(selected,true)}><ArrowRightLeft size={16} className="shrink-0" aria-hidden="true" />Điều phối hàng loạt{selected.length > 0 && ` (${selected.length})`}</button>
        </div>
      </div>
      {!complete && data && !boardError && <p role="status" className="border-b border-slate-100 px-5 py-3 text-sm text-slate-600">Đang tải thêm hồ sơ để hoàn tất bộ lọc và số liệu.</p>}
      {loading ? <p className="p-8 text-center text-slate-500">Đang tải danh sách…</p> : !students.length ?
        <p className="p-8 text-center text-slate-500">{!data || boardError && !complete ? 'Chưa tải được danh sách hồ sơ.' : !complete ? 'Chưa thấy hồ sơ phù hợp trong phần đã tải.' : studentSummary.rows.length
          ? 'Không có hồ sơ sinh viên phù hợp với bộ lọc.'
          : 'Chưa có hồ sơ điều phối trong các kỳ đã chọn.'}</p> :
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] table-fixed text-left text-sm">
            <colgroup><col className="w-12" /><col className="w-16" /><col className="w-[22%]" /><col className="w-[18%]" /><col /><col className="w-[220px]" /><col className="w-[192px]" /></colgroup>
            <thead className="bg-slate-50 text-xs text-slate-500"><tr>
              <th scope="col" className="px-4 py-4 text-center"><input type="checkbox" className="size-4 accent-orange-600" aria-label="Chọn tất cả hồ sơ đủ điều kiện điều phối hàng loạt trên trang này" disabled={!pageSelectable.length || busy} checked={allSelected}
                ref={element => { if (element) element.indeterminate = pageSelectedCount > 0 && !allSelected; }}
                onChange={e => { const checked = e.target.checked; setSelectedIds(previous => selectPage(previous, pageSelectable.map(coordinationStudentKey), checked)); }} /></th>
              {['STT', 'Sinh viên', 'Chuyên ngành', 'Doanh nghiệp / Vị trí', 'Trạng thái', 'Thao tác'].map((label, index) =>
                <th scope="col" key={label} className={'px-4 py-4 font-semibold ' + (index === 0 || index === 4 ? 'text-center' : index === 5 ? 'text-right' : '')}>{label}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {paged.items.map((student, index) => {
                const status = placementStatus(student);
                const canCoordinate = canSelectForCoordination(student);
                const canSelectInBulk = canSelectForBulkCoordination(student);
                const isSelected = canSelectInBulk && selectedIds.has(coordinationStudentKey(student));
                const bulkSelectionHint = student.bulkCoordinationBlockedReason
                  ?? (canSelectInBulk ? 'Chọn hồ sơ để điều phối hàng loạt' : 'Chưa xác định điều kiện điều phối hàng loạt');
                return <tr key={coordinationStudentKey(student)} className={isSelected ? 'bg-orange-50/60 hover:bg-orange-50' : 'hover:bg-slate-50/60'}>
                  <td className="px-4 py-4 text-center"><input type="checkbox" className="size-4 accent-orange-600" aria-label={'Chọn điều phối ' + student.fullName + ' ' + student.studentCode}
                    title={bulkSelectionHint} disabled={!canSelectInBulk || busy || (selectedSemesterId !== null && student.ojtSemesterId !== selectedSemesterId)} checked={isSelected}
                    onChange={e => { const checked = e.target.checked; setSelectedIds(previous => { const next = new Set(previous); if (checked) { for (const id of [...next]) { const existing = studentsByKey.get(id); if (existing?.ojtSemesterId !== student.ojtSemesterId) next.delete(id); } next.add(coordinationStudentKey(student)); } else next.delete(coordinationStudentKey(student)); return next; }); }} /></td>
                  <td className={cell + ' text-center tabular-nums text-slate-500'}>{paged.offset + index + 1}</td>
                  <td className={cell}><p className="font-semibold text-slate-800">{student.fullName}</p><p className="mt-1 text-xs text-slate-500">{student.studentCode}</p><p className="mt-1 text-xs text-orange-700">{student.semesterName ?? 'Chưa xác định kỳ OJT'}</p></td>
                  <td className={cell + ' break-words'}>{student.majorName || '—'}</td>
                  <td className={cell}><p className="break-words text-slate-700">{student.companyName || 'Chưa có doanh nghiệp'}</p><p className="mt-1 break-words text-xs text-slate-500">{student.positionTitle}</p></td>
                  <td className={cell + ' text-center'}>
                    <span className={'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ' + placementStatusColors[status]}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />{placementStatusLabels[status]}
                    </span>
                    {isQhdnPlacement(student, status) && <p className="mt-1 text-[10px] text-slate-500/90">QHDN điều phối</p>}
                    {student.receivedAt && <p className="mt-2 text-xs text-slate-500">{new Date(student.receivedAt).toLocaleString('vi-VN')}</p>}
                    {student.needsFollowUp && <p className="mt-2 text-xs font-medium text-red-600">Doanh nghiệp quá hạn phản hồi · Cần QHDN theo dõi điều phối</p>}
                  </td>
                  <td className={cell + ' text-right'}>
                    <div className="flex items-center justify-end gap-1.5">
                    {status !== 'ACCEPTED' &&
                      <button className={compactAction + ' border-slate-200 bg-white text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600'} disabled={!canCoordinate || busy}
                        aria-label={'Điều phối ' + student.fullName} title={student.coordinationBlockedReason || 'Điều phối sinh viên đến doanh nghiệp'}
                        onClick={() => openCoordination([student])}><ArrowRightLeft size={16} className="shrink-0" aria-hidden="true" /></button>}
                    <button type="button" aria-label={'Xem hồ sơ ' + student.fullName} title="Xem hồ sơ sinh viên và CV"
                      disabled={!student.ojtSemesterId}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => setDetail(student)}><Eye size={16} /></button>
                    </div>
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>}
      {complete && <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4">
        <Pager page={paged.page} total={students.length} limit={limit} busy={busy} onChange={setPage} onLimitChange={setLimit} />
      </div>}
      </>}
    </section>
    <section id="coordination-panel-companies" role="tabpanel" aria-labelledby="coordination-tab-companies" hidden={tab !== 'companies'}>
      {tab === 'companies' && <>
      <div className="p-5"><h2 className="font-bold text-slate-800">Chỉ tiêu và số lượng thực nhận</h2><p className="mt-1 text-sm text-slate-500">Số thực nhận tính sinh viên doanh nghiệp đã nhận hoặc đã có phân công, mỗi sinh viên một lần. Số này có thể thấp hơn, bằng hoặc vượt chỉ tiêu; chỉ tiêu ban đầu được giữ nguyên.</p></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[740px] text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500"><tr>{['STT', 'Doanh nghiệp', 'Chỉ tiêu', 'Sinh viên thực nhận', 'Slot còn lại', 'Vượt chỉ tiêu'].map((label, index) => <th scope="col" key={label} className={'px-4 py-3 font-semibold ' + (index === 0 ? 'w-16 text-center' : index > 1 ? 'text-center' : '')}>{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{pagedCompanies.items.map((company, index) => <tr key={company.key}>
          <td className={cell + ' text-center tabular-nums text-slate-500'}>{pagedCompanies.offset + index + 1}</td>
          <td className={cell + ' font-medium text-slate-700'}>{company.name}</td>
          <td className={cell + ' text-center tabular-nums'}>{company.capacity}</td>
          <td className={cell + ' text-center tabular-nums'}>{company.actualCount}</td>
          <td className={cell + ' text-center font-semibold tabular-nums ' + (company.availableSlots > 0 ? 'text-emerald-700' : 'text-slate-500')}>{company.availableSlots}</td>
          <td className={cell + ' text-center tabular-nums'}>{company.overCapacity}</td>
        </tr>)}</tbody>
      </table></div>
      {!companies.length && <p className="p-6 text-center text-sm text-slate-500">{boardError ? 'Không tải được dữ liệu.' : !complete ? 'Đang tải chỉ tiêu và số lượng thực nhận…' : 'Chưa có doanh nghiệp tiếp nhận trong các kỳ OJT này.'}</p>}
      {companies.length > 0 && !filteredCompanies.length && <p className="p-6 text-center text-sm text-slate-500">Không có doanh nghiệp phù hợp với bộ lọc slot.</p>}
      {complete && <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4">
        <Pager page={pagedCompanies.page} total={filteredCompanies.length} limit={companyLimit} busy={busy} onChange={setCompanyPage} onLimitChange={setCompanyLimit} />
      </div>}
      </>}
    </section>
    </div>
    {detail?.ojtSemesterId && <StudentProfileModal key={detail.id + ':' + detail.ojtSemesterId} studentId={detail.id} ojtSemesterId={detail.ojtSemesterId} fullName={detail.fullName} history={detail.history} onClose={() => setDetail(null)} />}
    {task && <WorkflowModal wide title={task.bulk ? `Điều phối hàng loạt ${task.students.length} sinh viên` : 'Điều phối sinh viên đến doanh nghiệp'} busy={busy} onClose={() => setTask(null)}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Notice>{error}</Notice>}
        {batchErrors.length > 0 && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><p className="font-semibold">Có {batchErrors.length} hồ sơ chưa gửi được. Có thể gửi lại các hồ sơ này.</p><ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5">{batchErrors.map(item => <li key={item}>{item}</li>)}</ul></div>}
        <div><p className="font-semibold text-slate-800">Danh sách điều phối ({task.students.length} sinh viên)</p><ul className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{task.students.map(student => <li key={student.id}>{student.fullName} · {student.studentCode}</li>)}</ul></div>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
        <>
          <Notice>Hồ sơ điều phối được gửi ở trạng thái chờ phản hồi. Doanh nghiệp sẽ xác nhận việc tiếp nhận sinh viên.</Notice>
          {task.bulk?<>
            <p className="text-sm text-slate-500">Doanh nghiệp và lý do được áp dụng cho tất cả sinh viên đã chọn. Lượt gửi mới sẽ thay thế hồ sơ đang chờ trước đó. Có thể điều phối vượt chỉ tiêu, số thực nhận cập nhật khi doanh nghiệp đồng ý nhận.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Loại doanh nghiệp"><select className={workflowInput} value={taskCompanyTypeFilter} onChange={event => {
                const nextFilter = event.target.value as CompanyTypeFilter;
                const nextCompanies = filterCompanyType(taskCompanies, nextFilter);
                setTaskCompanyTypeFilter(nextFilter);
                if (!nextCompanies.some(company => String(company.id ?? '') === taskCompanyId))
                  setTaskCompanyId(String(nextCompanies.find(company => company.id)?.id ?? ''));
              }}>
                <option value="ALL">Tất cả loại doanh nghiệp</option>
                <option value="PRIORITY">Đối tác ưu tiên</option>
                <option value="STANDARD">Tiêu chuẩn</option>
              </select></Field>
              <Field label={'Doanh nghiệp nhận hồ sơ · ' + (task.students[0].semesterName ?? 'Kỳ OJT')}>
                <div className="relative">
                  <input type="hidden" name="companyId" value={taskCompanyId} />
                  <button type="button" className={workflowInput + ' flex items-center justify-between gap-2 text-left'}
                    aria-haspopup="listbox" aria-expanded={taskCompanyDropdownOpen} aria-label="Chọn doanh nghiệp tiếp nhận"
                    onClick={() => setTaskCompanyDropdownOpen(open => !open)}
                    onKeyDown={event => { if (event.key === 'Escape') setTaskCompanyDropdownOpen(false); }}>
                    <span className="flex min-w-0 items-center gap-2 overflow-hidden">
                      <span className="truncate">{currentTaskCompany?.name ?? 'Chọn doanh nghiệp tiếp nhận'}</span>
                      {currentTaskCompany?.isPriorityPartner &&
                        <Star size={15} className="shrink-0 text-amber-300" aria-hidden="true" />}
                    </span>
                    <ChevronDown size={16} className="shrink-0 text-slate-500" aria-hidden="true" />
                  </button>
                  {taskCompanyDropdownOpen && <div role="listbox" aria-label="Doanh nghiệp tiếp nhận" className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                    {filteredTaskCompanies.map(company=><button key={company.key} type="button" role="option"
                      aria-selected={String(company.id ?? '') === taskCompanyId}
                      aria-label={`${company.name}${company.isPriorityPartner ? ' · Đối tác ưu tiên' : ''} · Còn ${company.availableSlots} slot`}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-orange-50"
                      onClick={() => { setTaskCompanyId(String(company.id ?? '')); setTaskCompanyDropdownOpen(false); }}>
                      <span className="min-w-0 flex-1 truncate">{company.name}</span>
                      {company.isPriorityPartner && <Star size={15} className="shrink-0 text-amber-300" aria-hidden="true" />}
                      <span className="shrink-0 text-xs text-slate-500">Còn {company.availableSlots} slot</span>
                    </button>)}
                  </div>}
                </div>
              </Field>
            </div>
            {!taskCompanies.length&&<p className="text-sm text-amber-700">Chưa có doanh nghiệp tiếp nhận cho kỳ OJT này.</p>}
            {taskCompanies.length>0&&!filteredTaskCompanies.length&&<p className="text-sm text-amber-700">Không có doanh nghiệp phù hợp với loại đã chọn.</p>}
            {taskCompanies.length>0&&!taskCompanies.some(company=>company.id)&&<p className="text-sm text-amber-700">Chưa thể xác định doanh nghiệp tiếp nhận. Vui lòng liên hệ quản trị viên.</p>}
          </>:<>
            <Field label={'Doanh nghiệp và vị trí · ' + (task.students[0].semesterName ?? 'Kỳ OJT')}><select name="positionId" className={workflowInput} required defaultValue={String(taskBoard?.positions[0]?.id??'')}><option value="" disabled>Chọn doanh nghiệp / vị trí</option>{taskBoard?.positions.map(position => <option key={position.id} value={position.id}>{position.companyName} — {position.title} · Chỉ tiêu {position.capacity ?? 0}, thực nhận {position.actualCount}</option>)}</select></Field>
          </>}
        </>
        <Field label="Lý do điều phối"><textarea name="reason" defaultValue="Điều phối sinh viên theo nguyện vọng đăng ký và vị trí phù hợp với chuyên ngành đào tạo." className={workflowInput} required maxLength={2000} rows={3} /></Field>
        </fieldset>
        <div className="flex justify-end gap-3"><button type="button" className={workflowSecondary} disabled={busy} onClick={() => setTask(null)}>Đóng</button><button className={workflowPrimary} disabled={busy}>{busy ? `Đang điều phối ${completed}/${task.students.length}…` : `Xác nhận điều phối (${task.students.length})`}</button></div>
      </form>
    </WorkflowModal>}
  </div>;
}
