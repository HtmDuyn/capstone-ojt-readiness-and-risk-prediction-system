import { resources, type Resource, type AcademicRecord } from './academic-resource';
import { previewBlockCalendar } from '../academic-reporting/block-calendar';

export function asApi(resource: Resource, row: AcademicRecord): AcademicRecord {
  const config = resources[resource];
  const value: AcademicRecord = { id: row[config.id] };
  for (const [key, column] of Object.entries(config.fields)) {
    const field = row[column];
    // PostgreSQL dates are local-midnight Date objects; format using local components, not UTC conversion.
    value[key] = field instanceof Date ? `${field.getFullYear()}-${String(field.getMonth()+1).padStart(2,'0')}-${String(field.getDate()).padStart(2,'0')}` : field;
  }
  if (resource === 'cohorts') value.groups = row.groups ?? [];
  if (resource === 'academic-years') value.periods = row.periods ?? [];
  if (resource === 'academic-periods') { value.ojt = row.ojt ?? null; value.ojtSemesterId = row.ojt?.id ?? null; }
  if (resource === 'academic-periods' && value.kind === 'SEMESTER' && value.startDate && value.endDate) {
    const savedBlock10 = value.block10StartDate && value.block10EndDate
      ? { startDate: value.block10StartDate, endDate: value.block10EndDate } : undefined;
    const preview = previewBlockCalendar(value.startDate, savedBlock10);
    value.blockCalendar = preview.block.endDate <= value.endDate ? preview : null;
  }
  if(resource==='academic-periods'&&row.comboPhaseSchedules!==undefined){value.comboPhaseSchedules=row.comboPhaseSchedules;value.advisorySchedule=row.advisorySchedule;}
  return value;
}
