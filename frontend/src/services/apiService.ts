import axios, { type AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { expireBearerSession, expireSession } from '../utils/shared/authSession';
import { friendlyErrorMessage } from '../utils/shared/friendlyError';
import { invalidateRecordReads, isRecordWrite, needsReadRefresh } from '../utils/shared/recordReadCache';

const REQUEST_TIMEOUT = 60_000;

// Tất cả vai trò dùng chung backend; môi trường local đi qua proxy của Vite.
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim()
  || import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = (
  configuredApiUrl ||
  (import.meta.env.DEV ? '/api' : 'https://capstone-ojt.onrender.com/api')
).replace(/\/+$/, '');

// Aliases used by the education services.
export const API_ORIGIN = API_BASE_URL.replace(/\/api$/, "");
export const API_URL = API_BASE_URL;

/** Format a request failure for display without exposing transport details. */
export function describeApiError(error: unknown, fallback: string): string {
  return friendlyErrorMessage(error, fallback);
}

// Axios instance dùng chung cho toàn bộ service để đồng nhất baseURL và token.
export const API = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: không cache response GET và tự gắn bearer token khi cần.
API.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (['get', 'head'].includes(config.method?.toLowerCase() ?? 'get')) {
      config.headers.set('Cache-Control', 'no-cache');
      config.headers.set('Pragma', 'no-cache');
    }
    
    if (config.data instanceof FormData) config.headers.delete('Content-Type');
    const token = localStorage.getItem('ojt_auth_token');
    if (
      !['/auth/login', '/auth/forgot-password', '/auth/reset-password'].includes(config.url ?? '') &&
      token &&
      !config.headers.get('Authorization')
    ) {
      config.headers.set('Authorization', `Bearer ${token}`);
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error),
);

// Response interceptor: dọn cache sau mutation và hết phiên khi nhận 401.
API.interceptors.response.use(
  (response: AxiosResponse) => {
    if (isRecordWrite(response.config.method, response.config.url) && response.data?.success !== false) invalidateRecordReads(response.config.headers.get('Authorization')?.toString().replace(/^Bearer /, '')??null);
    return response;
  },
  (error: AxiosError) => {
    if (error.config && isRecordWrite(error.config.method, error.config.url) && needsReadRefresh(error.response?.status)) {
      invalidateRecordReads(error.config.headers.get('Authorization')?.toString().replace(/^Bearer /, '')??null);
    }
    const incorrectCurrentPassword = error.config?.url === '/auth/change-password'
      && (error.response?.data as { errorCode?: string } | undefined)?.errorCode === 'INVALID_CREDENTIALS';
    if (error.response?.status === 401 && !incorrectCurrentPassword) {
      const authorization = error.config?.headers?.get?.('Authorization')
        ?? error.config?.headers?.Authorization;
      expireBearerSession(authorization);
    }
    error.message = friendlyErrorMessage(error, 'Yêu cầu chưa thể hoàn thành. Vui lòng thử lại.');
    return Promise.reject(error);
  }
);

function fetchWithApiTimeout(url: string, options: RequestInit, timeout: number): Promise<Response> {
  const deadline = AbortSignal.timeout(timeout);
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;
  return fetch(url, { ...options, signal, cache: 'no-store' });
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token = localStorage.getItem('ojt_auth_token'),
  timeout = REQUEST_TIMEOUT,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', 'Bearer ' + token);

  const write = isRecordWrite(options.method, path);
  let response: Response;
  let body;
  try {
    response = await fetchWithApiTimeout(`${API_BASE_URL}${path}`, { ...options, headers }, timeout);
    body = await response.json().catch(error => {
      if (error instanceof DOMException) throw error;
      return null;
    });
  } catch (error: unknown) {
    if (write) invalidateRecordReads(token);
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error(friendlyErrorMessage(error, 'Không thể kết nối lúc này. Vui lòng kiểm tra mạng và thử lại.'));
  }

  if (write && ((response.ok && body?.success !== false) || needsReadRefresh(response.status))) invalidateRecordReads(token);
  if (response.status === 401 && !(path === '/auth/change-password' && body?.errorCode === 'INVALID_CREDENTIALS')) expireSession(token);
  if (!response.ok || body?.success === false) {
    throw Object.assign(new Error(friendlyErrorMessage({ response: { status: response.status, data: body } }, 'Chưa thể hoàn thành yêu cầu. Vui lòng thử lại.')), {
      errorCode: body?.errorCode,
      issues: body?.issues,
    });
  }
  if (response.status === 204) return undefined as T;
  if (!body) {
    throw new Error('Chưa thể xử lý phản hồi lúc này. Vui lòng thử lại sau.');
  }
  return body as T;
}

export default API;

export interface AccountNotification {
  id: number;
  title: string;
  content: string | null;
  isRead: boolean;
  sentAt: string | null;
}

export interface AccountNotificationPage {
  items: AccountNotification[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
}

export async function getAccountNotifications(page = 1, signal?: AbortSignal): Promise<AccountNotificationPage> {
  const response = await API.get('/accounts/me/notifications', { params: { page, limit: 20 }, signal });
  return response.data.data;
}

export async function markAccountNotificationRead(id: number): Promise<void> {
  await API.patch(`/accounts/me/notifications/${id}`, { isRead: true });
}
