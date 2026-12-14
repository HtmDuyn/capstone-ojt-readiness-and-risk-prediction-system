import API from './apiService';
import type { EnterpriseProfileData, EnterpriseProfileResponse } from '@/types/enterprise/enterpriseTypes';
import { enterpriseRead, enterpriseReadKey } from '@/utils/enterprise/enterpriseReadCache';

export interface EnterpriseProfileUpdateResponse {
  success: boolean;
  data: Pick<
    EnterpriseProfileData,
    | 'id'
    | 'code'
    | 'name'
    | 'address'
    | 'industry'
    | 'contactPersonName'
    | 'contactPhone'
    | 'contactEmail'
    | 'status'
    | 'createdAt'
  > & {
    representative: {
      id: number;
      userId: number;
      username: string;
      fullName: string;
      email: string;
      phone: string | null;
      positionTitle: string | null;
    };
  };
  message?: string;
}

export interface EnterpriseProfileUpdateRequest {
  companyId: number;
  name: string;
  address: string | null;
  industry: string | null;
  contactPersonName: string;
  contactPhone: string | null;
  contactEmail: string;
  positionTitle: string | null;
}

export interface BulkTaskAssignmentResponse {
  success: boolean;
  data: {
    created: number;
    tasks: Array<{ id: number; assignmentId: number; assignedAt?: string; assignedByName?: string | null }>;
    replayed: boolean;
  };
}

// Các kiểu dùng chung cho request/list phân trang của doanh nghiệp.
export interface PaginatedRequest {
  page?: number;
  limit?: number;
  [key: string]: unknown;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: {
    items: T[];
    total: number;
    page: number;
    limit: number;
    rounds?: Array<{ id: string; name: string }>;
  };
}

// Dữ liệu kỳ đăng ký và cửa sổ tuyển dụng do QHDN quản lý.
export interface RecruitmentWindow {
  id: number;
  academicPeriodId: number;
  ojtSemesterId: number;
  name: string;
  status: 'DRAFT' | 'OPEN' | 'CLOSED';
  startsAt: string;
  endsAt: string;
  accepting: boolean;
  canCreate?: boolean;
  canEdit?: boolean;
  postingDeadlineAt?: string;
  postingStartsAt?: string;
  postingEndsAt?: string;
  applicationStartsAt?: string;
  applicationEndsAt?: string;
  resultsStartsAt?: string;
  resultsEndsAt?: string;
  resultsFinalizedAt?: string | null;
  deadlineManagedBy?: 'QHDN';
  editLockCode?: string | null;
  studentRegistrationWindow?: { id: number; name: string; startsAt: string; endsAt: string } | null;
  periodCode?: string;
  periodName?: string;
  periodStatus: 'ACTIVE' | 'CLOSED';
  createdAt?: string;
  updatedAt?: string;
}

// Bài tuyển dụng và vị trí công việc doanh nghiệp được phép tạo hoặc chỉnh sửa.
export interface RecruitmentPostPosition {
  id: number;
  code: string | null;
  title: string;
  description: string;
  requiredSkills: string; preferredSkills: string; suitableMajors: string; otherRequirements: string;
  capacity: number;
  remainingSlots: number;
  location?: string | null;
  workMode?: string | null;
  status?: string;
}

export interface RecruitmentPost {
  id: number;
  windowId: number;
  companyId: number;
  companyName?: string;
  enterpriseId?: number;
  enterpriseName?: string;
  enterpriseCode?: string;
  periodCode?: string;
  title: string;
  content: string;
  benefits?: string | null;
  applicationInstructions?: string | null;
  status: 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'REJECTED' | 'CLOSED';
  deadlineAt?: string | null;
  publishedAt?: string | null;
  positions?: RecruitmentPostPosition[];
  createdAt?: string;
  updatedAt?: string;
  reviewReason?: string | null;
  reviewedAt?: string | null;
  canEdit?: boolean;
  requiresReview?: boolean;
  canDelete?: boolean;
  canPublish?: boolean;
  replayed?: boolean;
  postingDeadlineAt?: string | null;
  deadlineManagedBy?: 'QHDN';
  editLockCode?: string | null;
  studentRegistrationWindow?: RecruitmentWindow['studentRegistrationWindow'];
}

