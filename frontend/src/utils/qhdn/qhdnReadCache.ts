import { createRoleReadCache, readCacheKey } from '../shared/readCache';

const cache = createRoleReadCache('qhdn');

export const qhdnRead = cache.read;
export const invalidateQhdnReadCache = cache.invalidate;
export const qhdnReadKey = readCacheKey;
