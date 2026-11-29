import { createRoleReadCache, readCacheKey } from '../shared/readCache';

const cache = createRoleReadCache('enterprise');

export const enterpriseRead = cache.read;
export const invalidateEnterpriseReadCache = cache.invalidate;
export const enterpriseReadKey = readCacheKey;
