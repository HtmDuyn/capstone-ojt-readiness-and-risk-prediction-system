import axios, { type AxiosError } from 'axios';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { enterpriseService, type RecruitmentPost, type RecruitmentWindow } from '@/services/enterpriseService';
import { loadEnterprisePages, uniqueById } from './enterpriseLists';

export const recruitmentStatusLabels: Record<RecruitmentPost['status'], string> = {
  DRAFT: 'Bản nháp', PENDING_REVIEW: 'Tin cũ chưa công bố', PUBLISHED: 'Đang tuyển',
  REJECTED: 'Cần chỉnh sửa', CLOSED: 'Hết hạn',
};
export const enterprisePeriodLabels = { ACTIVE: 'Đang diễn ra', CLOSED: 'Đã đóng' } as const;

export type RecruitmentDisplayStatus = RecruitmentPost['status'] | 'RECRUITING';

export const recruitmentDisplayStatusLabels: Record<RecruitmentDisplayStatus, string> = {
  ...recruitmentStatusLabels,
  PUBLISHED: 'Đã công bố',
  RECRUITING: 'Đang tuyển',
};

export function recruitmentDisplayStatus(post: RecruitmentPost, window: RecruitmentWindow | undefined, now: number): RecruitmentDisplayStatus {
  if (post.status !== 'PUBLISHED') return post.status;
  if (post.deadlineAt && Date.parse(post.deadlineAt) <= now) return 'CLOSED';
  if (!window || window.status !== 'OPEN' || window.periodStatus !== 'ACTIVE' || window.resultsFinalizedAt) return 'PUBLISHED';

  const opensAt = Date.parse(window.applicationStartsAt ?? window.startsAt);
  const closesAt = Date.parse(window.applicationEndsAt ?? window.endsAt);
  return opensAt <= now && now < closesAt && now < Date.parse(window.endsAt) ? 'RECRUITING' : 'PUBLISHED';
}

export function windowAllowsPostCreation(window?: RecruitmentWindow) {
  return window?.periodStatus === 'ACTIVE' && window.canCreate === true;
}

const dateFormatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
export const formatRecruitmentDate = (value?: string | null) => value && Number.isFinite(Date.parse(value))
  ? dateFormatter.format(new Date(value)) : 'Chưa có thời hạn';
const recruitmentDateOnlyFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
});
const recruitmentTimeOnlyFormatter = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Ho_Chi_Minh',
});
export const formatRecruitmentDateTime = (value?: string | null) => {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Chưa có thời hạn';
  const date = new Date(value);
  return `${recruitmentDateOnlyFormatter.format(date)} · ${recruitmentTimeOnlyFormatter.format(date)}`;
};

export function windowAcceptsPosts(window?: RecruitmentWindow, now = Date.now()) {
  return !!window && windowAllowsPostCreation(window) && window.accepting && window.canEdit !== false && window.status === 'OPEN'
    && new Date(window.postingStartsAt ?? window.startsAt).getTime() <= now
    && new Date(window.postingDeadlineAt ?? window.endsAt).getTime() > now;
}

export function postPublishLockReason(post: RecruitmentPost, window?: RecruitmentWindow, now = Date.now()) {
  const editReason = postEditLockReason(post, window);
  if (editReason) return editReason;
  if (!windowAllowsPostCreation(window)) return 'Chỉ công bố tin tuyển dụng trong học kỳ đang diễn ra.';
  if (!windowAcceptsPosts(window, now) || window?.studentRegistrationWindow
    || post.studentRegistrationWindow || post.canPublish === false) {
    return 'Đã hết hạn đăng tin hoặc sinh viên đang đăng ký, xét tuyển. Bạn vẫn có thể chỉnh sửa và lưu tin nháp, nhưng không thể công bố.';
  }
  return '';
}

const draftRequired = 'Chỉ được xóa tin đang ở trạng thái nháp.';

export function canDeleteRecruitmentPost(post: RecruitmentPost) {
  return post.status === 'DRAFT' && post.canDelete !== false;
}

export function postDeleteLockReason(post: RecruitmentPost) {
  return canDeleteRecruitmentPost(post) ? '' : draftRequired;
}

export function postEditLockReason(post: RecruitmentPost, window?: RecruitmentWindow) {
  if (post.status !== 'DRAFT' || post.publishedAt) return 'Chỉ tin nháp chưa từng công bố được chỉnh sửa.';
  if (!window) return 'Không tìm thấy đợt của tin nháp. Vui lòng tải lại danh sách.';
  return '';
}

