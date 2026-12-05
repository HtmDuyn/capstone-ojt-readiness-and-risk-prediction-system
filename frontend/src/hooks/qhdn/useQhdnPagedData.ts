import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import type { Page } from '@/types/qhdn/workflowTypes';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';

interface PageSnapshot<T> {
  key: string;
  page: number;
  revision: number;
  data?: Page<T>;
  error: string;
}

// Giữ trang đang xem khi làm mới. Khi đổi kỳ hoặc số dòng, bắt đầu lại từ trang đầu.
export function useQhdnPagedData<T>(
  loader: (page: number, signal: AbortSignal) => Promise<Page<T>>,
  key: string,
  limit: number,
  enabled: boolean,
) {
  const [selection, setSelection] = useState({ key, page: 1 });
  const [snapshot, setSnapshot] = useState<PageSnapshot<T> | null>(null);
  const [revision, setRevision] = useState(0);
  const page = selection.key === key ? selection.page : 1;
  const matches = (value: PageSnapshot<T> | null): value is PageSnapshot<T> =>
    value !== null && value.key === key && value.page === page;
  const current = matches(snapshot) ? snapshot : null;
  const data = current?.data ?? { items: [], total: 0, page, limit };
  const pending = enabled && current?.revision !== revision;
  const error = pending ? '' : current?.error ?? '';
  const loadPage = useEffectEvent(loader);
  const setPage = useCallback((next: number) => setSelection({ key, page: next }), [key]);
  const reload = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    setSelection(previous => previous.key === key ? previous : { key, page: 1 });
    if (!enabled) return;

    const controller = new AbortController();
    const { signal } = controller;
    // Hủy yêu cầu khi đổi bộ lọc hoặc chuyển trang để phản hồi cũ không ghi đè bảng mới.
    queueMicrotask(() => {
      if (signal.aborted) return;
      void loadPage(page, signal).then(value => {
        if (signal.aborted) return;
        const lastPage = Math.max(1, Math.ceil(value.total / value.limit));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setSnapshot({ key, page, revision, data: value, error: '' });
      }).catch(error => {
        if (!signal.aborted) setSnapshot(previous => ({
          key, page, revision,
          data: previous?.key === key && previous.page === page ? previous.data : undefined,
          error: friendlyErrorMessage(error, 'Không tải được danh sách. Vui lòng thử lại.'),
        }));
      });
    });
    return () => controller.abort();
  }, [key, page, revision, enabled, setPage]);

  const updateItems = (update: (items: T[]) => T[]) => {
    setSnapshot(previous => matches(previous) && previous.data
      ? { ...previous, data: { ...previous.data, items: update(previous.data.items) } }
      : previous);
  };

  return { page, data, error, busy: pending && !current?.data, pending, reload, setPage, updateItems };
}
