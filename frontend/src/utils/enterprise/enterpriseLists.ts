import { enterpriseService, type PaginatedResponse } from '@/services/enterpriseService';
import { loadAllPages } from '@/utils/shared/loadAllPages';

export function uniqueById<T extends { id: number }>(items: readonly T[]) {
  return [...new Map(items.map(item => [item.id, item])).values()];
}

export async function loadEnterprisePages<T extends { id: number }>(
  fetchPage: (page: number) => Promise<PaginatedResponse<T>>,
  signal: AbortSignal,
  dataLabel: string,
) {
  const items = await loadAllPages(async page => {
    const response = await fetchPage(page);
    if (!response.success || !response.data || !Number.isInteger(response.data.limit) || response.data.limit < 1) {
      throw new Error(`Không thể tải đầy đủ ${dataLabel}.`);
    }
    return response.data;
  }, signal);

  // Khi dữ liệu thay đổi giữa hai lần đọc trang, một ID có thể xuất hiện ở cả hai trang.
  return uniqueById(items);
}

export const internshipCachePrefixes = ['/internship-tasks:'] as const;

export function loadInternshipTasks(companyId: number, signal: AbortSignal) {
  return loadEnterprisePages(
    page => enterpriseService.listInternshipTasks(companyId, { page, limit: 100 }, signal),
    signal,
    'nhiệm vụ thực tập',
  );
}
