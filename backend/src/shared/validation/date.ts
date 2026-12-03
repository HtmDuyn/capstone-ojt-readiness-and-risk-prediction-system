import { inputError as academicError } from '../errors';

export function dateInput(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw academicError(`${field} must be YYYY-MM-DD.`);
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value || value < '1900-01-01' || value > '2200-12-31') throw academicError(`${field} is not a valid calendar date.`);
  return value;
}

export function dateRange(start: string, end: string, field = 'date range') {
  if (end < start) throw academicError(`${field}: end date must be on or after start date.`);
}