export function recruitmentTotals(posts: RecruitmentPost[]) {
  const positions = uniqueById(posts.flatMap(post => post.positions ?? []));
  return { positions: positions.length, capacity: positions.reduce((sum, p) => sum + p.capacity, 0),
    remaining: positions.reduce((sum, p) => sum + p.remainingSlots, 0) };
}

export async function loadRecruitmentOverview(publishedCount: number, signal: AbortSignal) {
  const label = 'danh sách tin tuyển dụng';
  const first = await enterpriseService.listRecruitmentPosts({ page: 1, limit: 100 }, signal);
  if (!first.success || !first.data || first.data.limit <= 0) throw new Error(`Không thể tải ${label}.`);
  const { items, total, limit } = first.data;
  const useStatusFilter = Math.max(1, Math.ceil(publishedCount / limit)) < Math.ceil(total / limit);
  // Dashboard cần số lượng tất cả tin nhưng chỉ dùng nội dung tin đang công bố.
  const posts = total <= limit ? items : await loadEnterprisePages(page => {
    if (page === 1 && !useStatusFilter) return Promise.resolve(first);
    return enterpriseService.listRecruitmentPosts({ page, limit, ...(useStatusFilter ? { status: 'PUBLISHED' } : {}) }, signal);
  }, signal, label);
  const now = Date.now();
  return { total, publishedPosts: posts.filter(post => post.status === 'PUBLISHED'
    && (!post.deadlineAt || Date.parse(post.deadlineAt) > now)) };
}

export async function loadRecruitmentData(signal: AbortSignal) {
  const [posts, windows] = await Promise.all([
    loadEnterprisePages(page => enterpriseService.listRecruitmentPosts({ page, limit: 100 }, signal), signal, 'tin tuyển dụng'),
    loadEnterprisePages(page => enterpriseService.listRecruitmentWindows({ page, limit: 100 }, signal), signal, 'đợt tuyển dụng'),
  ]);
  return { posts, windows };
}

export function recruitmentError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const apiError = error as AxiosError<{ errorCode?: string; message?: string }>;
    const body = apiError.response?.data;
    const messages: Record<string, string> = {
      RECRUITMENT_WINDOW_CLOSED: 'Đã hết hạn đăng tin. Bạn vẫn có thể chỉnh sửa và lưu bản nháp, nhưng không thể công bố.',
      RECRUITMENT_POST_LOCKED: 'Chỉ tin nháp được chỉnh sửa.',
      RECRUITMENT_POST_DELETE_DENIED: draftRequired,
      RECRUITMENT_PHASE_CLOSED: 'Hạn 1 chưa mở hoặc đã kết thúc; sinh viên có thể đang xét tuyển. Bạn vẫn có thể chỉnh sửa và lưu tin nháp, nhưng không thể công bố.',
      CAPACITY_BELOW_ACCEPTED: 'Chỉ tiêu không được thấp hơn số sinh viên đã được nhận.',
      RECRUITMENT_PERIOD_UNAVAILABLE: 'Học kỳ của đợt đăng tin không còn khả dụng.',
      RECRUITMENT_PERIOD_NOT_ACTIVE: 'Chỉ tạo hoặc công bố tin tuyển dụng trong học kỳ đang diễn ra.',
      RECRUITMENT_POST_NOT_FOUND: 'Không tìm thấy tin tuyển dụng thuộc doanh nghiệp của bạn.',
      RECRUITMENT_EDIT_LOCKED_BY_OJT_REGISTRATION: 'Sinh viên đang đăng ký hoặc xét tuyển nên không thể công bố tin. Bạn vẫn có thể chỉnh sửa và lưu tin nháp.',
      IDEMPOTENCY_CONFLICT: 'Yêu cầu tạo tin này đã được xử lý với nội dung khác. Hãy tải lại danh sách để kiểm tra trước khi tạo thêm.',
      POSITION_SHARED: 'Vị trí đang được dùng trong tin khác nên chưa thể chỉnh sửa.',
      POSITION_ARCHIVED: 'Tin có vị trí đã lưu trữ hoặc xóa, không thể công bố.',
    };
    if (body?.errorCode && messages[body.errorCode]) return messages[body.errorCode];
    if (body?.message?.includes('within the academic semester')) return 'Thời hạn do QHDN thiết lập đang không thỏa điều kiện cập nhật của hệ thống. Vui lòng nhờ QHDN kiểm tra lại thời hạn; nội dung bạn nhập vẫn được giữ, chưa được lưu.';
    if (body?.message) return friendlyErrorMessage(apiError, 'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại.');
    if (!apiError.response) return friendlyErrorMessage(apiError, 'Không thể kết nối lúc này. Vui lòng kiểm tra mạng và thử lại.');
  }
  return friendlyErrorMessage(error, 'Không thể xử lý yêu cầu. Vui lòng thử lại.');
}
