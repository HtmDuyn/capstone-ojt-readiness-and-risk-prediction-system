import { pollPendingRead } from '@/utils/shared/pollPendingRead';
import { isAxiosError } from 'axios';
import type { Page, Query } from '@/types/education/api.types';
import API, { apiRequest } from './apiService';
import type { AcademicPeriod, AcademicYear, CreateAcademicPeriodPayload, CreateAcademicYearPayload, OjtSemester, SearchAcademicPeriodsPayload, SearchOjtSemestersPayload } from '@/types/education/academic.types';
import type { AcademicCalendar, SemesterDates } from '@/types/education/academic.types';
import type { Cohort, CourseDemand, DemandReport, ReportPeriod, ReportScope, RetakeClassReport } from '@/types/education/reporting.types';
import type { CurriculumDetailResponse, CurriculumImportPayload, CurriculumImportPreviewResponse, SearchCoursesPayload, SearchCoursesResponse, SearchCurriculaPayload, SearchCurriculaResponse, SearchMajorsPayload, SearchMajorsResponse } from '@/types/education/curriculum.types';
import type { CurriculumDetail } from '@/types/education/curriculum.types';
import type { AcademicCatalogs, CatalogOption } from '@/types/education/import.types';
import { dashboardSummary } from '@/utils/education/educationDashboardSummary';
import type { QueryParams } from '@/types/education/dashboard.types';
import type { SavedOjtEligibility } from '@/utils/education/savedOjtEligibility';
import type { OjtFinalResult } from '@/types/education/ojtWorkflow.types';
import type { ImportCommitResponse, ImportPreviewResponse, StudentImportPayload } from '@/types/education/import.types';
import type { ImportedStudent, ImportedStudentFilters, ImportedStudentProfile, StoredCourseResult, StudentImportBatch } from '@/types/education/import.types';
import type { AssessmentWindow, CreateOjtRuleSetPayload, EligibilityCheck, OjtRuleSetMutationResponse, PublishOjtRuleSetPayload, PublishOjtRuleSetResponse, SearchOjtRuleSetsPayload, SearchOjtRuleSetsResponse, StudentEligibility, UpdateOjtRuleSetPayload } from '@/types/education/eligibility.types';
import type { OjtEligibilityStatus, StudentProgress, StudentSubject, SubjectStatus } from '@/types/education/studentProgress.types';
import { savedOjtProgressLabel } from '@/utils/education/savedOjtEligibility';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { educationRead, educationReadKey, educationReadGeneration } from '@/utils/education/educationReadCache';

export const cleanQuery = (params: Query = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  );
export async function getJson<T>(
  path: string,
  params: Query = {},
  signal?: AbortSignal,
  timeout = 30000,
  ttlMs?: number,
): Promise<T> {
  const cleaned=cleanQuery(params);
  const stableKey=educationReadKey(path,cleaned);
  const catalog=/^\/(academic-years|academic-periods|majors|curricula|cohorts)(\/|$)/.test(path)?5*60_000:60_000;
  return educationRead(stableKey, async requestSignal => {
    const { data } = await API.get<T & { success?: boolean; message?: string }>(path, { params: cleaned, signal: requestSignal, timeout });
    if (data?.success === false) {
      throw new Error(friendlyErrorMessage(data.message, 'Chưa tải được dữ liệu. Vui lòng thử lại.'));
    }
    return data;
  }, signal, ttlMs ?? catalog);
}
export function apiData<T>(response: unknown): T {
  const root = response as { success?: boolean; message?: string; data?: T };
  if (root?.success === false)
    throw new Error(friendlyErrorMessage(root.message, 'Yêu cầu chưa thể hoàn thành. Vui lòng thử lại.'));
  return (root?.data ?? response) as T;
}
export async function getPage<T>(
  path: string,
  params: Query = {},
  signal?: AbortSignal,
  timeout = 30000,
  ttlMs?: number,
): Promise<Page<T>> {
  const result = apiData<Page<T>>(await getJson(path, params, signal, timeout, ttlMs));
  if (!Array.isArray(result?.items))
    throw new Error("Chưa thể tải danh sách lúc này. Vui lòng thử lại.");
  return result;
}
export async function getAllItems<T>(
  path: string,
  params: Query = {},
  signal?: AbortSignal,
  timeout = 30000,
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 1000; page++) {
    const data = await getPage<T>(
      path,
      { ...params, page, limit: 100 },
      signal,
      timeout,
    );
    items.push(...data.items);
    if (items.length >= data.total || data.items.length === 0) return items;
  }
  throw new Error("Danh sách vượt giới hạn tải; hãy thu hẹp bộ lọc.");
}

// ======================================================
// TYPES - ACADEMIC YEAR
// ======================================================

// ======================================================
// TYPES - ACADEMIC PERIOD
// ======================================================

// PATCH chỉ gửi trường thực sự thay đổi.
// Không gửi lại toàn bộ AcademicPeriod.

// ======================================================
// TYPES - OJT
// ======================================================

// ======================================================
// COMMON PAGINATED LIST API
// GET danh sách tài nguyên, phân trang qua query parameters
// ======================================================

const fetchAllListItems = <T>(endpoint: string): Promise<T[]> =>
  getAllItems<T>(endpoint);

// ======================================================
// ACADEMIC YEAR
// ======================================================

// Giữ API đang hoạt động tốt.
const searchAcademicYears = (): Promise<AcademicYear[]> => {
  return fetchAllListItems<AcademicYear>("/academic-years");
};

const createAcademicYear = async (
  payload: CreateAcademicYearPayload,
): Promise<AcademicCalendar> => {
  return apiData<AcademicCalendar>((await API.post('/academic-years', payload)).data);
};

// ======================================================
// ACADEMIC PERIOD - LIST
// Giữ API danh sách đang hoạt động.
// ======================================================

const listAllAcademicPeriods = (): Promise<AcademicPeriod[]> => {
  return fetchAllListItems<AcademicPeriod>("/academic-periods");
};

// ======================================================
// ACADEMIC PERIOD - SEARCH
// GET /api/academic-periods
// ======================================================

