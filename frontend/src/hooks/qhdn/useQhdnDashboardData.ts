import { useEffect, useState } from 'react';
import { getDashboardPlacementSummary, getQhdnDashboardSummary, listCoordinations } from '@/services/qhdnService';
import type { CoordinationItem } from '@/types/qhdn/qhdnTypes';
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { loadAllPages } from '@/utils/shared/loadAllPages';
import { qhdnReadKey } from '@/utils/qhdn/qhdnReadCache';

type SectionLoader<T> = (semesterId: number, signal: AbortSignal) => Promise<T>;

function useSemesterSection<T>(semesterId: number | null, prefixes: readonly string[], load: SectionLoader<T>) {
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<{ semesterId: number; data?: T; error: string } | null>(null);

  // Chỉ nghe các cập nhật thuộc yêu cầu và học kỳ của khối này.
  useQhdnCacheRefresh(prefixes, () => {
    if (semesterId !== null) setRevision(value => value + 1);
  }, 300);

  useEffect(() => {
    if (semesterId === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    queueMicrotask(() => {
      if (signal.aborted) return;
      void load(semesterId, signal).then(data => {
        if (!signal.aborted) setSnapshot({ semesterId, data, error: '' });
      }).catch(error => {
        if (!signal.aborted) setSnapshot(previous => ({
          semesterId,
          data: previous?.semesterId === semesterId ? previous.data : undefined,
          error: friendlyErrorMessage(error, 'Không tải được số liệu của học kỳ.'),
        }));
      });
    });
    return () => controller.abort();
  }, [semesterId, revision, load]);

  // Giữ dữ liệu của cùng kỳ khi làm mới, và không hiển thị dữ liệu của kỳ cũ.
  const current = snapshot?.semesterId === semesterId ? snapshot : null;
  return { data: current?.data, error: current?.error ?? '', loading: semesterId !== null && !current };
}

async function loadRecentCoordinations(semesterId: number, signal: AbortSignal) {
  const items = await loadAllPages(page => listCoordinations(
    { page, limit: 100, ojtSemesterId: semesterId }, signal,
  ).then(response => response.data), signal);

  // Mỗi đăng ký chỉ tính quyết định mới nhất, kể cả khi sinh viên đã được chuyển điều phối.
  const latest = new Map<number, CoordinationItem>();
  for (const item of items) {
    const previous = latest.get(item.registrationId);
    if (!previous || previous.id < item.id) latest.set(item.registrationId, item);
  }
  const current = [...latest.values()];
  return {
    rejected: current.filter(item => item.decision === 'REJECTED').slice(0, 4),
    accepted: current.filter(item => item.decision === 'ACCEPTED').slice(0, 4),
  };
}

// Mỗi khối tải độc lập để một lần cập nhật hồ sơ không làm tải lại toàn bộ trang.
export function useQhdnDashboardData(semesterId: number | null, loadCoordinations: boolean) {
  const placement = useSemesterSection(semesterId, [
    qhdnReadKey('/qhdn/placements/summary', { ojtSemesterId: semesterId }),
  ], getDashboardPlacementSummary);
  const internship = useSemesterSection(semesterId, [
    qhdnReadKey('/qhdn/dashboard/summary', { ojtSemesterId: semesterId }),
  ], getQhdnDashboardSummary);
  const recent = useSemesterSection(loadCoordinations ? semesterId : null, ['/ojt-coordinations:'], loadRecentCoordinations);
  return {
    placementStats: placement.data, eligibleError: placement.error, eligibleLoading: placement.loading,
    internshipStats: internship.data, internshipError: internship.error,
    recent: recent.data, coordinationsError: recent.error,
    coordinationsLoading: semesterId !== null && (!loadCoordinations || recent.loading),
  };
}
