import { createRoleReadCache, readCacheKey } from '../shared/readCache';

const cache = createRoleReadCache('education');

export const educationRead = cache.read;
export const invalidateEducationReadCache = cache.invalidate;
export const educationReadGeneration = cache.getGeneration;
export const educationReadKey = readCacheKey;