const searchAcademicPeriods = async (
  payload: SearchAcademicPeriodsPayload,
  ttlMs?: number,
): Promise<AcademicPeriod[]> =>
  (await getPage<AcademicPeriod>('/academic-periods', { ...payload }, undefined, undefined, ttlMs)).items;

// Tìm chính xác kỳ theo academicYearId và periodCode.
//
// Không dùng includes() hoặc so khớp gần đúng.
// Nếu API tìm kiếm lỗi thì ném lỗi, không tự tạo mới.
const findAcademicPeriod = async (
  academicYearId: number,
  periodCode: string,
): Promise<AcademicPeriod | null> => {
  const limit = 20;

  for (let page = 1; page <= 100; page++) {
    const periods = await searchAcademicPeriods({
      page,
      limit,
      academicYearId,
      search: periodCode,
    }, 0);

    const exactPeriod = periods.find(
      (period) =>
        period.academicYearId === academicYearId &&
        period.periodCode === periodCode,
    );

    if (exactPeriod) {
      return exactPeriod;
    }

    if (periods.length < limit) {
      return null;
    }
  }

  throw new Error("Không thể kiểm tra hết danh sách kỳ học. Vui lòng thử lại.");
};

// ======================================================
// ACADEMIC PERIOD - CREATE
// POST /api/academic-periods
// ======================================================

const createAcademicPeriod = async (
  payload: CreateAcademicPeriodPayload,
): Promise<AcademicPeriod | undefined> => (await API.post<{ data?: AcademicPeriod }>('/academic-periods', payload)).data.data;

// ======================================================
// OJT SEMESTERS
// Giữ nguyên API hiện có.
// ======================================================

const searchOjtSemesters = async (
  payload: SearchOjtSemestersPayload,
): Promise<OjtSemester[]> => {
  const periods = await getAllItems<
    AcademicPeriod & { ojt?: OjtSemester | null }
  >("/academic-periods");
  const terms = periods
    .flatMap((p) => (p.ojt ? [p.ojt] : []))
    .filter(
      (t) =>
        (!payload.academicYearId ||
          t.academicYearId === payload.academicYearId) &&
        (!payload.status || t.status === payload.status) &&
        (!payload.search ||
          (t.name + " " + t.semesterCode)
            .toLowerCase()
            .includes(payload.search.toLowerCase())),
    );
  const unique = [...new Map(terms.map((t) => [t.id, t])).values()];
  return unique.slice(
    (payload.page - 1) * payload.limit,
    payload.page * payload.limit,
  );
};

// ======================================================
// EXPORT
// ======================================================

export const academicService = {
  getOjtGradingCriteria: async () => apiData<{items: Array<{id:number;ojtSemesterId:number|null;effectiveFrom:string|null;effectiveAt:string|null;name:string;criteria:Array<{key:string;label:string;weight:number}>;version:number}>;semesters:Array<{id:number;code:string;name:string;startDate:string;endDate:string;status:string}>;currentOjtSemesterId:number|null}>(await getJson('/ojt-grading-criteria')),
  saveOjtGradingCriteria: async (payload:{name:string;criteria:Array<{key:string;label:string;weight:number}>;reason:string}) => apiData((await API.put('/ojt-grading-criteria',payload)).data),
  getCalendar: async (id: number, signal?: AbortSignal) => apiData<AcademicCalendar>(await getJson(`/academic-years/${id}/calendar`, {}, signal, undefined, 0)),
  updateCalendar: async (id: number, semesters: SemesterDates[], revision: string, blocks?: SemesterDates[], block10?: SemesterDates[]) =>
    apiData<AcademicCalendar>((await API.put(`/academic-years/${id}/calendar`, { semesters, revision, blocks, block10 })).data),
  createAcademicYear,
  searchAcademicYears,

  createAcademicPeriod,
  searchAcademicPeriods,
  findAcademicPeriod,
  listAllAcademicPeriods,

  searchOjtSemesters,
};

