import type { EnterpriseCandidatePeriod, EnterpriseCandidatePeriodsResponse } from '@/services/enterpriseService';

export function candidateFilterMetadata(data?: Partial<EnterpriseCandidatePeriodsResponse['data']> | null) {
  const periods: EnterpriseCandidatePeriod[] = Array.isArray(data?.items) ? data.items : [];
  // Older API/cache snapshots contain periods only. Keep the page usable while
  // the API is being updated, without ever assigning undefined to array state.
  const years = Array.isArray(data?.academicYears) ? data.academicYears
    : [...new Map(periods.map(period => [period.academicYearId, {
      id: period.academicYearId, code: period.academicYearCode,
    }])).values()].sort((first, second) => second.code.localeCompare(first.code));
  const currentYear = Number(new Intl.DateTimeFormat('en', {
    year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date()));
  // Use the starting year of labels such as 2026-2027, including old snapshots.
  const availableYears = years.filter(year => Number(year.code.match(/\d{4}/)?.[0]) <= currentYear);
  const currentYearId = availableYears.find(year => Number(year.code.match(/\d{4}/)?.[0]) === currentYear)?.id ?? null;
  return { periods, years: availableYears, currentYearId };
}
