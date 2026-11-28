const DEFAULT_TTL = 60_000;
const MAX_ITEM_CHARS = 240_000;

type Stored<T> = { value: T; savedAt: number };
type Pending<T> = {
  controller: AbortController;
  promise: Promise<T>;
  readers: number;
  background: boolean;
  promote?: () => void;
};

function readCacheSession(): string | null {
  try { return localStorage.getItem('ojt_auth_token'); }
  catch { return null; }
}

export function readCacheKey(path: string, params: unknown = {}) {
  return `${path}:${JSON.stringify(params)}`;
}

export function createReadCache(prefix: string, maxEntries = 80) {
  const pending = new Map<string, Pending<unknown>>();
  let generation = 0;
  let backgroundActive = 0;
  const backgroundQueue = new Set<() => void>();
  const drain = () => {
    while (backgroundActive < 2 && backgroundQueue.size) backgroundQueue.values().next().value!();
  };

  function scopePrefix(scope: string | null) {
    const token = scope ?? 'anonymous';
    let hash = 2166136261;
    for (let i = 0; i < token.length; i++) {
      hash ^= token.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `${prefix}${(hash >>> 0).toString(36)}:`;
  }

  function stored<T>(key: string): Stored<T> | undefined {
    try {
      const entry = JSON.parse(localStorage.getItem(key) ?? 'null') as Stored<T> | null;
      if (entry && 'value' in entry && Number.isFinite(entry.savedAt) && entry.savedAt <= Date.now()) return entry;
    } catch { /* Storage is optional. */ }
  }

  function store<T>(namespace: string, key: string, value: T): boolean {
    try {
      const item = JSON.stringify({ value, savedAt: Date.now() } satisfies Stored<T>);
      if (item.length <= MAX_ITEM_CHARS) {
        if (localStorage.getItem(key) === null) {
          const keys = Object.keys(localStorage).filter(other => other.startsWith(namespace));
          if (keys.length >= maxEntries) {
            const oldest = keys.map(other => ({ key: other, time: stored(other)?.savedAt ?? 0 }))
              .reduce((a, b) => a.time <= b.time ? a : b);
            localStorage.removeItem(oldest.key);
          }
        }
        localStorage.setItem(key, item);
        return true;
      }
    } catch { /* Quota and storage errors must not fail the read. */ }
    // Remove the old snapshot so an oversized refresh cannot keep serving it.
    try { localStorage.removeItem(key); } catch { /* Storage is optional. */ }
    return false;
  }

  function invalidate() {
    generation++;
    for (const request of pending.values()) request.controller.abort();
    pending.clear();
    const namespace = scopePrefix(readCacheSession());
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(namespace)) localStorage.removeItem(key);
      }
    } catch { /* Storage is optional. */ }
  }

  function read<T>(key: string, load: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal, ttlMs = DEFAULT_TTL,
    onRefresh?: (value: T) => void): Promise<T> {
    signal?.throwIfAborted();
    const scope = readCacheSession();
    const namespace = scopePrefix(scope);
    const storageKey = namespace + key;
    const requestKey = `${ttlMs}:${storageKey}`;
    const ticket = generation;

    function request(background: boolean): Pending<T> {
      const existing = pending.get(requestKey) as Pending<T> | undefined;
      if (existing) {
        existing.background ||= background;
        if (!background) existing.promote?.();
        return existing;
      }
      const controller = new AbortController();
      const entry: Pending<T> = { controller, readers: 0, background, promise: Promise.resolve().then(() => {
        controller.signal.throwIfAborted();
        if (scope !== readCacheSession()) throw new DOMException('Session changed', 'AbortError');
        if (!background) return load(controller.signal);
        // Stale paginated lists can return hundreds of snapshots immediately.
        // Limit their revalidation instead of flooding the API and delaying writes.
        return new Promise<T>((resolve, reject) => {
          const abort = () => {
            backgroundQueue.delete(start);
            reject(controller.signal.reason ?? new DOMException('Aborted', 'AbortError'));
          };
          const start = () => {
            backgroundQueue.delete(start);
            controller.signal.removeEventListener('abort', abort);
            entry.promote = undefined;
            if (controller.signal.aborted) { abort(); return; }
            backgroundActive++;
            Promise.resolve().then(() => load(controller.signal)).then(resolve, reject).finally(() => {
              backgroundActive--;
              drain();
            });
          };
          entry.promote = start;
          backgroundQueue.add(start);
          controller.signal.addEventListener('abort', abort, { once: true });
          drain();
        });
      }).then(value => {
        if (scope !== readCacheSession()) throw new DOMException('Session changed', 'AbortError');
        if (pending.get(requestKey) === entry && ttlMs > 0 && scope !== null) {
          const saved = store(namespace, storageKey, value);
          if (saved && entry.background) {
            try { onRefresh?.(value); } catch { /* A UI notification cannot fail a successful read. */ }
          }
        }
        return value;
      }).finally(() => {
        if (pending.get(requestKey) === entry) pending.delete(requestKey);
      }) };
      pending.set(requestKey, entry);
      return entry;
    }

    const cached = scope !== null && ttlMs > 0 ? stored<T>(storageKey) : undefined;
    if (cached && Date.now() - cached.savedAt < ttlMs * 2) {
      if (Date.now() - cached.savedAt >= ttlMs) void request(true).promise.catch(() => undefined);
      return Promise.resolve().then(() => {
        signal?.throwIfAborted();
        if (scope !== readCacheSession()) throw new DOMException('Session changed', 'AbortError');
        return ticket === generation ? cached.value : read(key, load, signal, ttlMs, onRefresh);
      });
    }

    const entry = request(false);
    entry.readers++;
    return new Promise<T>((resolve, reject) => {
      const finish = () => {
        signal?.removeEventListener('abort', abort);
        entry.readers--;
      };
      const abort = () => {
        finish();
        if (!entry.readers && !entry.background) {
          if (pending.get(requestKey) === entry) pending.delete(requestKey);
          entry.controller.abort();
        }
        reject(signal?.reason);
      };
      // A write may finish while a caller is waiting on a pre-write read.
      const retry = () => read(key, load, signal, ttlMs, onRefresh).then(resolve, reject);
      signal?.addEventListener('abort', abort, { once: true });
      entry.promise.then(value => {
        if (signal?.aborted) return;
        finish();
        if (scope !== readCacheSession()) reject(new DOMException('Session changed', 'AbortError'));
        else if (ticket !== generation) void retry();
        else resolve(value);
      }, error => {
        if (signal?.aborted) return;
        finish();
        if (ticket !== generation && scope === readCacheSession()) void retry();
        else reject(error);
      });
    });
  }

  return {
    read,
    getGeneration: () => generation,
    invalidate,
    peek<T>(key: string, ttlMs: number): T | null {
      const scope = readCacheSession();
      if (scope === null) return null;
      const cached = stored<T>(scopePrefix(scope) + key);
      return cached && Date.now() - cached.savedAt < ttlMs * 2 ? cached.value : null;
    },
  };
}

export function createRoleReadCache(role: string, maxEntries?: number) {
  const cache = createReadCache(`ojt_${role}_read_v1:`, maxEntries);
  return {
    invalidate: cache.invalidate,
    getGeneration: cache.getGeneration,
    read<T>(key: string, load: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal, ttlMs = DEFAULT_TTL) {
      return cache.read(key, load, signal, ttlMs, () => {
        window.dispatchEvent(new CustomEvent(`${role}:read-cache-updated`, { detail: { key } }));
      });
    },
  };
}