export const academicReportingService = {
  retakeClassProposals:async(periodId:number,scope:ReportScope,page:number,signal?:AbortSignal,mode:'CONFIGURED'|'CALCULATED'='CONFIGURED'):Promise<RetakeClassReport>=>{
    const {academicPeriodId,...filters}=scope;
    void academicPeriodId;
    const params={...filters,...(mode==='CALCULATED'?{semesterPeriodId:periodId}:{blockPeriodId:periodId}),page,limit:20};
    const cacheKey=educationReadKey('/retake-class-proposals',params);
    return educationRead(cacheKey,async requestSignal=>{
    try{
      return (await API.get('/retake-class-proposals',{params,signal:requestSignal,timeout:60000})).data.data;
    }catch(error){
      if(requestSignal?.aborted)throw error;
      const code=(error as {code?:string}).code;
      if(code==='ECONNABORTED'||code==='ETIMEDOUT')throw new Error('Tổng hợp nhu cầu mở lớp mất quá thời gian chờ. Vui lòng thử lại hoặc chọn một khóa sinh viên để thu hẹp dữ liệu.');
      const body=(error as {response?:{data?:{errorCode?:string}}}).response?.data;
      if(body?.errorCode==='BLOCK_OUTSIDE_PARENT_SEMESTER')throw new Error('Block 3 phải nằm trong thời gian của kỳ học đã chọn. Vui lòng kiểm tra lịch đã cấu hình.');
      if(body?.errorCode==='CALCULATED_BLOCK_CONFLICT')throw new Error('Học kỳ đã chọn không đủ thời gian cho Block 10 và Block 3. Vui lòng kiểm tra ngày của học kỳ.');
      if(body?.errorCode==='SEMESTER_REQUIRED')throw new Error('Vui lòng chọn kỳ học chính để tự tính lịch Block 3.');
      const messages:Record<string,string>={UPCOMING_SEMESTER_REQUIRED:'Vui lòng chọn học kỳ sắp tới.',BLOCK3_REQUIRED:'Vui lòng chọn kỳ học loại Block 3.',BLOCK_PERIOD_NOT_FOUND:'Không tìm thấy kỳ Block 3 đã chọn.',BLOCK_PARENT_INVALID:'Kỳ Block 3 chưa được gắn đúng với học kỳ chính. Vui lòng đối soát cấu hình.',BLOCK_NOT_OPEN_FOR_PLANNING:'Kỳ Block 3 này không còn ở trạng thái có thể lập kế hoạch.',BLOCK_ALREADY_ENDED:'Kỳ Block 3 đã kết thúc. Vui lòng chọn kỳ sắp tới hoặc đang diễn ra.',BLOCK_DATES_INVALID:'Ngày bắt đầu và kết thúc Block 3 chưa hợp lệ.'};
      throw new Error(messages[body?.errorCode??'']??'Không tải được đề xuất mở lớp. Vui lòng kiểm tra kết nối và thử lại.');
    }
    },signal,30_000);
  },
  cohorts: (signal?: AbortSignal) => getAllItems<Cohort>('/cohorts', {}, signal),
  periods: (signal?: AbortSignal) => getAllItems<ReportPeriod>('/academic-periods', {}, signal),
  courseDemand: (scope: ReportScope, page: number, includeInProgress: boolean, signal?: AbortSignal) =>
    getPage<CourseDemand>('/course-demands', {
      ...scope, page, limit: 20, includeInProgress: String(includeInProgress),
    }, signal) as Promise<DemandReport>,
  exportCourseDemand: async (scope: ReportScope, includeInProgress = false, excludeNonOjtCreditCourses = false) => {
    try {
      const response = await API.get<Blob>('/course-demands/export', {
        params: cleanQuery({ ...scope, includeInProgress: String(includeInProgress), excludeNonOjtCreditCourses: String(excludeNonOjtCreditCourses), format: 'csv' }),
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      // Axios returns JSON error bodies as blobs for a file download request.
      const body = (error as { response?: { data?: unknown } }).response?.data;
      if (body instanceof Blob) {
        let message: string | undefined;
        try { message = JSON.parse(await body.text()).message; } catch { /* Use the original HTTP error. */ }
        if (message) throw new Error(friendlyErrorMessage(message, 'Không thể tải báo cáo lúc này. Vui lòng thử lại.'));
      }
      throw error;
    }
  },
};

interface ImportResource {
  id: number;
  status: string;
  preview: CurriculumImportPreviewResponse['data'];
  result?: Record<string, unknown>;
}
const approvedImports = new Map<string, { id: number; payload: string }>();
const previewCurriculumImport = async (payload: CurriculumImportPayload): Promise<CurriculumImportPreviewResponse> => {
  approvedImports.delete(payload.idempotencyKey);
  const resource = apiData<ImportResource>((await API.post('/curriculum-imports', payload)).data);
  if (!Number.isSafeInteger(resource.id) || resource.id <= 0 || !['VALIDATED', 'COMMITTED'].includes(resource.status) || resource.preview?.preview !== true || !resource.preview.canCommit) {
    throw new Error('Chưa thể xác nhận dữ liệu chương trình đào tạo hợp lệ. Vui lòng kiểm tra lại file và thử lại.');
  }
  if (resource.preview.action !== 'CREATE') throw new Error('Mã chương trình đã tồn tại. Chỉ được import khung mới; không thay thế khung đã nhập.');
  if (approvedImports.size >= 100) approvedImports.delete(approvedImports.keys().next().value!);
  approvedImports.set(payload.idempotencyKey, { id: resource.id, payload: JSON.stringify(payload) });
  return { success: true, data: resource.preview };
};
const commitCurriculumImport = async (payload: CurriculumImportPayload) => {
  const approved = approvedImports.get(payload.idempotencyKey);
  if (!approved || approved.payload !== JSON.stringify(payload)) throw new Error('Cần kiểm tra và xác nhận đúng khung chương trình trước khi import.');
  const resource = apiData<ImportResource>((await API.patch('/curriculum-imports', { id: approved.id, status: 'COMMITTED' })).data);
  if (resource.status !== 'COMMITTED' || !resource.result) throw new Error('Chưa xác nhận được kết quả nhập chương trình đào tạo. Vui lòng tải lại danh sách để kiểm tra.');
  return { success: true, data: resource.result };
};

export const curriculumService = {
  searchMajors: (payload: SearchMajorsPayload) => getJson<SearchMajorsResponse>('/majors', payload as unknown as Record<string, unknown>),
  searchCourses: (payload: SearchCoursesPayload) => getJson<SearchCoursesResponse>('/courses', payload as unknown as Record<string, unknown>),
  searchCurricula: (payload: SearchCurriculaPayload) => getJson<SearchCurriculaResponse>('/curricula', payload as unknown as Record<string, unknown>),
  getCurriculumDetail: (programId: number) => getJson<CurriculumDetailResponse>(`/curricula/${programId}`),
  previewCurriculumImport,
  commitCurriculumImport,
};

const getString = (value: unknown) => value == null ? '' : String(value).trim();
export const resolveCurriculumCourseIds =
      async (
        courseCodes: string[],
        curriculumDetail: CurriculumDetail | null,
      ) => {
        const uniqueCodes =
          Array.from(
            new Set(
              courseCodes
                .map(
                  (code) =>
                    code.trim(),
                )
                .filter(Boolean),
            ),
          );

        const cache =
          new Map<
            string,
            number
          >();

        /*
         * Tận dụng data đã có trên màn hiện tại.
         */
        curriculumDetail?.courses.forEach(
          (course) => {
            cache.set(
              course.courseCode
                .trim()
                .toLowerCase(),
              course.courseId,
            );
          },
        );

        curriculumDetail?.combos.forEach(
          (combo) => {
            combo.courses.forEach(
              (course) => {
                cache.set(
                  course.courseCode
                    .trim()
                    .toLowerCase(),
                  course.courseId,
                );
              },
            );
          },
        );

        const unresolved =
          uniqueCodes.filter(
            (code) =>
              !cache.has(
                code.toLowerCase(),
              ),
          );

        /*
         * Không gọi cùng lúc quá nhiều API.
         */
        const concurrency =
          6;

        for (
          let index = 0;
          index <
          unresolved.length;
          index +=
            concurrency
        ) {
          const batch =
            unresolved.slice(
              index,
              index +
                concurrency,
            );

          const results =
            await Promise.all(
              batch.map(
                async (
                  code,
                ) => {
                  const response =
                    await curriculumService.searchCourses(
                      {
                        page: 1,
                        limit: 20,
                        search:
                          code,
                      },
                    );

                  const found =
                    response.data.items.find(
                      (
                        item,
                      ) =>
                        item.code
                          .trim()
                          .toLowerCase() ===
                        code.toLowerCase(),
                    );

                  if (!found) {
                    throw new Error(
                      `Không tìm thấy môn "${code}" trong danh mục môn học.`,
                    );
                  }

                  return {
                    code,
                    id:
                      found.id,
                  };
                },
              ),
            );

          results.forEach(
            (item) => {
              cache.set(
                item.code.toLowerCase(),
                item.id,
              );
            },
          );
        }

        return cache;
      };

    /* =====================================================
       PARSE WORKBOOK
       ===================================================== */

type DataObject = Record<string, unknown>;

const asObject = (value: unknown): DataObject | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as DataObject)
    : null;

const text = (value: unknown): string =>
  value === undefined || value === null ? "" : String(value).trim();

const positiveId = (value: unknown): number | undefined => {
  const raw = text(value);
  if (!raw) return undefined;

  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
};

const buildOption = (
  id: number | undefined,
  candidates: unknown[],
): CatalogOption | null => {
  if (!id) return null;

  const aliases = [...new Set(candidates.map(text).filter(Boolean))];

  return {
    id,
    label: aliases[0] || `ID ${id}`,
    aliases,
  };
};

const uniqueOptions = (
  options: Array<CatalogOption | null>,
): CatalogOption[] => {
  const map = new Map<number, CatalogOption>();

  for (const option of options) {
    if (!option) continue;

    const existing = map.get(option.id);

    if (existing) {
      existing.aliases = [...new Set([...existing.aliases, ...option.aliases])];
    } else {
      map.set(option.id, option);
    }
  }

  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, "vi"));
};

