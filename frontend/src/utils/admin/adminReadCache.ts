import { createReadCache } from '../shared/readCache';

const cache = createReadCache('ojt_admin_read_v1:');
export const ADMIN_SUMMARY_TTL = 30_000;
export const invalidateAdminCache = cache.invalidate;

export function readAdminCache<T>(key: string) {
  return cache.peek<T>(key, ADMIN_SUMMARY_TTL);
}

export function subscribeAdminCache<T>(key: string, listener: (value: T) => void) {
  const onUpdate = (event: Event) => {
    const { key: updated, value } = (event as CustomEvent<{ key: string; value: T }>).detail;
    if (updated === key) listener(value);
  };
  window.addEventListener('admin:read-cache-updated', onUpdate);
  return () => window.removeEventListener('admin:read-cache-updated', onUpdate);
}

export function adminRead<T>(key: string, load: (signal: AbortSignal) => Promise<T>, ttlMs: number) {
  return cache.read(key, load, undefined, ttlMs, value => {
    window.dispatchEvent(new CustomEvent('admin:read-cache-updated', { detail: { key, value } }));
  });
}
