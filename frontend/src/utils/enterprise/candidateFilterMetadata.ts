import type { EnterpriseCandidatePeriod, EnterpriseCandidatePeriodsResponse } from '@/services/enterpriseService';

export function candidateFilterMetadata(data?: Partial<EnterpriseCandidatePeriodsResponse['data']> | null) {
  const periods: EnterpriseCandidatePeriod[] = Array.isArray(data?.items) ? data.items : [];
  // Phản hồi cũ chỉ có danh sách đợt OJT. Lấy năm học từ các đợt đó để bộ lọc vẫn dùng được.
  const years = Array.isArray(data?.academicYears) ? data.academicYears
    : [...new Map(periods.map(period => [period.academicYearId, {
      id: period.academicYearId, code: period.academicYearCode,
    }])).values()].sort((first, second) => second.code.localeCompare(first.code));
  const currentYear = Number(new Intl.DateTimeFormat('en', {
    year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date()));
  // Dựa vào năm bắt đầu trong mã như 2026-2027 để chọn năm học hiện tại theo giờ Việt Nam.
  const availableYears = years.filter(year => Number(year.code.match(/\d{4}/)?.[0]) <= currentYear);
  const currentYearId = availableYears.find(year => Number(year.code.match(/\d{4}/)?.[0]) === currentYear)?.id ?? null;
  return { periods, years: availableYears, currentYearId };
}
