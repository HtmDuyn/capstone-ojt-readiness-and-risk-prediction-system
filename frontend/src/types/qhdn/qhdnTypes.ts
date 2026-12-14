import type { EmailDeliveryResult } from '@/utils/shared/emailDelivery';

export interface ImportPreviewRowResult {
  rowNumber: number;
  code: string;
  action: "CREATED" | "UPDATED" | "SKIPPED" | "ERROR";
  error?: string;
}

export interface ImportSummary {
  success: boolean;
  total: number;
  created: number;
  updated: number;
}

export interface ImportPreviewApiResponse extends ImportSummary {
  errors?: string[];
  canCommit?: boolean;
  preview: boolean;
  rows: ImportPreviewRowResult[];
}

export interface ImportPreviewResponse extends ImportPreviewApiResponse {
  errors: string[];
  canCommit: boolean;
}

export interface ImportCommitResponse extends ImportSummary {
  batchId: number;
  replayed: boolean;
  emailDelivery?: EmailDeliveryResult;
}

export interface EnterpriseImportRow {
  code?: string;
  email: string;
  fullName: string;
  name: string;
  contactPersonName?: string;
  contactPhone?: string;
  address?: string;
  industry?: string;
  isPriorityPartner?: boolean;

}

export interface EnterpriseImportPayload {
  kind: "ENTERPRISE";
  idempotencyKey: string;
  rows: EnterpriseImportRow[];
}

