import { AcademicBlockDates } from './AcademicBlockDates';
import { AcademicDateInput } from './AcademicDateInput';
import { educationInputClass, educationPrimaryButtonClass, educationSecondaryButtonClass } from '@/utils/education/educationWorkspaceUi';
import { educationDialogBodyClass, educationDialogFooterClass, educationFormErrorClass, educationFormHintClass, educationFormSectionClass, educationLabelClass } from '@/utils/education/educationFormUi';
import { useId, useState } from 'react';
import { Save } from 'lucide-react';
import type { AcademicCalendar, SemesterDates } from '@/types/education/academic.types';
import { blockDateError, calendarErrors, semesterDraft, suggestedBlockDates, TERM_LABEL } from '@/utils/education/academicCalendar';

export function AcademicCalendarEditor({ calendar, busy, onSave, onCancel }: {
  calendar: AcademicCalendar; busy: boolean; onSave: (rows: SemesterDates[], blocks: SemesterDates[], block10: SemesterDates[]) => Promise<boolean>; onCancel: () => void;
}) {
  const errorSummaryId = useId();
  const initialRows = semesterDraft(calendar) ?? [];
  const initialBlocks = initialRows.map(({ term }) => {
    const parent = calendar.semesters.find(semester => semester.periodCode.startsWith(term));
    const block = calendar.year.periods?.find(period => period.kind === 'BLOCK3' && period.parentPeriodId === parent?.id);
    return { term, startDate: block?.startDate ?? '', endDate: block?.endDate ?? '' };
  });
  const initialBlock10 = initialRows.map(({ term }) => {
    const parent = calendar.semesters.find(semester => semester.periodCode.startsWith(term));
    return { term, startDate: parent?.block10StartDate ?? '', endDate: parent?.block10EndDate ?? '' };
  });
  const [block10, setBlock10] = useState(() => initialBlock10.map((block, index) => {
    if (block.startDate && block.endDate) return block;
    const suggestion = suggestedBlockDates(initialRows[index]).block10;
    return { term: block.term, startDate: block.startDate || suggestion.startDate, endDate: block.endDate || suggestion.endDate };
  }));
  const [rows, setRows] = useState(initialRows);
  const [blocks, setBlocks] = useState(() => initialBlocks.map((block, index) => {
    if (block.startDate && block.endDate) return block;
    const suggestion = suggestedBlockDates(initialRows[index]).block3;
    return { term: block.term, startDate: block.startDate || suggestion.startDate, endDate: block.endDate || suggestion.endDate };
  }));
  const year = Number(calendar.year.yearCode.slice(0, 4));
  const errors = calendarErrors(year, rows);
  for (const [index, parent] of rows.entries()) {
    const main = block10[index], block = blocks[index];
    if (main.startDate || main.endDate || initialBlock10[index].startDate) {
      const error = blockDateError(main, parent, 'Block 10');
      if (error) errors.push(`${TERM_LABEL[parent.term]}: ${error}`);
    }
    if (block.startDate || block.endDate || initialBlocks[index].startDate) {
      const error = blockDateError(block, parent);
      if (error) errors.push(`${TERM_LABEL[parent.term]}: ${error}`);
    }
    if (main.endDate && block.startDate && main.endDate >= block.startDate)
      errors.push(`${TERM_LABEL[parent.term]}: Block 3 phải bắt đầu sau ngày kết thúc Block 10.`);
  }
  const changed = JSON.stringify([rows, blocks, block10]) !== JSON.stringify([initialRows, initialBlocks, initialBlock10]);
  const complete = (dates: SemesterDates[]) => dates.filter(block => block.startDate && block.endDate);
  return <form className="flex min-h-0 flex-1 flex-col" aria-describedby={errors.length ? errorSummaryId : undefined} onSubmit={async event => {
    event.preventDefault();
    if (!busy && !errors.length && changed && await onSave(rows, complete(blocks), complete(block10))) onCancel();
  }}>
    <div className={`${educationDialogBodyClass} space-y-5`}>
    <h3 className="text-lg font-semibold text-slate-900">Lịch học kỳ {calendar.year.yearCode}</h3>
    <p className={educationFormHintClass}>Chỉnh ngày của ba học kỳ, Block 10 và Block 3. Các thay đổi được lưu cùng lúc.</p>
    <p className={educationFormHintClass}>Nhập ngày theo định dạng dd/mm/yyyy. Các trường có dấu <span aria-hidden="true" className="text-rose-600">*</span> là bắt buộc.</p>
    <div className="grid gap-4 lg:grid-cols-3">{rows.map((row, index) => <fieldset key={row.term} disabled={busy} className={`${educationFormSectionClass} space-y-4`}>
      <legend className="px-1 text-sm font-semibold text-orange-700">{index + 1}. {TERM_LABEL[row.term]} {year}</legend>
      <label className={educationLabelClass}><span>Ngày bắt đầu <span aria-hidden="true" className="text-rose-600">*</span></span><AcademicDateInput aria-label={`Ngày bắt đầu ${TERM_LABEL[row.term]} ${year}`} required min={`${year}-01-01`} max={`${year}-12-31`} value={row.startDate} onValueChange={date => setRows(values => values.map((value, i) => i === index ? { ...value, startDate: date } : value))} className={educationInputClass} /></label>
      <label className={educationLabelClass}><span>Ngày kết thúc <span aria-hidden="true" className="text-rose-600">*</span></span><AcademicDateInput aria-label={`Ngày kết thúc ${TERM_LABEL[row.term]} ${year}`} required min={`${year}-01-01`} max={`${year}-12-31`} value={row.endDate} onValueChange={date => setRows(values => values.map((value, i) => i === index ? { ...value, endDate: date } : value))} className={educationInputClass} /></label>
      <AcademicBlockDates label="Block 10" semester={row} block={block10[index]} onChange={(field, value) =>
        setBlock10(dates => dates.map(block => block.term === row.term ? { ...block, [field]: value } : block))} />
      <AcademicBlockDates label="Block 3" semester={row} block={blocks[index]} onChange={(field, value) =>
        setBlocks(dates => dates.map(block => block.term === row.term ? { ...block, [field]: value } : block))} />
    </fieldset>)}</div>
    {errors.length > 0 && <ul id={errorSummaryId} role="alert" className={`${educationFormErrorClass} list-inside list-disc`}>{errors.map(error => <li key={error}>{error}</li>)}</ul>}
    </div>
    <div className={`${educationDialogFooterClass} sm:flex-wrap`}><p className={`${educationFormHintClass} mr-auto max-w-xl`}>Ngày kết thúc được tính trong học kỳ. Kỳ tiếp theo phải bắt đầu từ ngày sau đó trở đi.</p><div className="flex w-full flex-wrap gap-2 sm:w-auto"><button type="button" disabled={busy} onClick={onCancel} className={`${educationSecondaryButtonClass} flex-1 sm:flex-none`}>Hủy</button><button disabled={busy || !changed || errors.length > 0} className={`${educationPrimaryButtonClass} flex-1 sm:flex-none`}><Save size={16} />{busy ? 'Đang lưu...' : 'Lưu'}</button></div></div>
  </form>;
}
