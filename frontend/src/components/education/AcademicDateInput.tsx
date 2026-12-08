import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatCalendarDate, parseCalendarDate } from '@/utils/education/academicCalendar';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & {
  value: string;
  min?: string;
  max?: string;
  onValueChange: (value: string) => void;
};

function dateError(text: string, min?: string, max?: string) {
  if (!text) return '';
  const date = parseCalendarDate(text);
  if (!date) return 'Nhập ngày hợp lệ theo định dạng dd/mm/yyyy.';
  if (min && date < min) return `Ngày phải từ ${formatCalendarDate(min)} trở đi.`;
  if (max && date > max) return `Ngày không được sau ${formatCalendarDate(max)}.`;
  return '';
}

export function AcademicDateInput({ value, min, max, onValueChange, className = '', disabled, ...props }: Props) {
  const generatedId = useId();
  const fieldId = props.id ?? generatedId;
  const errorId = `${fieldId}-error`;
  const [text, setText] = useState(() => value ? formatCalendarDate(value) : '');
  const lastValue = useRef(value);
  const input = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const error = dateError(text, min, max);
  useEffect(() => {
    if (lastValue.current !== value) {
      lastValue.current = value;
      setText(value ? formatCalendarDate(value) : '');
    }
  }, [value]);
  useEffect(() => { input.current?.setCustomValidity(error); }, [error]);
  const change = (display: string, iso = parseCalendarDate(display) ?? '') => {
    setText(display);
    lastValue.current = iso;
    onValueChange(iso);
  };
  return <span className="block min-w-0">
    <span className="relative block">
    <input {...props} id={fieldId} ref={input} type="text" lang="vi" placeholder="dd/mm/yyyy" maxLength={10}
      pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}" autoComplete="off" disabled={disabled}
      value={text} aria-invalid={!!error} aria-describedby={[props['aria-describedby'], error ? errorId : undefined].filter(Boolean).join(' ') || undefined} className={`${className} min-h-11 pr-12`}
      onChange={event => change(event.target.value)} />
    <button type="button" disabled={disabled} aria-label={props['aria-label'] ? `Chọn ${props['aria-label'].toLowerCase()} trên lịch` : 'Chọn ngày trên lịch'}
      className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 transition hover:bg-orange-50 hover:text-orange-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 disabled:opacity-50"
      onClick={() => {
        if (picker.current?.showPicker) picker.current.showPicker();
        else picker.current?.click();
      }}><CalendarDays size={17} /></button>
    <input ref={picker} type="date" lang="vi" min={min} max={max} value={value} disabled={disabled}
      tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 h-px w-px opacity-0"
      onChange={event => change(event.target.value ? formatCalendarDate(event.target.value) : '', event.target.value)} />
    </span>
    {error && <span id={errorId} className="mt-2 block text-xs font-normal leading-5 text-rose-700">{error}</span>}
  </span>;
}
