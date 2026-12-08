import { useEffect, useMemo, useRef, useState } from 'react';
import { History, Pencil, Plus, RefreshCw, X } from 'lucide-react';
import { PageBanner } from '@/components/common/PageBanner';
import { EducationNotice, EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';
import { AcademicBlockDates } from '@/components/education/AcademicBlockDates';
import { AcademicCalendarEditor } from '@/components/education/AcademicCalendarEditor';
import { EducationDialogPortal } from '@/components/education/EducationDialogPortal';
import { educationDialogBackdropClass, educationDialogPanelClass, educationDialogHeaderClass, educationDialogBodyClass, educationDialogFooterClass, educationDialogCloseClass, educationDialogTitleClass, educationFormSectionClass, educationLabelClass, educationFormErrorClass, educationFormHintClass } from '@/components/education/EducationFormUi';
import { educationPanelBodyClass, educationFilterClass, educationInputClass, educationPanelClass, educationPrimaryButtonClass, educationSecondaryButtonClass, educationSectionHeaderClass } from '@/components/education/EducationWorkspaceUi';
import { useEducationAcademicCalendar } from '@/hooks/education/useEducationAcademicCalendar';
import { CALENDAR_TERMS, blockDateError, currentCalendarDate, defaultSemesters, formatCalendarDate, semesterDraft, semesterState, suggestedBlockDates, TERM_LABEL } from '@/utils/education/academicCalendar';
import type { AcademicPeriod, SemesterDates } from '@/types/education/academic.types';

const stateLabel = { UPCOMING: 'Sắp diễn ra', NOT_STARTED: 'Chưa diễn ra', CURRENT: 'Đang diễn ra', PAST: 'Đã kết thúc' };
const stateClass = { UPCOMING: 'bg-blue-50 text-blue-700', NOT_STARTED: 'bg-slate-50 text-slate-500', CURRENT: 'bg-green-50 text-green-700', PAST: 'bg-slate-100 text-slate-600' };
function SemesterBlocks({ semester, configured }: { semester: AcademicPeriod; configured?: AcademicPeriod }) {
  const calendar = semester.blockCalendar;
  const savedBlock10 = semester.block10StartDate && semester.block10EndDate
    ? { startDate: semester.block10StartDate, endDate: semester.block10EndDate } : null;
  const main = savedBlock10 ?? calendar?.mainSemester;
  const blocks = [
    { label: 'Block 10', range: main, saved: !!savedBlock10 },
    { label: 'Block 3', range: configured ?? calendar?.block, saved: !!configured },
  ];
  return <div className="mt-4 border-l-2 border-orange-200 pl-3">
    <dl className="grid gap-3 sm:grid-cols-2">
      {blocks.map(({ label, range, saved }) => <div key={label} className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-3 text-xs leading-5">
        <dt className="font-semibold text-slate-800">{label}{range && <span className="ml-1 font-normal text-slate-500">{saved ? '· Đã lưu' : '· Xem trước'}</span>}</dt>
        <dd className="mt-1 text-slate-600">{range ? `${formatCalendarDate(range.startDate)} – ${formatCalendarDate(range.endDate)}` : 'Chưa có lịch'}</dd>
      </div>)}
    </dl>
    {!calendar && (!savedBlock10 || !configured) && <p className="mt-2 text-xs text-slate-600">Kỳ này chưa có đủ ngày để hiển thị lịch xem trước của các block.</p>}
  </div>;
}

const EducationAcademicYear: React.FC = () => {
  const model = useEducationAcademicCalendar();
  const [startYear, setStartYear] = useState(() => currentCalendarDate().slice(0, 4));
  const [creating, setCreating] = useState(false);
  const [createBlock10, setCreateBlock10] = useState<SemesterDates[]>([]);
  const [createBlocks, setCreateBlocks] = useState<SemesterDates[]>([]);
  const [editing, setEditing] = useState(false);
  const initializedYear = useRef(false);
  const [historyYear, setHistoryYear] = useState('');
  const [historyState, setHistoryState] = useState('ALL');
  const [search, setSearch] = useState('');
  const year = Number(startYear);
  const validYear = /^\d{4}$/.test(startYear) && year >= 1900 && year < 2200;
  const yearCode = validYear ? `${year}-${year + 1}` : '';
  const exists = model.years.some(item => item.yearCode === yearCode);
  const editableYears = model.years.filter(item => {
    const year = Number(item.yearCode.slice(0, 4));
    const codes = new Set(model.periods
      .filter(period => period.kind === 'SEMESTER' && period.academicYearId === item.id)
      .map(period => period.periodCode));
    return CALENDAR_TERMS.every(term => codes.has(`${term}${year}`));
  });
  const defaults = validYear ? defaultSemesters(year) : [];
  const blockErrors = defaults.map((semester, index) => {
    const main = createBlock10[index], block = createBlocks[index];
    return blockDateError(main, semester, 'Block 10') || blockDateError(block, semester)
      || (main.endDate >= block.startDate ? 'Block 3 phải bắt đầu sau ngày kết thúc Block 10.' : '');
  });
  const createConflict = defaults.some(semester => model.periods.some(period =>
    period.kind === 'SEMESTER' && period.startDate <= semester.endDate && period.endDate >= semester.startDate));
  const createHasErrors = createConflict || blockErrors.some(Boolean);
  const selectedCalendar = exists && model.calendar?.year.yearCode === yearCode ? model.calendar : null;
  const draft = selectedCalendar ? semesterDraft(selectedCalendar) : null;
  const today = currentCalendarDate();
  useEffect(() => {
    if (!model.loading && !initializedYear.current) {
      initializedYear.current = true;
      const selected = model.years.find(item => String(item.id) === model.selectedId);
      if (selected) setStartYear(selected.yearCode.slice(0, 4));
    }
  }, [model.loading, model.selectedId, model.years]);
  const beginCreate = () => {
    const starts = model.years.map(item => Number(item.yearCode.slice(0, 4))).filter(Number.isFinite);
    let nextYear = Math.max(Number(currentCalendarDate().slice(0, 4)), ...(starts.length ? starts.map(value => value + 1) : []));
    while (model.years.some(item => item.yearCode === `${nextYear}-${nextYear + 1}`)) nextYear++;
    const semesters = defaultSemesters(nextYear);
    setStartYear(String(nextYear));
    setCreateBlocks(semesters.map(semester => suggestedBlockDates(semester).block3));
    setCreateBlock10(semesters.map(semester => suggestedBlockDates(semester).block10));
    setCreating(true);
  };
  useEffect(() => {
    if (!creating && !editing) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !model.busy) { setCreating(false); setEditing(false); }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [creating, editing, model.busy]);
  const yearNames = useMemo(() => new Map(model.years.map(item => [item.id, item.yearCode])), [model.years]);
  const yearStarts = useMemo(() => new Map(model.years.map(item => [item.id, item.startDate])), [model.years]);
  const nextSemesterId = useMemo(() => model.periods
    .filter(period => period.kind === 'SEMESTER' && period.startDate > today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id - b.id)[0]?.id,
  [model.periods, today]);
  const displayState = (period: { id: number; startDate: string; endDate: string }) => {
    const state = semesterState(period, today);
    return state === 'UPCOMING' && period.id !== nextSemesterId ? 'NOT_STARTED' : state;
  };
  const history = useMemo(() => model.periods.filter(period => period.kind === 'SEMESTER')
    .filter(period => !historyYear || String(period.academicYearId) === historyYear)
    .filter(period => historyState === 'ALL' || displayState(period) === historyState)
    .filter(period => `${period.periodCode} ${period.name} ${yearNames.get(period.academicYearId) ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (yearStarts.get(a.academicYearId) ?? a.startDate).localeCompare(yearStarts.get(b.academicYearId) ?? b.startDate)
      || a.startDate.localeCompare(b.startDate)
      || CALENDAR_TERMS.findIndex(term => a.periodCode.startsWith(term)) - CALENDAR_TERMS.findIndex(term => b.periodCode.startsWith(term))
      || a.id - b.id),
  [model.periods, historyYear, historyState, today, search, yearNames, yearStarts, nextSemesterId]);
  const historyByYear = new Map<number, AcademicPeriod[]>();
  for (const period of history) {
    const group = historyByYear.get(period.academicYearId) ?? [];
    group.push(period);
    historyByYear.set(period.academicYearId, group);
  }
  const configuredBlocks = new Map(model.periods.filter(period => period.kind === 'BLOCK3')
    .map(period => [period.parentPeriodId, period]));
  return <div className="space-y-6">
    <PageBanner variant="education" title="Quản lý năm học và học kỳ" description={null} badge="Phòng Đào tạo" />
    {model.error && !creating && !editing && <ErrorNotice message={model.error} />}
    {model.catalogError && <ErrorNotice message={`Không tải được danh mục: ${model.catalogError}`} />}

    <div className={educationPanelClass}>
    <section>
      <div className={`${educationSectionHeaderClass} flex flex-wrap items-center justify-between gap-4`}>
        <h2 className="flex items-center gap-3 text-left text-lg font-bold text-slate-900"><span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl border border-orange-100 bg-orange-50 text-orange-600"><History size={20} /></span>Danh sách học kỳ đã khởi tạo</h2>
        <div className="grid w-full grid-cols-[minmax(0,1fr)_44px] items-center gap-2 sm:ml-auto sm:flex sm:w-auto sm:flex-wrap">
          <button type="button" disabled={model.busy || model.loading || creating || editing || Boolean(model.catalogError)} onClick={beginCreate} className={`${educationPrimaryButtonClass} ${editableYears.length > 0 ? 'col-span-2 sm:col-auto' : ''}`}><Plus size={17} />Tạo mới</button>
          {editableYears.length > 0 && <button type="button" disabled={model.busy || model.calendarLoading || model.loading} onClick={() => {
            const selected = editableYears.find(item => String(item.id) === model.selectedId) ?? editableYears[0];
            setStartYear(selected.yearCode.slice(0, 4));
            model.setSelectedId(String(selected.id));
            setEditing(true);
          }} className={educationSecondaryButtonClass}><Pencil size={16} />Chỉnh sửa lịch học kỳ</button>}
          <button type="button" aria-label="Tải lại lịch năm học" disabled={model.busy || creating || editing} onClick={model.reload} className="col-start-2 inline-flex size-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-50 sm:col-auto"><RefreshCw size={17} /></button>
        </div>
      </div>
      <div className={`${educationPanelBodyClass} space-y-5 sm:space-y-6`}>
      {(model.loading || (exists && model.calendarLoading)) && <LoadingState compact title="Đang tải lịch học kỳ..." />}
      {exists && model.calendarError && <ErrorNotice message={model.calendarError} />}
      {!model.calendarLoading && selectedCalendar && !draft && <EducationNotice tone="warning">Lịch cũ chưa đủ ba học kỳ theo mẫu Spring → Summer → Fall nên chưa thể chỉnh sửa.</EducationNotice>}
      <div className={`${educationFilterClass} grid gap-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.4fr]`}>
        <label className="min-w-0 space-y-2 text-xs font-semibold text-slate-600"><span>Năm học</span><select aria-label="Lọc danh sách theo năm học" value={historyYear} onChange={e => setHistoryYear(e.target.value)} className={educationInputClass}><option value="">Tất cả năm học</option>{model.years.map(item => <option key={item.id} value={item.id}>{item.yearCode}</option>)}</select></label>
        <label className="min-w-0 space-y-2 text-xs font-semibold text-slate-600"><span>Thời gian học kỳ</span><select aria-label="Lọc thời gian học kỳ" value={historyState} onChange={e => setHistoryState(e.target.value)} className={educationInputClass}><option value="ALL">Tất cả học kỳ</option><option value="PAST">Đã kết thúc</option><option value="CURRENT">Đang diễn ra</option><option value="UPCOMING">Sắp diễn ra</option><option value="NOT_STARTED">Chưa diễn ra</option></select></label>
        <label className="min-w-0 space-y-2 text-xs font-semibold text-slate-600 sm:col-span-2 xl:col-span-1"><span>Tìm học kỳ</span><input aria-label="Tìm học kỳ" value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm mã hoặc tên học kỳ" className={educationInputClass} /></label>
      </div>
      <div className="space-y-4">
        {[...historyByYear].map(([id, periods]) => <section key={id} className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/50">
          <h3 className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-base font-semibold text-slate-900 sm:px-5 sm:py-4">Năm học {yearNames.get(id) ?? '—'}</h3>
          <ul className="space-y-3 p-3 sm:p-4">
            {periods.map(period => {
              const state = displayState(period);
              return <li key={period.id} className="rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4 xl:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-slate-900">{period.name}</h4>
                    <p className="mt-1 text-xs text-slate-600">{period.periodCode} · {formatCalendarDate(period.startDate)} – {formatCalendarDate(period.endDate)}</p>
                  </div>
                  <span className={`rounded-full px-2 py-1 text-xs ${stateClass[state]}`}>{stateLabel[state]}</span>
                </div>
                <SemesterBlocks semester={period} configured={configuredBlocks.get(period.id)} />
              </li>;
            })}
          </ul>
        </section>)}
        {!history.length && !model.loading && !model.calendarLoading && !model.error && !model.catalogError && !model.calendarError && <EmptyState compact title="Không có học kỳ phù hợp." description="Thử thay đổi năm học, thời gian hoặc từ khóa tìm kiếm." />}
      </div>
      <p className="text-xs text-slate-500">Hiển thị {history.length} học kỳ. Các nhãn thời gian dựa trên ngày hiện tại, không thay đổi trạng thái học vụ đã lưu.</p>
      </div>
    </section>
    </div>
    {creating && <EducationDialogPortal><div className={educationDialogBackdropClass}>
      <div role="dialog" aria-modal="true" aria-labelledby="create-year-title" className={`${educationDialogPanelClass} max-w-4xl`}>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={async event => { event.preventDefault(); if (!model.busy && validYear && !exists && !createHasErrors && await model.create(yearCode, createBlocks, createBlock10)) setCreating(false); }}>
          <div className={educationDialogHeaderClass}><div><h2 id="create-year-title" className={educationDialogTitleClass}>Tạo năm học mới</h2><p className={`${educationFormHintClass} mt-1`}>Chọn năm bắt đầu, sau đó nhập lịch Block 10 và Block 3 cho ba học kỳ.</p></div></div>
          <div className={`${educationDialogBodyClass} space-y-5`}>
          <div className={educationFormSectionClass}>
          <label className={`${educationLabelClass} max-w-56`}><span>Năm bắt đầu <span aria-hidden="true" className="text-rose-600">*</span></span><input id="create-year-start" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={4} value={startYear} onChange={event => {
            const value = event.target.value;
            setStartYear(value);
            if (/^\d{4}$/.test(value) && Number(value) >= 1900 && Number(value) < 2200) {
              const semesters = defaultSemesters(Number(value));
              setCreateBlocks(semesters.map(semester => suggestedBlockDates(semester).block3));
              setCreateBlock10(semesters.map(semester => suggestedBlockDates(semester).block10));
            } else { setCreateBlocks([]); setCreateBlock10([]); }
          }} aria-required="true" aria-invalid={!validYear || exists} aria-describedby={`create-year-hint${!validYear ? ' create-year-error' : ''}${exists ? ' create-year-existing-error' : ''}`} className={educationInputClass} /></label>
          <p id="create-year-hint" className={educationFormHintClass}>Nhập năm từ 1900 đến 2199. Các trường có dấu <span aria-hidden="true" className="text-rose-600">*</span> là bắt buộc.</p>
          {!validYear && <p id="create-year-error" role="alert" className={educationFormErrorClass}>Nhập năm bắt đầu từ 1900 đến 2199.</p>}
          {exists && <p id="create-year-existing-error" role="alert" className={educationFormErrorClass}>Năm học này đã tồn tại. Hãy chọn năm khác.</p>}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">{defaults.map((semester, index) => <fieldset key={semester.term} aria-describedby={blockErrors[index] && createBlocks[index]?.endDate && createBlock10[index]?.endDate ? `create-block-${semester.term}-error` : undefined} className={educationFormSectionClass}>
            <legend className="px-1 text-sm font-semibold text-orange-700">{TERM_LABEL[semester.term]} {year}</legend>
            <p className={educationFormHintClass}>Học kỳ {formatCalendarDate(semester.startDate)} – {formatCalendarDate(semester.endDate)}</p>
            <AcademicBlockDates label="Block 10" semester={semester} block={createBlock10[index]} required onChange={(field, value) =>
              setCreateBlock10(rows => rows.map(row => row.term === semester.term ? { ...row, [field]: value } : row))} />
            <AcademicBlockDates label="Block 3" semester={semester} block={createBlocks[index]} required onChange={(field, value) =>
              setCreateBlocks(rows => rows.map(row => row.term === semester.term ? { ...row, [field]: value } : row))} />
            {blockErrors[index] && createBlocks[index]?.endDate && createBlock10[index]?.endDate && <p id={`create-block-${semester.term}-error`} role="alert" className={educationFormErrorClass}>{blockErrors[index]}</p>}
          </fieldset>)}</div>
          {createConflict && <p role="alert" className={educationFormErrorClass}>Lịch của năm học trùng với học kỳ đã tồn tại.</p>}
          {model.error && <p role="alert" className={educationFormErrorClass}>{model.error}</p>}
          </div>
          <div className={`${educationDialogFooterClass} sm:flex-wrap`}><button type="button" disabled={model.busy} onClick={() => { setCreating(false); const selected = model.years.find(item => String(item.id) === model.selectedId); if (selected) setStartYear(selected.yearCode.slice(0, 4)); }} className={educationSecondaryButtonClass}>Hủy</button><button type="submit" disabled={model.busy || !validYear || exists || createHasErrors} className={educationPrimaryButtonClass}>{model.busy ? 'Đang tạo...' : 'Xác nhận tạo'}</button></div>
        </form>
      </div>
    </div></EducationDialogPortal>}
    {editing && <EducationDialogPortal><div className={educationDialogBackdropClass}>
      <div role="dialog" aria-modal="true" aria-label="Chỉnh sửa lịch học kỳ" className={`${educationDialogPanelClass} max-w-6xl`}>
        <div className={educationDialogHeaderClass}>
        <div className="w-full min-w-0 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div><h2 className={educationDialogTitleClass}>Chỉnh sửa lịch học kỳ</h2><p className={`${educationFormHintClass} mt-1`}>Chọn năm học đã có để xem và sửa ba học kỳ.</p></div>
          <button type="button" aria-label="Đóng popup" disabled={model.busy} onClick={() => setEditing(false)} className={educationDialogCloseClass}><X size={19} aria-hidden="true" /></button>
        </div>
        <label className={`${educationLabelClass} max-w-xs`}><span>Năm học</span>
          <select value={model.selectedId} disabled={model.busy} onChange={event => {
            const selected = model.years.find(item => String(item.id) === event.target.value);
            if (selected) { setStartYear(selected.yearCode.slice(0, 4)); model.setSelectedId(String(selected.id)); }
          }} className={educationInputClass}>
            {editableYears.map(item => <option key={item.id} value={String(item.id)}>{item.yearCode}</option>)}
          </select>
        </label>
        {model.calendarLoading && <LoadingState compact title="Đang tải lịch học kỳ..." />}
        {model.calendarError && <ErrorNotice message={model.calendarError} />}
        {model.error && <ErrorNotice message={model.error} />}
        </div>
        </div>
        {selectedCalendar && draft && <AcademicCalendarEditor key={`${selectedCalendar.year.id}:${selectedCalendar.revision}`} calendar={selectedCalendar} busy={model.busy} onSave={model.save} onCancel={() => setEditing(false)} />}
        {!model.calendarLoading && selectedCalendar && !draft && <div className={educationDialogBodyClass}><EducationNotice tone="warning">Năm học này chưa có đủ ba học kỳ theo mẫu để chỉnh sửa lịch.</EducationNotice></div>}
      </div>
    </div></EducationDialogPortal>}
  </div>;
};
export default EducationAcademicYear;