export interface EnterpriseRecruitmentPositionInput {
  id?: number;
  title: string;
  description: string;
  requiredSkills: string; preferredSkills: string; suitableMajors: string; otherRequirements: string;
  capacity: number;
  location: string | null;
  workMode: 'ONSITE' | 'REMOTE' | 'HYBRID' | null;
}

export interface EnterpriseRecruitmentPostInput {
  status?: 'DRAFT' | 'PUBLISHED';
  title: string;
  content: string;
  benefits: string | null;
  applicationInstructions: string | null;
  positions: EnterpriseRecruitmentPositionInput[];
}

// QHDN thiết lập thời hạn đăng và ứng tuyển. Dữ liệu doanh nghiệp gửi khi lưu tin chỉ gồm các trường được phép sửa.
export interface EnterpriseRecruitmentPostCreateInput extends EnterpriseRecruitmentPostInput {
  windowId: number;
  idempotencyKey?: string;
}

export interface EnterpriseRecruitmentPostResponse {
  success: boolean;
  data: RecruitmentPost;
}

// Hồ sơ ứng viên và dữ liệu tổng hợp cho các màn quản lý của doanh nghiệp.
export interface EnterpriseCandidateStudent {
  id: number;
  studentCode: string;
  fullName: string;
  email: string;
  phone?: string | null;
  status: string;
  programCode?: string;
  programName?: string;
  enrollmentYear?: number;
  cohortName?: string | null;
  groupCode?: string | null;
}

export interface EnterpriseCandidatePosition {
  id: number;
  code: string;
  title: string;
  description: string;
  requiredSkills: string; preferredSkills: string; suitableMajors: string; otherRequirements: string;
  ojtSemesterId: number;
  location?: string | null;
  workMode?: string | null;
}

export interface DashboardTaskSummary {
  total: number;
  completed: number;
  inProgress: number;
  todo: number;
  overdue: number;
  dueSoon: number;
  attention: {id: number; name: string; fullName: string; enterpriseStatus: string; dueAt: string | null; dueDate: string}[];
}

export interface DashboardCandidate {
  id: number;
  introducedAt: string | null;
  fullName: string;
  studentCode: string;
  positionTitle: string;
}

export interface EnterpriseCandidateItem {
  id: number; // CoordinationID
  studentId: number;
  ojtSemesterId: number;
  positionId: number;
  applicationId?: number | null;
  registrationId: number;
  student: EnterpriseCandidateStudent;
  position: EnterpriseCandidatePosition;
  decision: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'SUPERSEDED';
  source?: string;
  receivedAt?: string | null;
  introducedAt: string;
  decisionAt?: string | null;
  rejectReason?: string | null;
  isLatestCoordination: boolean;
  canRespond?: boolean;
  officialSemesterName?: string | null;
  officialSemesterStatus?: string;
  recruitmentRound?: {
    id: number;
    name: string;
    officialSemesterName?: string | null;
    resultsStartsAt: string | null;
    resultsEndsAt: string | null;
  } | null;
  application?: Record<string, unknown> | null;
  skills?: { name: string; level?: number | null }[];
  jobApplication?: {
    id: number;
    postId?: number;
    coverLetter?: string | null;
    appliedAt?: string | null;
    status?: string;
    certificates?: { name: string; url: string }[];
    skills?: { name: string; category?: string }[];
    cv?: { id: number; fileName: string; mimeType: string; size: number; uploadedAt?: string } | null;
  } | null;
}

export interface EnterpriseCandidatePeriod {
  academicYearId: number;
  academicYearCode: string;
  ojtSemesterId: number;
  semesterCode: string;
  semesterName: string;
  academicPeriodId: number | null;
  academicPeriodName: string | null;
  periodStatus: 'ACTIVE' | 'CLOSED';
  startDate: string | null;
  endDate: string | null;
}

