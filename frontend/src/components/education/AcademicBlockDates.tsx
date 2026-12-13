import type { SemesterDates } from '@/types/education/academic.types';
import { blockDateBounds } from '@/utils/education/academicCalendar';
import { AcademicDateInput } from './AcademicDateInput';
import { educationInputClass } from '@/utils/education/educationWorkspaceUi';
import { educationLabelClass } from '@/utils/education/educationFormUi';

type DateField = 'startDate' | 'endDate';

export function AcademicBlockDates({ label, block, semester, required, onChange }: {
  label: string;
  block?: SemesterDates;
  semester: SemesterDates;
  required?: boolean;
  onChange: (field: DateField, value: string) => void;
}) {
  return <div className="space-y-3 border-t border-slate-200/80 pt-4">
    {(['startDate', 'endDate'] as const).map(field => <label key={field} className={educationLabelClass}>
      <span>{field === 'startDate' ? 'Ngày bắt đầu' : 'Ngày kết thúc'} {label} {required && <span aria-hidden="true" className="text-rose-600">*</span>}</span>
      <AcademicDateInput aria-label={`${field === 'startDate' ? 'Ngày bắt đầu' : 'Ngày kết thúc'} ${label}`} required={required} {...blockDateBounds(block, semester, field)}
        value={block?.[field] ?? ''} onValueChange={value => onChange(field, value)}
        className={`${educationInputClass} block active:border-[var(--ojt-focus)]`} />
    </label>)}
  </div>;
}
