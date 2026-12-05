import { useCallback, useEffect, useState } from 'react';
import { listCompanies, listPositions } from '@/services/qhdnService';
import { loadAllPages } from '@/utils/shared/loadAllPages';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';
import type { CompanyListItem, PositionListItem } from '@/types/qhdn/qhdnTypes';

const companyKeys = ['/companies:'];
const positionKeys = ['/positions:'];
const emptyCompanies: CompanyListItem[] = [];
const emptyPositions: PositionListItem[] = [];

// Danh bạ doanh nghiệp và danh sách vị trí có phạm vi khác nhau nên tải và làm mới riêng.
export function useQhdnEnterpriseCatalog(semester: string, loadPositions: boolean, periodsLoading: boolean) {
  const [companyCatalog, setCompanies] = useState<CompanyListItem[] | null>(null);
  const [positionSnapshot, setPositions] = useState<{ semester: string; items: PositionListItem[] } | null>(null);
  const [error, setError] = useState('');
  const [positionFailure, setPositionFailure] = useState<{ semester: string; message: string } | null>(null);
  const [companyRevision, setCompanyRevision] = useState(0);
  const [positionRevision, setPositionRevision] = useState(0);

  const refreshCompanies = useCallback(() => setCompanyRevision(value => value + 1), []);
  const refreshPositions = useCallback(() => setPositionRevision(value => value + 1), []);
  useQhdnCacheRefresh(companyKeys, refreshCompanies, 300);
  useQhdnCacheRefresh(positionKeys, refreshPositions, 300);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError('');
    void Promise.resolve().then(() => loadAllPages(
      page => listCompanies({ page, limit: 100 }, signal).then(response => response.data), signal,
    )).then(companies => {
      if (!signal.aborted) setCompanies(companies);
    }).catch(error => {
      if (!signal.aborted) setError(friendlyErrorMessage(error, 'Không tải được danh sách doanh nghiệp.'));
    });
    return () => controller.abort();
  }, [companyRevision]);

  useEffect(() => {
    if (!loadPositions) return;
    const controller = new AbortController();
    const { signal } = controller;
    setPositionFailure(null);

    // Tải vị trí theo kỳ một lần cho toàn bảng, kể cả khi mở chi tiết từng doanh nghiệp.
    void Promise.resolve().then(() => loadAllPages(page =>
      listPositions({
        page, limit: 100, ...(semester ? { ojtSemesterId: Number(semester) } : {}),
      }, signal).then(response => response.data), signal,
    )).then(items => {
      if (!signal.aborted) setPositions({ semester, items });
    }).catch(error => {
      if (!signal.aborted) setPositionFailure({
        semester, message: friendlyErrorMessage(error, 'Không tải được vị trí tuyển dụng.'),
      });
    });
    return () => controller.abort();
  }, [semester, loadPositions, positionRevision]);

  const current = positionSnapshot?.semester === semester ? positionSnapshot : null;
  const positionsError = loadPositions && positionFailure?.semester === semester ? positionFailure.message : '';
  const updateCompany = (id: number, company: CompanyListItem) => {
    setCompanies(items => items?.map(item => item.id === id ? { ...item, ...company } : item) ?? null);
  };
  return {
    companies: companyCatalog ?? emptyCompanies,
    loading: companyCatalog === null && !error,
    error,
    updateCompany,
    refreshCompanies,
    positionCatalog: loadPositions ? current?.items ?? emptyPositions : emptyPositions,
    positionsLoading: periodsLoading || (loadPositions && !current && !positionsError),
    positionsError,
    refreshPositions,
  };
}