export interface EnterpriseCandidateSummary {
  totalStudents: number;
  accepted: number;
  rejected: number;
  remainingSlots: number;
}

type EnterpriseCandidatePage = PaginatedResponse<EnterpriseCandidateItem> & { data: { summary?: EnterpriseCandidateSummary } };

export interface EnterpriseCandidatePeriodsResponse {
  success: boolean;
  data: {
    items: EnterpriseCandidatePeriod[];
    academicYears: Array<{ id: number; code: string }>;
  };
}

// Bản ghi thực tập và task được liên kết với từng sinh viên.
export interface EnterpriseInternshipItem {
  id: number; // AssignmentID
  studentId: number;
  ojtSemesterId: number;
  officialSemesterName?: string;
  gradingClosesAt?: string | null;
  periodStatus?: 'ACTIVE' | 'CLOSED' | 'PLANNED' | 'ARCHIVED';
  recruitmentRound?: {
    id: number;
    name: string;
    status: 'DRAFT' | 'OPEN' | 'CLOSED';
    periodStatus: 'ACTIVE' | 'CLOSED' | null;
  } | null;
  semester?: { id: number; code?: string; name?: string } | null;
  positionId: number;
  coordinationId: number;
  registrationId: number;
  student: EnterpriseCandidateStudent;
  position: EnterpriseCandidatePosition;
  enterpriseSupervisorName?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status: string;
  evaluation?: InternshipEvaluationData | null;
  template?: { id: number; name: string; version: number; criteria: Array<{ key: string; label: string; weight: number }> } | null;
  academicSupervisor?: { id: number; fullName: string; email?: string | null; phone?: string | null } | null;
  result?: Record<string, unknown> | null;
  evaluationLocked?: boolean;
  application?: Record<string, unknown> | null;
  jobApplication?: Record<string, unknown> | null;
}

export interface EnterpriseGradingPeriod {
  id: number;
  code: string;
  name: string;
  status: 'ACTIVE' | 'PLANNED';
  closesAt: string | null;
}

export interface InternshipEvaluationData {
  id?: number;
  templateId?: number | null;
  completionScore?: number | null;
  attitudeScore?: number | null;
  skillScore?: number | null;
  overallScore?: number | null;
  comments?: string | null;
  status?: string;
  evaluatedAt?: string | null;
  scoreDetails?: Record<string, number | null> | null;
  criteria?: Array<{key:string;label:string;weight:number}> | null;
}

export interface EnterpriseInternshipEvaluationRequest {
  templateId: number;
  scoreDetails: Record<string, number | null>;
  comments: string | null;
  reason: string;
}

export interface BulkEvaluationItem {
  assignmentId: number;
  templateId: number;
  comments: string | null;
  scoreDetails: Record<string, number | null>;
}

export interface BulkEvaluationResponse {
  success: boolean;
  data: {
    items: Array<InternshipEvaluationData & { assignmentId: number; assignedAt?: string }>;
    saved: number;
    status: 'DRAFT' | 'SUBMITTED';
  };
}

