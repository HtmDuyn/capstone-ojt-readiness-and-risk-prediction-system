import { invalidateAdminCache } from '../admin/adminReadCache';
import { invalidateEducationReadCache } from '../education/educationReadCache';
import { invalidateEnterpriseReadCache } from '../enterprise/enterpriseReadCache';
import { invalidateQhdnReadCache } from '../qhdn/qhdnReadCache';
import { invalidateStudentReadCache } from '../student/studentReads';
import { studentSnapshots } from '../student/studentSnapshots';
import { clearSharedReads } from './sharedRead';

const readOnlyPosts = new Set([
  '/admin/dashboard',
  '/admin/audit-logs/list',
  '/enterprise/candidates/acceptance-preview',
  '/ojt-condition-policy/preview',
  '/students/me/job-matches',
]);

export function isRecordWrite(method = 'GET', url = '') {
  const verb = method.toUpperCase();
  const path = (url.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/, 1)[0]).replace(/^\/api\//, '/').replace(/\/+$/, '');
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(verb) && !(verb === 'POST' && readOnlyPosts.has(path));
}

export function invalidateRecordReads(requestToken?: string | null) {
  // A response from an earlier account must not invalidate the new session.
  if (requestToken !== undefined && requestToken !== localStorage.getItem('ojt_auth_token')) return;
  clearSharedReads();
  invalidateAdminCache();
  invalidateEducationReadCache();
  invalidateQhdnReadCache();
  invalidateEnterpriseReadCache();
  invalidateStudentReadCache();
  studentSnapshots.invalidate();
}

export function mayHaveWritten(status?: number) {
  return status === undefined || [408, 500, 502, 503, 504].includes(status);
}

export function needsReadRefresh(status?: number) {
  // Deleted records and failed version checks can be caused by stale cached lists.
  return mayHaveWritten(status) || [404,409,412].includes(status??0);
}