export interface QhdnStudentCv {
  id: number;
  studentId: number;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface QhdnStudentDossier {
  id: number;
  studentCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: string;
  enrollmentYear: number | null;
  programCode: string | null;
  programName: string | null;
  majorCode: string | null;
  majorName: string | null;
  cohortName: string | null;
  groupCode: string | null;
  currentPeriodName: string | null;
  actualSemester: number | null;
  ojtSemesterId: number;
  semesterName: string;
  cv: QhdnStudentCv | null;
  submittedCv: QhdnStudentCv | null;
  registeredAt: string | null;
  applicationEmail: string | null;
  applicationPhone: string | null;
  companyName: string | null;
  positionTitle: string | null;
  decision: string | null;
  rejectReason: string | null;
  coverLetter: string | null;
  certificates: { name: string; url: string }[] | null;
}

export interface QhdnCoordinationHistoryEntry {
  id: number;
  source: string | null;
  coordinatedByStaff?: boolean;
  decision: string | null;
  company: string;
  position: string;
  at: string | null;
  decisionAt: string | null;
  reason: string | null;
  rejectReason: string | null;
}

export interface CompanyListItem {
  id: number;
  code: string;
  name: string;
  isPriorityPartner: boolean;
  address?: string | null;
  industry?: string | null;
  contactPersonName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  status: string;
  createdAt?: string;
  latestActivityAt?: string | null;
}

export interface CompanyProfile extends CompanyListItem {
  representatives: {
    id: number;
    fullName: string;
    positionTitle: string | null;
    email: string;
  }[];
}

export interface CompanyListResponse {
  success: boolean;
  data: {
    items: CompanyListItem[];
    total: number;
    page: number;
    limit: number;
  };
}

export interface PositionListItem {
  id: number;
  companyId: number;
  ojtSemesterId: number;
  recruitmentCode: string;
  title: string;
  description: string;
  requiredSkills: string; preferredSkills: string; suitableMajors: string; otherRequirements: string;
  capacity: number;
  remainingSlots: number;
  status: string;
  location?: string | null;
  workMode?: string | null;
  companyName?: string;
  company?: {
    id: number;
    code?: string;
    name: string;
    status?: string;
    address?: string | null;
    industry?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
    contactPersonName?: string | null;
  } | null;
  semesterCode?: string;
  semester?: {
    id: number;
    code?: string;
    name?: string;
    status?: string;
  } | null;
}

export interface PositionListResponse {
  success: boolean;
  data: {
    items: PositionListItem[];
    total: number;
    page: number;
    limit: number;
  };
}

/** OJT semester options for QHDN screens. */
export interface OjtSemesterItem {
  id: number;
  academicYearId?: number;
  semesterCode?: string;
  name?: string;
  code?: string;
  academicPeriodId?: number | null;
  startDate?: string;
  endDate?: string;
  regStartDate?: string;
  regEndDate?: string;
  status?: string;
  academicYearName?: string;
  [key: string]: any;
}

// =========================================================================
// TYPES CHO LUỒNG ĐIỀU PHỐI, DOANH NGHIỆP DUYỆT, ĐÁNH GIÁ VÀ CHUYỂN GIAO PĐT
// =========================================================================

/**
 * Payload cho POST /api/ojt-coordinations/:id/reassign (Điều phối lại sau khi bị từ chối)
 */
/**
 * Payload cho POST /api/ojt-coordinations/:id/decision (Ghi nhận quyết định Doanh nghiệp)
 */
export interface EnterpriseDecisionRequest {
  decision: "ACCEPTED" | "REJECTED";
  reason: string;
}


/**
 * Thông tin một lượt điều phối OJT
 */
export interface CoordinationItem {
  id: number;
  registrationId: number;
  companyId: number;
  positionId: number;
  ojtSemesterId: number;
  decision: "PENDING" | "ACCEPTED" | "REJECTED";
  rejectReason?: string;
  decisionAt?: string;
  coordinatedAt?: string;
  student?: {
    id: number;
    studentCode: string;
    fullName: string;
    email?: string;
    phone?: string;
    cohortName?: string;
    programName?: string;
  };
  company?: {
    id: number;
    code: string;
    name: string;
    contactPersonName?: string;
    contactEmail?: string;
  };
  position?: {
    id: number;
    code?: string;
    title: string;
    capacity: number;
    remainingSlots?: number;
    location?: string;
    workMode?: string;
  };
  registration?: any;
  replayed?: boolean;
}

export interface CoordinationListResponse {
  success: boolean;
  data: {
    items: CoordinationItem[];
    total: number;
    page: number;
    limit: number;
  };
  message?: string;
}

/**
 * Thông tin phân công thực tập (InternshipAssignment)
 */
export interface AssignmentItem {
  id: number;
  coordinationId: number;
  studentId: number;
  companyId: number;
  positionId: number;
  ojtSemesterId: number;
  status:
    | "ASSIGNED"
    | "ACTIVE"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "FAILED"
    | "CANCELLED";
  startDate?: string;
  endDate?: string;
  enterpriseSupervisorName?: string;
  enterpriseSupervisorEmail?: string;
  enterpriseSupervisorPhone?: string;
  student?: any;
  company?: any;
  position?: any;
}

export interface AssignmentListResponse {
  success: boolean;
  data: {
    items: AssignmentItem[];
    total: number;
    page: number;
    limit: number;
  };
  message?: string;
}

/**
 * Thông tin phiếu đánh giá thực tập từ DN (InternshipEvaluations)
 */
export interface InternshipEvaluationItem {
  id: number;
  assignmentId: number;
  completionScore: number | null;
  attitudeScore: number | null;
  skillScore: number | null;
  overallScore: number | null;
  comments?: string;
  status: string;
  evaluatedBy?: number;
  evaluatedByUser?: { fullName?: string; email?: string } | null;
  evaluatedAt?: string;
  studentCode?: string;
  fullName?: string;
  companyName?: string;
  positionTitle?: string;
  student?: any;
  company?: any;
  position?: any;
  assignment?: any;
  semester?: any;
}

export interface InternshipEvaluationListResponse {
  success: boolean;
  data: {
    items: InternshipEvaluationItem[];
    total: number;
    page: number;
    limit: number;
  };
  message?: string;
}

/**
 * Thông tin điểm OJT doanh nghiệp gửi và QHDN công bố cho sinh viên
 */
export interface OjtResultItem {
  template?: { criteria: { key: string; label: string; weight: number }[] } | null;
  scoreDetails?: Record<string, number | null> | null;
  id: number;
  resultId?: number | null;
  evaluationId?: number;
  assignmentId: number;
  studentId: number;
  companyId?: number;
  positionId?: number;
  programId?: number;
  studentCode: string;
  fullName: string;
  enterpriseName: string;
  ojtSemesterId: number;
  semesterCode?: string;
  status: "SUBMITTED" | "PUBLISHED";
  publishedToStudent?: boolean;
  publishedAt?: string | null;
  overallScore?: number | null;
  officialScore: number | null;
  completionScore?: number | null;
  attitudeScore?: number | null;
  skillScore?: number | null;
  comments?: string;
  outcome?: string | null;
  ojtPassScore?: number | null;
  failureReasons?: ('BELOW_THRESHOLD' | 'ZERO_WEIGHTED_CRITERION')[];
  student?: any;
  company?: any;
  position?: any;
  program?: any;
}

export interface PublishOjtResultsRequest {
  ojtSemesterId: number;
  evaluationIds?: number[];
  reason: string;
}

export interface PublishOjtResultsResponse {
  success: boolean;
  data: {
    ojtSemesterId: number;
    eligible: number;
    published: number;
    alreadyPublished: number;
    skipped: number;
    queuedEmails: number;
  };
}

export interface OjtResultListResponse {
  success: boolean;
  data: {
    items: OjtResultItem[];
    total: number;
    page: number;
    limit: number;
  };
  message?: string;
}

/**
 * Sinh viên đã bàn giao từ /qhdn/eligible-students; API students theo kỳ bổ sung thông tin xử lý hồ sơ.
 */
export interface HandoffStudentItem {
  studentId: number;
  studentCode: string;
  fullName: string;
  email?: string;
  phone?: string | null;
  major?: string;
  cohortName?: string | null;
  programName?: string | null;
  programCode?: string | null;
  programId?: number | null;
  cohortId?: number | null;
  gpa?: number;
  englishLevel?: string;
  groupCode?: string | null;
  handoffStatus?: "HANDED_OFF" | "NOT_HANDED_OFF";
  handoffId?: number;
  handoff?: {
    id: number;
    reason?: string;
    createdAt?: string;
    createdBy?: number;
    createdByName?: string | null;
    createdByUser?: {
      id: number;
      fullName: string;
    };
  };
  eligibilityAtHandoff?: {
    checkId: number;
    status: "ELIGIBLE";
    checkedAt: string;
    confirmedAt: string;
    confirmedBy: number;
    ruleSetId?: number | null;
    earnedCredits?: number | null;
    missingCredits?: number | null;
    unpassedCourseCount?: number | null;
    validity: "AT_HANDOFF";
  };
  registrationStatus?: string;
  legacyRegistrationStatus?: string | null;
  registrationId?: number | null;
  registration?: {
    id: number;
    status: string;
    registeredAt?: string;
    programId?: number;
    application?: {
      contactEmail?: string;
      contactPhone?: string;
      note?: string;
      cvUrl?: string;
    };
  } | null;
  window?: {
    id: number;
    name: string;
    status: string;
    startsAt: string;
    endsAt: string;
    academicPeriodId?: number;
  };
  officialCheckId?: number;
  officialEligibilityStatus?: string;
  confirmedAt?: string;
  eligibilityValidity?: string | null;
  officialEligibility?: {
    checkId?: number;
    status?: string;
    validity?: string;
    checkedAt?: string;
    confirmedAt?: string;
    confirmedBy?: number;
    result?: {
      ruleSetId?: number;
      studentId?: number;
      earnedCredits?: number;
      minCredits?: number;
      missingCredits?: number;
      unpassedCourseCount?: number;
      excessUnpassedCourses?: number;
      status?: string;
      reasons?: any[];
      unpassedCourses?: any[];
      academicIssues?: any[];
      rule?: any;
    };
  };
  coordinationId?: number;
  coordinationStatus?: "NOT_COORDINATED" | "PENDING" | "ACCEPTED" | "REJECTED";
  coordination?: {
    id: number;
    applicationId?: number;
    decision: "PENDING" | "ACCEPTED" | "REJECTED";
    decisionAt?: string;
    rejectReason?: string;
    coordinatedAt?: string;
  };
  assignmentId?: number;
  assignmentStatus?: string;
  assignmentStartDate?: string;
  assignmentEndDate?: string;
  assignment?: {
    id: number;
    status: string;
    enterpriseSupervisorName?: string;
    startDate?: string;
    endDate?: string;
    academicSupervisor?: any;
  };
  enterpriseId?: number;
  positionId?: number;
  enterpriseDecision?: string;
  enterpriseName?: string;
  positionTitle?: string;
  ojtStatus?: string;
  student?: any;
  program?: any;
  cohort?: any;
  semester?: any;
  company?: any;
  position?: any;
  cv?: any;
}

export interface HandoffStudentListResponse {
  success: boolean;
  data: {
    ojtSemesterId?: number;
    items: HandoffStudentItem[];
    total: number;
    page: number;
    limit: number;
  };
  message?: string;
}

/**
 * Học kỳ học vụ (Academic Period) lấy từ GET /api/academic-periods
 */
export interface AcademicPeriodReference {
  id: number;
  code: string;
  name: string;
  kind: "SEMESTER" | "BLOCK3";
  status: string;
  startDate: string;
  endDate: string;
  academicYearId?: number;
  parentPeriodId?: number | null;
}

export interface AcademicPeriodItem {
  id: number;
  periodCode: string;
  name: string;
  kind: "SEMESTER" | "BLOCK3";
  status: string;
  startDate: string;
  endDate: string;
  academicYearId: number;
  parentPeriodId?: number | null;
  parentPeriod?: AcademicPeriodReference | null;
  semesterCode?: string;
  academicYear?: {
    id: number;
    code: string;
    status: string;
    startDate: string;
    endDate: string;
  } | null;
  ojtSemesterId?: number | null;
  ojt?: {
    id: number;
    name: string;
    semesterCode: string;
    status: string;
    startDate: string;
    endDate: string;
    regStartDate?: string | null;
    regEndDate?: string | null;
    academicYearId: number;
    academicPeriodId: number;
  } | null;
  semester?: {
    id: number;
    code: string;
    name: string;
    status: string;
    startDate: string;
    endDate: string;
    academicYearId: number;
    academicPeriodId: number;
    academicPeriod?: AcademicPeriodReference | null;
  } | null;
}

/** This endpoint returns items and pagination at the top level, without data. */
export interface AcademicPeriodListResponse {
  success: boolean;
  items: AcademicPeriodItem[];
  total: number;
  page: number;
  limit: number;
  message?: string;
}

/**
 * Đợt đăng ký OJT từ GET /api/ojt-registration-windows
 */
export interface RegistrationWindowItem {
  recruitmentRoundId?: number | null;
  officialOjtSemesterId?: number | null;
  officialSemesterName?: string | null;
  id: number;
  name: string;
  ojtSemesterId: number;
  academicPeriodId?: number;
  requiredRelativeSemester?: number;
  status: "DRAFT" | "OPEN" | "CLOSED";
  startsAt: string;
  endsAt: string;
  scope: {
    studentIds?: number[];
    programIds?: number[];
    cohortIds?: number[];
    majorIds?: number[];
    groupCodes?: string[];
  };
  reason?: string;
  createdBy?: number;
  createdAt?: string;
  updatedAt?: string;
  openedBy?: number | null;
  openedAt?: string | null;
  closedBy?: number | null;
  closedAt?: string | null;
  semester?: {
    id: number;
    code: string;
    name: string;
    status?: string;
  };
  period?: {
    id: number;
    code: string;
    kind: string;
    name: string;
    startDate?: string;
    endDate?: string;
  };
  createdByUser?: {
    id: number;
    fullName: string;
  };
  openedByUser?: {
    id: number;
    fullName: string;
  } | null;
  closedByUser?: {
    id: number;
    fullName: string;
  } | null;
  semesterCode?: string;
}

export interface CreateRegistrationWindowRequest {
  ojtSemesterId: number;
  name: string;
  scope: {
    studentIds?: number[];
    programIds?: number[];
    cohortIds?: number[];
    majorIds?: number[];
    groupCodes?: string[];
  };
  startsAt: string;
  endsAt: string;
  reason?: string;
  academicPeriodId?: number;
  requiredRelativeSemester?: number;
}

export interface UpdateRegistrationWindowRequest {
  name?: string;
  endsAt?: string;
  reason?: string;
  status?: "OPEN" | "CLOSED";
}

export interface ListRegistrationWindowsResponse {
  success: boolean;
  data: {
    items: RegistrationWindowItem[];
    total: number;
    page: number;
    limit: number;
  };
}