export const loadAcademicCatalogs = async (): Promise<AcademicCatalogs> => {
  const [curricula, cohorts, periods] = await Promise.all([
    getAllItems<DataObject>("/curricula", { status: 'PUBLISHED' }),
    getAllItems<DataObject>("/cohorts"),
    getAllItems<DataObject>("/academic-periods"),
  ]);

  const programs = uniqueOptions(
    curricula.map((item) => {
      const program = asObject(item.program);

      // GET /curricula trả id là ProgramID.
      const option = buildOption(
        positiveId(item.id) ??
          positiveId(item.programId) ??
          positiveId(program?.id),
        [
          [program?.code ?? item.code ?? item.programCode, program?.name ?? item.name ?? item.programName].map(text).filter(Boolean).join(' — '),
          program?.name,
          program?.code,
          item.name,
          item.code,
          item.programName,
          item.programCode,
        ],
      );
      return option ? { ...option, majorCode: text(item.majorCode ?? program?.majorCode) } : null;
    }),
  );

  const cohortOptions = uniqueOptions(
    cohorts.filter(item => item.status !== 'ARCHIVED').map((item) => {
      const option = buildOption(positiveId(item.id), [
        item.cohortCode,
        item.code,
        item.cohortName,
        item.name,
      ]);
      return option ? { ...option, groups: Array.isArray(item.groups) ? item.groups as NonNullable<CatalogOption['groups']> : [] } : null;
    }),
  );

  const periodOptions = uniqueOptions(
    periods.map((item) => {
      const code = text(item.periodCode);

      const readableCode = code.replace(
        /^(FALL|SPRING|SUMMER)(\d{4})$/i,
        (_match, term: string, year: string) => `${term} ${year}`,
      );

      const option = buildOption(positiveId(item.id), [item.name, code, readableCode]);
      return option ? { ...option, kind: text(item.kind) } : null;
    }),
  );

  if (!programs.length || !cohortOptions.length || !periodOptions.length) {
    throw new Error(
      "Chưa tải đủ danh mục chương trình đào tạo, khóa hoặc kỳ học. Vui lòng tải lại trang để thử lại.",
    );
  }

  return {
    programs,
    cohorts: cohortOptions,
    periods: periodOptions,
  };
};

export const educationOverviewService = {
  async load(scope: QueryParams = {}, signal?: AbortSignal) {
    try {
      return apiData<Row>(await getJson('/students/overview', scope, signal));
    } catch (error) {
      const response = (error as { response?: { status?: number; data?: { errorCode?: string; message?: string } } })?.response;
      const missingOverviewRoute = response?.status === 404 || (
        response?.status === 400 && response.data?.errorCode === 'INVALID_ACADEMIC_INPUT' &&
        response.data.message === 'id must be a positive integer.'
      );
      if (!missingOverviewRoute) throw error;

      // Keep local development and older deployed backends working during a
      // staggered deploy. Newer backends use the compact aggregate endpoint.
      type OverviewStudent = {
        id: number;
        accountStatus: string;
        cohortId: number | null;
        program?: { majorId?: number | null } | null;
        currentAcademicPeriodId?: number | null;
        cohort?: { id: number; name: string; code: string } | null;
        calculatedEligibility?: SavedOjtEligibility | null;
      };
      const students = (await getAllItems<OverviewStudent>('/students', {
        status: 'ACTIVE', ...(scope.majorId ? { majorId: scope.majorId } : {}),
      }, signal)).filter(student => student.accountStatus === 'ACTIVE');
      const scopedStudents = students.filter(student =>
        (!scope.academicPeriodId || String(student.currentAcademicPeriodId) === String(scope.academicPeriodId))
        && (!scope.majorId || String(student.program?.majorId) === String(scope.majorId)));
      signal?.throwIfAborted();
      const rows = scopedStudents.map(student => {
        const saved = student.calculatedEligibility;
        const status = saved && !saved.isStale ? saved.status : undefined;
        const category = !saved || saved.isStale ? 'AWAITING_CONFIRMATION' : status === 'REVIEW_REQUIRED' ? 'INSUFFICIENT_DATA' : status;
        return { studentId: student.id, cohortId: student.cohortId, category,
          evaluation: { status: status ?? 'NOT_CHECKED' }, officialStale: saved?.isStale ?? false };
      });
      const data = dashboardSummary([{
        rows,
        cohorts: scopedStudents.flatMap(student => student.cohort ? [{ CohortID: student.cohort.id, Name: student.cohort.name, CohortCode: student.cohort.code }] : []),
      }]);
      const staleCount = scopedStudents.filter(student => student.calculatedEligibility?.isStale).length;
      return { ...data, unavailableProfiles: 0,
        warning: staleCount ? `${staleCount} kết quả đã cũ do dữ liệu học vụ thay đổi. Cần xét lại trước khi sử dụng.` : '',
      };
    }
  },
};

