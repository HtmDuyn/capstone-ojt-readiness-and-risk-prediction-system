import type { SavedOjtEligibility } from '@/utils/education/savedOjtEligibility';

export type CourseResultStatus =
  "PASSED" | "FAILED" | "IN_PROGRESS" | "WITHDRAWN" | "RECOGNIZED";

export interface StudentCourseResult {
  courseCode: string;
  academicPeriodId: number;
  status: CourseResultStatus;
  score?: number;
  gradePoints?: number;
  grade?: string;
  attemptNumber?: number;
  sourceReference?: string;
}

export interface StudentPlacement {
  cohortId?: number;
  cohortCode?: string;
  groupCode: "A" | "B" | "C" | "D";
  currentAcademicPeriodId?: number;
  entryAcademicPeriodId?: number;
}

export type StudentAcademicStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'GRADUATED' | 'DROPPED_OUT';

export interface StudentAcademicData {
  programId: number;
  phone?: string;
  status?: StudentAcademicStatus;
  placement: StudentPlacement;
  courseResults: StudentCourseResult[];
}

export interface StudentImportRow {
  code: string;
  email: string;
  fullName: string;
  academic: StudentAcademicData;
}

export interface StudentImportPayload {
  kind: "STUDENT";
  idempotencyKey: string;
  rows: StudentImportRow[];
}

export interface ImportPreviewRow {
  currentSemester?: number | null;
  actualSemester?: number | null;
  rowNumber: number;
  code?: string;
  action?: string;
  message?: string;
  errors?: string[];
}

export interface ImportPreviewResponse {
  importId?: number;
  success: boolean;
  created: number;
  updated: number;
  total: number;
  preview: boolean;
  rows: ImportPreviewRow[];
}

export interface ImportCommitResponse {
  importId?: number;
  success: boolean;
  created: number;
  updated: number;
  total: number;
  batchId?: string;
  academicImportId?: string;
  completedOjt202Count?: number;
  ojtAssessment?: { status: 'COMPLETED' | 'NO_EFFECTIVE_CONDITION' | 'FAILED'; checkedCount: number };
  replayed?: boolean;
  students?: { currentSemester?: number | null; actualSemester?: number | null; studentCode: string; email?: string; action: string; emailStatus: string; emailLastError?: string | null; hasPassedOjt202?: boolean; ojt202EligibilityAssigned?: boolean }[];
}

export interface CatalogOption {
  id: number;
  label: string;
  aliases: string[];
  majorCode?: string;
  kind?: string;
  groups?: { groupCode: string; entryAcademicPeriodId: number; curriculumPeriods: { semester: number; academicPeriodId: number }[] }[];
}

export interface AcademicCatalogs {
  programs: CatalogOption[];
  cohorts: CatalogOption[];
  periods: CatalogOption[];
}

export interface ImportedRelation { id: number; code?: string; name?: string; startDate?: string; endDate?: string }
export interface ImportedStudent {
  id: number;
  studentCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: string;
  accountStatus: string;
  hasPassedOjt202?: boolean;
  programId: number | null;
  cohortId: number | null;
  groupCode: string | null;
  entryAcademicPeriodId: number | null;
  currentAcademicPeriodId: number | null;
  actualSemester: number | null;
  enrollmentYear: number | null;
  currentSemester: number | null;
  latestOjtCheck?: {status:'ELIGIBLE'|'NOT_ELIGIBLE'|'REVIEW_REQUIRED';checkedAt:string;isStale:boolean;ojtSemesterId:number} | null;
  calculatedEligibility?: SavedOjtEligibility | null;
  program: (ImportedRelation & { majorName?: string; majorCode?: string; eligibilityCredits?: number | null }) | null;
  cohort: ImportedRelation | null;
  entryAcademicPeriod: ImportedRelation | null;
  currentAcademicPeriod: ImportedRelation | null;
}
export interface ImportedStudentProfile extends ImportedStudent {
  academicProgress?: {
    gpa: number | null;
    gpaScale?: number | null;
    credits: { earned: number; total: number | null; remaining: number | null };
    issues?: string[];
  };
}
export interface StoredCourseResult {
  id: number;
  courseCode: string;
  courseName: string;
  academicPeriodId: number | null;
  periodCode: string | null;
  academicPeriod?: ImportedRelation | null;
  attemptNumber: number;
  status: CourseResultStatus;
  score: number | null;
  gradePoints: number | null;
  grade: string | null;
  sourceReference: string | null;
}
export interface StudentImportBatch {
  id: string;
  sourceAccountBatchId: string | null;
  createdAt: string;
  importedBy: number;
  summary: { total?: number; created?: number; updated?: number };
}
export interface ImportedStudentFilters {
  search: string;
  programId: string;
  cohortId: string;
  status: string;
  importBatchId: string;
}
