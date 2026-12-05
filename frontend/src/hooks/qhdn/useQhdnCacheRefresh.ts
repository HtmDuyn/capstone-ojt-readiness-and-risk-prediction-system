import { useEffect, useEffectEvent } from 'react';

export function useQhdnCacheRefresh(prefixes: readonly string[], refresh: () => void, delayMs = 180) {
  const refreshLatest = useEffectEvent(refresh);
  const prefixKey = JSON.stringify(prefixes);

  useEffect(() => {
    const keys: string[] = JSON.parse(prefixKey);
    let timer: ReturnType<typeof setTimeout> | undefined;

    const handleUpdate = (event: Event) => {
      const key = (event as CustomEvent<{ key: string }>).detail?.key;
      if (!key || !keys.some(prefix => key.startsWith(prefix))) return;

      // Các trang API có thể cập nhật cache gần như cùng lúc. Gộp các sự kiện thành một lượt làm mới.
      clearTimeout(timer);
      timer = setTimeout(() => refreshLatest(), delayMs);
    };

    window.addEventListener('qhdn:read-cache-updated', handleUpdate);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('qhdn:read-cache-updated', handleUpdate);
    };
  }, [prefixKey, delayMs]);
}