export const educationOjtWorkflowService = {
  getFinalResults: (query: Query, signal?: AbortSignal) =>
    getPage<OjtFinalResult>('/ojt-results', query, signal),
};

const sendImportRequest = <T>(
  payload: unknown,
  method: 'POST' | 'PATCH' = 'POST',
): Promise<T> => apiRequest<T>('/student-imports', { method, body: JSON.stringify(payload) }, undefined, 120_000);

interface StudentImportResource {
  id: number;
  status: string;
  preview: Omit<ImportPreviewResponse, 'success'>;
  result?: Omit<ImportCommitResponse, 'success'>;
  students?: ImportCommitResponse['students'];
}

export const importService = {
  getStudentImport: async (id: number, signal?: AbortSignal): Promise<ImportCommitResponse> => {
    const resource = apiData<StudentImportResource>(await getJson(`/student-imports/${id}`, {}, signal));
    if (resource.status !== 'COMMITTED' || !resource.result) throw new Error('Đợt nhập chưa hoàn tất.');
    return { ...resource.result, importId: resource.id, students: resource.students, success: true };
  },
  listImportedStudents: (filters: ImportedStudentFilters, page: number, signal?: AbortSignal) =>
    getPage<ImportedStudent>('/students', { ...filters, page, limit: 20 }, signal),
  listStudentImportBatches: (signal?: AbortSignal) =>
    getAllItems<StudentImportBatch>('/academic-imports', { kind: 'STUDENT', status: 'COMPLETED' }, signal),
  getImportedStudent: async (id: number, signal?: AbortSignal) =>
    apiData<ImportedStudentProfile>(await getJson(`/students/${id}`, { include: 'academicProgress' }, signal)),
  getStoredCourseResults: async (id: number, page: number, signal?: AbortSignal) =>
    apiData<{ courseResults: import('@/types/education/api.types').Page<StoredCourseResult> }>(
      await getJson(`/students/${id}`, { include: 'courseResults', resultsPage: page, resultsLimit: 20 }, signal),
    ).courseResults,
  previewStudentImport: async (payload: StudentImportPayload): Promise<ImportPreviewResponse> => {
    const response = await sendImportRequest<unknown>(
      { idempotencyKey: payload.idempotencyKey, rows: payload.rows },
    );
    const resource = apiData<StudentImportResource>(response);
    if (resource.status !== 'VALIDATED' || resource.preview?.preview !== true)
      throw new Error('Chưa thể xác nhận dữ liệu sinh viên hợp lệ. Vui lòng kiểm tra lại file và thử lại.');
    return { ...resource.preview, success: true, importId: resource.id };
  },

  commitStudentImport: async (importId: number): Promise<ImportCommitResponse> => {
    const response = await sendImportRequest<unknown>(
      { id: importId, status: 'COMMITTED' }, 'PATCH',
    );
    const resource = apiData<StudentImportResource>(response);
    if (resource.status !== 'COMMITTED' || !resource.result)
      throw new Error('Chưa xác nhận được kết quả nhập dữ liệu sinh viên. Vui lòng tải lại danh sách để kiểm tra.');
    return { ...resource.result, importId: resource.id, students: resource.students, success: true };
  },
};

// The backend reads academic history, evaluates the active condition, saves the result,
// and refreshes the QHDN roster in the same transaction.
export const OJT_ELIGIBILITY_RESULTS_ENDPOINT = '/ojt-eligibility-results';
export const loadSavedOjtEligibilityResults = (signal?: AbortSignal) => getAllItems<SavedOjtEligibility & { studentId: number }>(OJT_ELIGIBILITY_RESULTS_ENDPOINT, {}, signal);
export type OjtAssessmentSummary = {
  checkedCount: number;
  savedCount: number;
  eligibleCount: number;
  notEligibleCount: number;
  reviewRequiredCount: number;
  assignedCount: number;
  waitingCount: number;
  excludedPassedOjt202Count: number;
};
export async function runOjtEligibilityAssessment(): Promise<OjtAssessmentSummary> {
  const response = await API.post<{ success: boolean; message?: string; data?: OjtAssessmentSummary }>(OJT_ELIGIBILITY_RESULTS_ENDPOINT, {});
  if (response.data.success !== true || !response.data.data)
    throw new Error(friendlyErrorMessage(response.data.message, 'Chưa nhận được kết quả xét OJT từ máy chủ.'));
  return response.data.data;
}
export const loadStudentAcademicCredits = async (studentId: number, signal?: AbortSignal): Promise<number | null> => {
  const profile = apiData<ImportedStudentProfile>(await getJson(`/students/${studentId}`, { section: 'academicProgress' }, signal));
  const earned = profile.academicProgress?.credits?.earned;
  return typeof earned === 'number' && Number.isFinite(earned) ? earned : null;
};
const GPA_BATCH_SIZE = 20;
const readGpaSummaries = async (ids: number[], signal?: AbortSignal) =>
  apiData<{ pendingIds?:number[]; items: Array<{ studentId: number; gpa: number | null; gpaScale: number | null; earnedCredits: number | null; totalCredits: number | null }> }>(
    await getJson('/students/gpa-summaries', { ids: ids.join(',') }, signal, 10_000, 0),
  );