export interface EnterpriseInternshipTask {
  assignedByName?: string | null;
  assignedAt?: string | null;
  dueAt?: string | null;
  enterpriseStatus: 'TODO' | 'DONE' | 'OVERDUE';
  canDelete: boolean;
  id: number;
  assignmentId: number;
  studentId: number;
  name: string;
  status: string;
  dueDate?: string | null;
  companyId?: number;
  positionId?: number;
  description?: string | null;
  assignedDate?: string | null;
  ojtSemesterId?: number;
  studentCode?: string;
  fullName?: string;
  companyName?: string;
  positionTitle?: string;
  semesterCode?: string;
  periodStatus?: 'ACTIVE' | 'CLOSED' | 'PLANNED' | 'ARCHIVED';
  assignment?: {
    id: number;
    status: string;
    startDate?: string | null;
    endDate?: string | null;
  } | null;
  student?: {
    id?: number;
    code?: string;
    studentCode?: string;
    fullName?: string;
    email?: string;
    phone?: string | null;
    status?: string;
    programCode?: string;
    programName?: string;
  } | null;
  company?: {
    id: number;
    code?: string;
    name: string;
    status?: string;
    address?: string | null;
    industry?: string;
    contactEmail?: string;
    contactPhone?: string | null;
    contactPersonName?: string;
  } | null;
  position?: {
    id: number;
    code?: string;
    title: string;
    status?: string;
    capacity?: number;
    location?: string | null;
    workMode?: string | null;
    companyId?: number;
    description?: string;
    requiredSkills?: string; preferredSkills?: string; suitableMajors?: string; otherRequirements?: string;
    ojtSemesterId?: number;
    remainingSlots?: number;
  } | null;
  semester?: {
    id: number;
    code?: string;
    name?: string;
    status?: string;
    startDate?: string | null;
    endDate?: string | null;
    academicYearId?: number;
    academicPeriodId?: number;
    academicPeriod?: {
      id: number;
      code?: string;
      kind?: string;
      name?: string;
      status?: string;
      startDate?: string | null;
      endDate?: string | null;
    } | null;
  } | null;
}

export interface InternshipTaskListRequest {
  assignmentId?: number;
  page?: number;
  limit?: number;
  // companyId bắt buộc với vai trò ENTERPRISE — được inject tự động từ EnterpriseContext
  companyId?: number;
}

// Tầng gọi API tập trung để các màn enterprise dùng cùng quy tắc và kiểu dữ liệu.
export type EnterpriseAcceptancePreview = {
  candidateIds: number[];
  confirmationToken: string;
  totalSelected: number;
  overCapacity: boolean;
  semesters: {
    ojtSemesterId: number;
    name: string;
    capacity: number;
    currentCount: number;
    selectedCount: number;
    afterCount: number;
    excessCount: number;
  }[];
};

// Khóa bộ nhớ đệm đi theo đường dẫn và tham số để mỗi bộ lọc nhận đúng dữ liệu.
function readEnterpriseEndpoint<T>(
  path: string,
  params: object | undefined,
  signal?: AbortSignal,
  ttlMs?: number,
) {
  return enterpriseRead(
    enterpriseReadKey(path, params),
    async requestSignal => (await API.get<T>(path, { params, signal: requestSignal })).data,
    signal,
    ttlMs,
  );
}

