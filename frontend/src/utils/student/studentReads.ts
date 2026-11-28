import { createRoleReadCache } from '../shared/readCache';

const cache = createRoleReadCache('student', 100);

export const studentRead = cache.read;
export const invalidateStudentReadCache = cache.invalidate;
