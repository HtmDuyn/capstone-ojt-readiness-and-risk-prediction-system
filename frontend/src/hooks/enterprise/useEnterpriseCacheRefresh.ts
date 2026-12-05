import { useEffect, useEffectEvent } from 'react';

export function useEnterpriseCacheRefresh(
  prefixes: readonly string[],
  refresh: () => void,
  delayMs = 300,
) {
  const refreshLatest = useEffectEvent(refresh);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleUpdate = (event: Event) => {
      const key = (event as CustomEvent<{ key: string }>).detail?.key;
      if (!key || !prefixes.some(prefix => key.startsWith(prefix))) return;
      // Gộp các cập nhật cache liên tiếp, ví dụ khi nhiều trang dữ liệu tải xong gần nhau.
      clearTimeout(timer);
      timer = setTimeout(() => refreshLatest(), delayMs);
    };

    window.addEventListener('enterprise:read-cache-updated', handleUpdate);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('enterprise:read-cache-updated', handleUpdate);
    };
  }, [prefixes, delayMs]);
}