export const enterpriseService = {
  getCandidateCv: async (candidateId: number, signal?: AbortSignal): Promise<Blob> =>
    (await API.get(`/enterprise/candidates/${candidateId}/cv`, { responseType: 'blob', signal })).data,
  // Kiểm tra chỉ tiêu còn lại trước khi tiếp nhận một hoặc nhiều ứng viên.
  previewAcceptance: async (candidateIds: number[]): Promise<EnterpriseAcceptancePreview> =>
    (await API.post('/enterprise/candidates/acceptance-preview', { candidateIds })).data.data,
  // Gửi mã xác nhận từ bước xem trước để API đối chiếu khi tiếp nhận.
  acceptCandidates: async (
    preview: EnterpriseAcceptancePreview,
    allowOverCapacity: boolean,
    reason: string,
  ): Promise<unknown> =>
    (await API.post('/enterprise/candidates/accept-bulk', {
      candidateIds: preview.candidateIds,
      confirmationToken: preview.confirmationToken,
      allowOverCapacity,
      reason,
    })).data.data,
  rejectCandidates: async (candidateIds: number[], reason: string): Promise<void> => {
    await API.post('/enterprise/candidates/reject-bulk', { candidateIds, reason });
  },
  // Hồ sơ doanh nghiệp. API xác định doanh nghiệp theo phiên đăng nhập.
  getProfile: async (signal?: AbortSignal): Promise<EnterpriseProfileResponse> => {
    return readEnterpriseEndpoint<EnterpriseProfileResponse>('/enterprise/profile', undefined, signal, 5 * 60_000);
  },

  updateEnterpriseProfile: async (
    data: EnterpriseProfileUpdateRequest
  ): Promise<EnterpriseProfileUpdateResponse> => {
    const response = await API.patch<EnterpriseProfileUpdateResponse>('/enterprise/profile', data);
    return response.data;
  },

  // Lịch tuyển dụng do QHDN thiết lập, dùng để kiểm tra quyền tạo và công bố tin theo đợt.
  listRecruitmentWindows: async (params: PaginatedRequest = {}, signal?: AbortSignal): Promise<PaginatedResponse<RecruitmentWindow>> => {
    return readEnterpriseEndpoint<PaginatedResponse<RecruitmentWindow>>('/enterprise/recruitment/windows', params, signal);
  },

  // Tin tuyển dụng và các thao tác tạo, sửa, công bố hoặc xóa bản nháp.
  listRecruitmentPosts: async (params: PaginatedRequest = {}, signal?: AbortSignal): Promise<PaginatedResponse<RecruitmentPost>> => {
    return readEnterpriseEndpoint<PaginatedResponse<RecruitmentPost>>('/enterprise/recruitment/posts', params, signal);
  },

  createRecruitmentPost: async (data: EnterpriseRecruitmentPostCreateInput): Promise<EnterpriseRecruitmentPostResponse> => {
    const { windowId, idempotencyKey, title, content, benefits, applicationInstructions, positions, status = 'DRAFT' } = data;
    const response = await API.post<EnterpriseRecruitmentPostResponse>('/enterprise/recruitment/posts', {
      windowId, idempotencyKey, title, content, benefits, applicationInstructions, positions, status,
    });
    return response.data;
  },

  updateRecruitmentPost: async (id: number, data: EnterpriseRecruitmentPostInput): Promise<EnterpriseRecruitmentPostResponse> => {
    // Gửi các trường doanh nghiệp được sửa. Thời hạn đăng tin do QHDN quản lý.
    const { title, content, benefits, applicationInstructions, positions, status = 'DRAFT' } = data;
    const response = await API.patch<EnterpriseRecruitmentPostResponse>(`/enterprise/recruitment/posts/${id}`, {
      title, content, benefits, applicationInstructions, positions, status,
    });
    return response.data;
  },

  publishRecruitmentPost: async (id: number): Promise<EnterpriseRecruitmentPostResponse> =>
    (await API.post<EnterpriseRecruitmentPostResponse>(`/enterprise/recruitment/posts/${id}/publish`)).data,

  deleteRecruitmentPost: async (id: number): Promise<{ success: boolean; data: { id: number; deleted: boolean } }> =>
    (await API.delete(`/enterprise/recruitment/posts/${id}`)).data,

  // Dữ liệu năm học và đợt OJT dùng để dựng bộ lọc của trang Duyệt hồ sơ.
  listCandidatePeriods: async (signal?: AbortSignal): Promise<EnterpriseCandidatePeriodsResponse> => {
    return readEnterpriseEndpoint<EnterpriseCandidatePeriodsResponse>('/enterprise/candidate-periods', undefined, signal, 0);
  },

  // Số liệu tiến độ và hồ sơ dùng cho trang Tổng quan.
  dashboardTasks: async (signal: AbortSignal) => {
    return enterpriseRead(enterpriseReadKey('/enterprise/dashboard/tasks'),async requestSignal=>(await API.get<{success:boolean;data:DashboardTaskSummary}>('/enterprise/dashboard/tasks',{signal:requestSignal})).data.data,signal);
  },

  dashboardCandidates: async (signal: AbortSignal) => {
    return enterpriseRead(enterpriseReadKey('/enterprise/dashboard/candidates'),async requestSignal=>(await API.get<{success:boolean;data:{items:DashboardCandidate[];rejectedCount:number}}>('/enterprise/dashboard/candidates',{signal:requestSignal})).data.data,signal);
  },

  listCandidates: async (params: PaginatedRequest = {}, signal?: AbortSignal): Promise<EnterpriseCandidatePage> => {
    return readEnterpriseEndpoint<EnterpriseCandidatePage>('/enterprise/candidates', params, signal, 0);
  },

  // Danh sách sinh viên đã được phân công thực tập. API lấy phạm vi doanh nghiệp theo phiên.
  // Khi không truyền page và limit, API trả toàn bộ danh sách.
  listInternships: async (params: PaginatedRequest = {}, signal?: AbortSignal): Promise<PaginatedResponse<EnterpriseInternshipItem>> => {
    return readEnterpriseEndpoint<PaginatedResponse<EnterpriseInternshipItem>>('/enterprise/internships', params, signal, 0);
  },
  listGradingPeriods: async (signal?: AbortSignal) => {
    const { data } = await API.get<{ data: EnterpriseGradingPeriod[] }>('/enterprise/internships/grading-periods', { signal });
    return data.data;
  },
  getOjtGradingCriteria: async (assignmentId:number, signal?:AbortSignal) => {
    return enterpriseRead(enterpriseReadKey('/enterprise/internships/grading-criteria',{assignmentId}),async requestSignal=>(await API.get<{success:boolean;data:{id:number|null;criteria:Array<{key:string;label:string;weight:number}>;name:string;version?:number}}>('/enterprise/internships/grading-criteria',{params:{assignmentId},signal:requestSignal})).data.data,signal,5*60_000);
  },

  // Danh sách nhiệm vụ phân trang. API dùng companyId để kiểm tra phạm vi doanh nghiệp.
  listInternshipTasks: async (companyId: number, params: InternshipTaskListRequest = {}, signal?: AbortSignal): Promise<PaginatedResponse<EnterpriseInternshipTask>> => {
    const query = {
      page: params.page ?? 1,
      limit: params.limit ?? 100,
      companyId,
      ...(params.assignmentId !== undefined ? { assignmentId: params.assignmentId } : {}),
    };
    return readEnterpriseEndpoint<PaginatedResponse<EnterpriseInternshipTask>>('/internship-tasks', query, signal);
  },

  // Xóa nhiệm vụ chưa phát sinh hoạt động theo mã nhiệm vụ.
  deleteUnusedTask: (id: string) => API.delete(`/enterprise/tasks/${id}`),

  // Giao nhiệm vụ theo danh sách mã phân công thực tập. Khóa yêu cầu giúp tránh giao trùng khi gửi lại.
  assignTasksBulk: async (
    assignmentIds: number[],
    tasks: Array<{ name: string; description?: string; dueDate: string; assignedByName?: string | null }>,
    idempotencyKey: string
  ): Promise<BulkTaskAssignmentResponse> => {
    const response = await API.post<BulkTaskAssignmentResponse>('/enterprise/tasks/bulk', {
      assignmentIds,
      tasks,
      idempotencyKey,
    });
    return response.data;
  },

  // Phản hồi một hồ sơ theo mã điều phối. Trường reason chứa lý do từ chối.
  decideCandidate: async (candidateId: number, decision: 'ACCEPTED' | 'REJECTED', reason: string): Promise<unknown> => {
    const response = await API.patch(`/enterprise/candidates/${candidateId}/decision`, {
      decision,
      reason,
    });
    return response.data;
  },

  // Lưu điểm nháp hoặc chốt đánh giá OJT theo từng mã phân công thực tập.
  saveBulkEvaluations: async (
    items: BulkEvaluationItem[], status: 'DRAFT' | 'SUBMITTED', confirmed = false,
  ): Promise<BulkEvaluationResponse> => {
    const response = await API.post<BulkEvaluationResponse>('/enterprise/internships/evaluations/bulk', {
      items, status, confirmed,
      reason: status === 'DRAFT' ? 'Lưu điểm đánh giá OJT' : 'Xác nhận gửi điểm OJT hàng loạt đến QHDN',
    });
    return response.data;
  },
  // Cập nhật đánh giá riêng theo mã phân công thực tập.
  evaluateInternship: async (
    internshipId: number,
    evaluationData: EnterpriseInternshipEvaluationRequest
  ): Promise<unknown> => {
    const response = await API.put(`/enterprise/internships/${internshipId}/evaluation`, evaluationData);
    return response.data;
  },
};

export default enterpriseService;