const getGpaSummaries=(ids:number[],signal?:AbortSignal)=>pollPendingRead(ids,batch=>readGpaSummaries(batch,signal),signal);
export const loadStudentAcademicCreditsBatch = async (studentIds: number[], signal?: AbortSignal): Promise<Map<number, number | null>> => {
  const ids = [...new Set(studentIds)].filter(id => Number.isSafeInteger(id) && id > 0);
  const summaries = new Map<number, number | null>();
  for (let offset = 0; offset < ids.length; offset += GPA_BATCH_SIZE) {
    const response = await getGpaSummaries(ids.slice(offset, offset + GPA_BATCH_SIZE), signal);
    for (const item of response.items) summaries.set(Number(item.studentId), item.earnedCredits);
  }
  return summaries;
};
export type CurrentOjtRule = { id: number; version: number; minCredits: number; issuingDocument: string; effectiveFrom: string; isEffective: boolean; createdAt?: string | null; createdByName?: string | null };
export const loadOjtConditions = async (signal?: AbortSignal): Promise<CurrentOjtRule[]> =>
  apiData<CurrentOjtRule[]>(await getJson('/ojt-conditions', {}, signal));
export const createOjtCondition = async (minCredits: number, issuingDocument: string, effectiveFrom: string): Promise<CurrentOjtRule> =>
  apiData<CurrentOjtRule>((await API.post('/ojt-conditions', { minCredits, issuingDocument, effectiveFrom })).data);
export const latestEffectiveOjtRule = (conditions: CurrentOjtRule[]) => conditions
  .filter(condition => condition.isEffective)
  .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom) || b.version - a.version)[0] ?? null;
export type OjtPolicyPreview = { allowed: boolean; token: string; programs: { programId: number; code: string; name: string; status: string; reasons: string[] }[] };
export const previewOjtPolicy = async (minCredits: number, maxUnpassedCourses: number) =>
  apiData<OjtPolicyPreview>((await API.post('/ojt-condition-policy/preview', { minCredits, maxUnpassedCourses })).data);
export const publishOjtPolicy = async (minCredits: number, maxUnpassedCourses: number, token: string) =>
  apiData<CurrentOjtRule>((await API.post('/ojt-condition-policy', { minCredits, maxUnpassedCourses, token })).data);


/* =========================================================
   COMMON
   ========================================================= */

export class OjtEligibilityApiError extends Error {
  status: number;
  errorCode?: string;
  data?: unknown;

  constructor(
    message: string,
    status: number,
    errorCode?: string,
    data?: unknown,
  ) {
    super(message);

    this.name = "OjtEligibilityApiError";
    this.status = status;
    this.errorCode = errorCode;
    this.data = data;
  }
}

const requestJson = async <T>(
  path: string,
  options: RequestInit = {},
): Promise<T> => {
  try {
    const { data } = await API.request<T>({
      url: path.replace(/^\/api(?=\/)/, ''),
      method: options.method,
      data: options.body,
    });
    return data;
  } catch (error) {
    if (!isAxiosError<{ errorCode?: string; data?: unknown }>(error)) throw error;
    throw new OjtEligibilityApiError(
      error.message,
      error.response?.status ?? 0,
      error.response?.data?.errorCode,
      error.response?.data?.data,
    );
  }
};

const postJson = <T>(path: string, body: unknown) =>
  requestJson<T>(path, {
    method: "POST",
    body: JSON.stringify(body),
  });

const patchJson = <T>(path: string, body: unknown) =>
  requestJson<T>(path, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

/* =========================================================
   TYPES
   ========================================================= */

/* =========================================================
   CREATE RULE SET
   ========================================================= */

/* =========================================================
   SEARCH RULE SET
   ========================================================= */

/* =========================================================
   UPDATE RULE SET
   ========================================================= */

/* =========================================================
   PUBLISH RULE SET
   ========================================================= */

/* =========================================================
   API METHODS
   ========================================================= */

const searchRuleSets = (payload: SearchOjtRuleSetsPayload) =>
  getJson<SearchOjtRuleSetsResponse>(
    "/ojt-rule-sets",
    cleanQuery({
      ...payload,
      ...(payload.status === "ALL" ? { status: undefined } : {}),
    }),
  );

const createRuleSet = (payload: CreateOjtRuleSetPayload) =>
  postJson<OjtRuleSetMutationResponse>("/api/ojt-rule-sets", payload);

const updateRuleSet = ({ ruleSetId, ...payload }: UpdateOjtRuleSetPayload) =>
  patchJson<OjtRuleSetMutationResponse>(
    "/api/ojt-rule-sets",
    { id: ruleSetId, ...payload },
  );
const publishRuleSet = ({ ruleSetId }: PublishOjtRuleSetPayload) =>
  patchJson<PublishOjtRuleSetResponse>(
    "/api/ojt-rule-sets",
    { id: ruleSetId, status: "PUBLISHED" },
  );

/* =========================================================
   EXPORT
   ========================================================= */

async function saveAssessmentWindow(semesterId: number, payload: { blockPeriodId: number; opensAt: string; closesAt: string; reason: string }) {
  const existing = await getPage<AssessmentWindow>("/assessment-windows", { ojtSemesterId: semesterId, page: 1, limit: 1 });
  return apiData<AssessmentWindow>(await requestJson("/api/assessment-windows", {
    method: existing.total ? "PATCH" : "POST",
    body: JSON.stringify({ ...payload, ...(existing.total ? { id: semesterId } : { ojtSemesterId: semesterId }) }),
  }));
}

export const ojtEligibilityService = {
  searchRuleSets,
  createRuleSet,
  updateRuleSet,
  publishRuleSet,
  getStudentEligibility: async (studentId: number, ojtSemesterId: number, signal?: AbortSignal) =>
    apiData<{ eligibility: StudentEligibility }>(await getJson(`/students/${studentId}`, { include: "eligibility", ojtSemesterId }, signal)).eligibility,
  history: async (studentId: number, ojtSemesterId: number, page = 1, signal?: AbortSignal) =>
    apiData<{ eligibilityChecks: import("@/types/education/api.types").Page<EligibilityCheck> }>(await getJson(`/students/${studentId}`, { include: "eligibilityChecks", ojtSemesterId, checksPage: page, checksLimit: 10 }, signal)).eligibilityChecks,
  assessment: async (semesterId: number, signal?: AbortSignal) =>
    (await getPage<AssessmentWindow>("/assessment-windows", { ojtSemesterId: semesterId, page: 1, limit: 1 }, signal)).items[0] ?? null,
  saveAssessment: async (semesterId: number, payload: { blockPeriodId: number; opensAt: string; closesAt: string; reason: string }) =>
    saveAssessmentWindow(semesterId, payload),
  openAssessment: async (semesterId: number, reason: string) =>
    apiData<AssessmentWindow>(await patchJson("/api/assessment-windows", { id: semesterId, status: "OPEN", reason, resultsFinalized: true })),
};

type Row = Record<string, any>;
const progressText = (value: unknown) =>
  value === undefined || value === null || value === "" ? "—" : String(value);
const number = (value: unknown): number | null =>
  value === null || value === undefined
    ? null
    : Number.isFinite(Number(value))
      ? Number(value)
      : null;
async function loadStudent(
  row: Row,
  curricula: Map<number, Promise<Row>>,
  savedResults: Map<number, SavedOjtEligibility>,
  signal?: AbortSignal,
): Promise<StudentProgress> {
  // The program ID is already available in the list row. Start loading its
  // curriculum while the heavier student profile/history request is in flight.
  let curriculumRequest: Promise<Row | null> | null = null;
  let curriculumWarning = "";
  const listedProgramId = number(row.programId);
  if (listedProgramId) {
    if (!curricula.has(listedProgramId))
      curricula.set(listedProgramId, getJson(`/curricula/${listedProgramId}`, {}, signal)
        .then(response => apiData<Row>(response)));
    curriculumRequest = curricula.get(listedProgramId)!.catch(() => {
      curriculumWarning = "Không tải được khung chương trình để hiển thị kỳ khuyến nghị và môn tiên quyết.";
      return null;
    });
  }
  const profile = apiData<Row>(await getJson(`/students/${row.id}`, { include: 'academicProgress,courseResults', resultsLimit: 100 }, signal));
  const progress = profile.academicProgress ?? {},
    program = profile.program ?? {},
    credits = progress.credits ?? {};
  let curriculum: Row | null = null;
  const programId = profile.programId ?? program.id;
  if (programId && !curriculumRequest) {
    if (!curricula.has(programId))
      curricula.set(
        programId,
        getJson(`/curricula/${programId}`, {}, signal).then((response) =>
          apiData<Row>(response),
        ),
      );
    curriculumRequest = curricula.get(programId)!.catch(() => {
      curriculumWarning = "Không tải được khung chương trình để hiển thị kỳ khuyến nghị và môn tiên quyết.";
      return null;
    });
  }
  if (curriculumRequest) curriculum = await curriculumRequest;
  const first = profile.courseResults;
  const attempts: Row[] = [...(first?.items ?? [])];
  // Results are a paginated section of the student profile.
  for (let page = (first?.page ?? 1) + 1; attempts.length < (first?.total ?? 0); page++) {
    const next = apiData<Row>(await getJson(`/students/${row.id}`, {
      include: "courseResults", resultsPage: page, resultsLimit: first.limit,
    }, signal)).courseResults;
    if (!next?.items?.length) throw new Error("Không tải đủ kết quả học tập của sinh viên.");
    attempts.push(...next.items);
  }
  const requirements: Row[] = progress.requirements ?? [];
  const subjects: StudentSubject[] = requirements.map((required: Row) => {
    const matching = attempts.filter((a) =>
      required.choices?.includes(a.courseId),
    );
    const result =
      matching.find((a) =>
        progress.gpaCourses?.some((g: Row) => g.resultId === a.id),
      ) ?? matching[0];
    const course = curriculum?.courses?.find(
      (c: Row) => c.courseId === required.courseId,
    );
    const prerequisiteIds: number[] = (curriculum?.prerequisites ?? [])
      .filter((g: Row) => g.courseId === required.courseId)
      .flatMap((g: Row) => g.prerequisiteCourseIds ?? []);
    const prerequisite = prerequisiteIds.map(
      (id) =>
        curriculum?.courses?.find((c: Row) => c.courseId === id)?.courseCode ??
        String(id),
    );
    const status: SubjectStatus = required.completed
      ? "Passed"
      : result?.status === "FAILED"
        ? "Not Passed"
        : result?.status === "IN_PROGRESS"
          ? "In Progress"
          : result
            ? "Chưa xác định"
            : "Not Started";
    return {
      id: String(required.id),
      curriculumSemester: number(course?.semester),
      actualTerm: progressText(result?.academicPeriod?.name ?? result?.periodName ?? result?.periodCode),
      code: progressText(required.courseCode),
      name: progressText(required.name),
      credits: number(required.credits),
      grade: number(result?.score),
      status,
      prerequisite,
    };
  });
  const official = profile.officialEligibility;
  const decision = profile.officialDecision;
  const saved = savedResults.get(Number(profile.id));
  const eligibilityStatus: OjtEligibilityStatus = saved ? savedOjtProgressLabel(saved) :
    official?.isStale
      ? "Cần xét lại"
      : decision === "ELIGIBLE"
      ? "Đủ điều kiện"
      : decision === "NOT_ELIGIBLE"
        ? "Chưa đủ điều kiện"
        : decision === "REVIEW_REQUIRED"
          ? "Chưa đủ dữ liệu"
        : "Chưa có kết quả";
  return {
    id: String(profile.id),
    studentCode: progressText(profile.studentCode),
    fullName: progressText(profile.fullName),
    cohort: progressText(profile.cohort?.code ?? profile.cohortCode),
    curriculumCode: progressText(program.code),
    currentCurriculumSemester: number(profile.currentSemester),
    actualSemester: number(profile.actualSemester),
    courseSemesterTag: number(profile.courseSemesterTag),
    currentTerm: progressText(profile.systemCurrentAcademicPeriod?.name),
    currentTermStartDate: profile.systemCurrentAcademicPeriod?.startDate ?? null,
    gpa: number(progress.gpa),
    gpaScale: number(progress.gpaScale),
    gpaLoaded: true,
    completedCredits: number(credits.earned),
    totalCredits: number(credits.total ?? program.totalCredits),
    plannedOjtTerm: "—",
    currentEstimatedOjtTerm: "—",
    delayTerms: null,
    progressStatus: "Chưa xác định",
    eligibilityStatus,
    eligibilitySource: saved ? (saved.source ?? 'BACKEND') : official || ['ELIGIBLE', 'NOT_ELIGIBLE', 'REVIEW_REQUIRED'].includes(decision) ? 'OFFICIAL' : null,
    subjects,
    courseHistory: attempts.map((attempt: Row) => ({
      id: String(attempt.id),
      code: progressText(attempt.courseCode),
      name: progressText(attempt.courseName),
      academicPeriod: progressText(attempt.academicPeriod?.name ?? attempt.periodName ?? attempt.periodCode ?? attempt.academicPeriodId),
      attemptNumber: Number(attempt.attemptNumber),
      status: String(attempt.status ?? ''),
      score: number(attempt.score),
      grade: attempt.grade == null ? null : String(attempt.grade),
    })),
    dataWarning:
      [
        curriculumWarning,
        progress.issues?.length
          ? "Dữ liệu học vụ chưa đầy đủ: " + progress.issues.join(", ")
          : "",
      ]
        .filter(Boolean)
        .join(" ") || undefined,
  };
}
let progressRows = new Map<number, Row>();
let progressSavedResults = new Map<number, SavedOjtEligibility>();
let progressCurricula = new Map<number, Promise<Row>>();
let progressDetailCache = new Map<number, Promise<StudentProgress>>();
export type StudentGpaSummary = {
  gpa: number | null; gpaScale: number | null;
  completedCredits: number | null; totalCredits: number | null;
};
let progressSession: string | null = null;
let progressGeneration = -1;

function progressSummary(row: Row): StudentProgress {
  const saved = row.calculatedEligibility as SavedOjtEligibility | null | undefined;
  const freshSaved = saved && !saved.isStale ? saved : undefined;
  const gpaLoaded = row.gpaLoaded === true;
  return {
    id: String(row.id),
    studentCode: progressText(row.studentCode),
    fullName: progressText(row.fullName),
    cohort: progressText(row.cohort?.code ?? row.cohortCode),
    curriculumCode: progressText(row.program?.code),
    currentCurriculumSemester: number(row.currentSemester),
    actualSemester: number(row.actualSemester),
    courseSemesterTag: number(row.courseSemesterTag),
    currentTerm: progressText(row.systemCurrentAcademicPeriod?.name),
    currentTermStartDate: row.systemCurrentAcademicPeriod?.startDate ?? null,
    gpa: gpaLoaded ? number(row.cachedGpa) : null,
    gpaScale: gpaLoaded ? number(row.cachedGpaScale) : null,
    gpaLoaded,
    completedCredits: gpaLoaded ? number(row.cachedEarnedCredits) : null,
    totalCredits: (gpaLoaded ? number(row.cachedTotalCredits) : null) ?? number(row.program?.totalCredits),
    plannedOjtTerm: '—',
    currentEstimatedOjtTerm: '—',
    delayTerms: null,
    progressStatus: 'Chưa xác định',
    eligibilityStatus: savedOjtProgressLabel(saved ?? undefined),
    eligibilitySource: saved?.source ?? (saved ? 'BACKEND' : null),
    subjects: [],
    detailsLoaded: false,
    unpassedCourseCount: freshSaved?.unpassedCourseCount ?? null,
  };
}

export const studentProgressService = {
  async loadAll(signal?: AbortSignal,retries=1): Promise<StudentProgress[]> {
    const token = localStorage.getItem('ojt_auth_token');
    const generation=educationReadGeneration();
    const rows = await getAllItems<Row>('/students/progress', {}, signal);
    signal?.throwIfAborted();
    if(token!==localStorage.getItem('ojt_auth_token'))throw new DOMException('Session changed','AbortError');
    if(generation!==educationReadGeneration()){
      if(retries>0)return studentProgressService.loadAll(signal,retries-1);
      throw new Error('Dữ liệu vừa thay đổi. Vui lòng tải lại danh sách sinh viên.');
    }
    progressGeneration=generation;
    progressSession = token;
    progressRows = new Map(rows.map(row => [Number(row.id), row]));
    progressSavedResults = new Map(rows.flatMap(row => row.calculatedEligibility
      ? [[Number(row.id), row.calculatedEligibility as SavedOjtEligibility] as const]
      : []));
    progressCurricula = new Map();
    progressDetailCache = new Map();
    return rows.map(progressSummary);
  },

  async loadGpa(studentIds: number[], signal: AbortSignal,
    publish: (ids: number[], values: Map<number, StudentGpaSummary>) => void) {
    if (progressSession !== localStorage.getItem('ojt_auth_token')) {
      throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng tải lại danh sách sinh viên.');
    }
    const ids = [...new Set(studentIds)].filter(id => progressRows.has(id));
    for (let offset = 0; offset < ids.length; offset += GPA_BATCH_SIZE) {
      signal.throwIfAborted();
      const batch = ids.slice(offset, offset + GPA_BATCH_SIZE);
      const { items } = await getGpaSummaries(batch, signal);
      signal.throwIfAborted();
      publish(batch, new Map(items.map(item => [Number(item.studentId), {
        gpa: number(item.gpa), gpaScale: number(item.gpaScale),
        completedCredits: number(item.earnedCredits), totalCredits: number(item.totalCredits),
      }])));
    }
  },

  async loadDetails(studentId: number): Promise<StudentProgress> {
    if (progressSession !== localStorage.getItem('ojt_auth_token')) {
      throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng tải lại danh sách sinh viên.');
    }
    if(progressGeneration!==educationReadGeneration())await studentProgressService.loadAll();
    const cached = progressDetailCache.get(studentId);
    if (cached) return cached;
    const row = progressRows.get(studentId);
    if (!row) throw new Error('Không tìm thấy sinh viên trong danh sách hiện tại.');

    const generation=educationReadGeneration(),session=progressSession;
    const request = loadStudent(row, progressCurricula, progressSavedResults)
      .then(student => {
        if(session!==localStorage.getItem('ojt_auth_token'))throw new DOMException('Session changed','AbortError');
        if(generation!==educationReadGeneration())return studentProgressService.loadDetails(studentId);
        return {
        ...student,
        detailsLoaded: true,
        unpassedCourseCount: student.subjects.filter(subject => subject.status === 'Not Passed').length,
      };})
      .catch(error => {
        if(progressDetailCache.get(studentId)===request)progressDetailCache.delete(studentId);
        throw error;
      });
    progressDetailCache.set(studentId, request);
    return request;
  },
};
