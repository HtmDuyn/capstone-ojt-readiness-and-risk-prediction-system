export const AUDIT_ENTITIES: Record<string, string> = {
  Users: 'Tài khoản', Accounts: 'Tài khoản', Students: 'Hồ sơ sinh viên',
  Enterprises: 'Doanh nghiệp', EnterpriseUsers: 'Tài khoản doanh nghiệp',
  InternshipPositions: 'Vị trí thực tập', InternshipAssignments: 'Phân công thực tập',
  InternshipEvaluations: 'Đánh giá thực tập', InternshipTaskBatch: 'Đợt giao nhiệm vụ',
  InternshipTasks: 'Nhiệm vụ thực tập', StudentEnterpriseCoordination: 'Điều phối sinh viên',
  TaskProgressUpdates: 'Bài nộp nhiệm vụ thực tập',
  AcademicYears: 'Năm học', AcademicPeriods: 'Kỳ học', Cohorts: 'Khóa sinh viên',
  TrainingPrograms: 'Chương trình đào tạo', ProgramCourses: 'Môn học trong chương trình',
  Courses: 'Môn học', Specializations: 'Chuyên ngành', ProgramCombos: 'Combo môn học',
  StudentAcademicPlacements: 'Phân nhóm học vụ', StudentCourseResults: 'Kết quả học tập',
  AcademicImportBatches: 'Đợt nhập dữ liệu học vụ', AccountImportBatches: 'Đợt nhập tài khoản',
  AcademicImportRequests: 'Yêu cầu nhập dữ liệu học vụ',
  AcademicAlertNotificationBatches: 'Đợt gửi cảnh báo học vụ', EmailOutbox: 'Email hệ thống',
  OJTSemesters: 'Kỳ thực tập OJT', OJTRuleSets: 'Bộ quy tắc xét điều kiện OJT',
  OJTEligibilityCheckRuns: 'Đợt xét điều kiện OJT', OJTEligibilityChecks: 'Kết quả xét điều kiện OJT',
  EligibilityCheckRuns: 'Đợt xét điều kiện OJT', EligibilityChecks: 'Kết quả xét điều kiện OJT',
  OJTEligibilityResultBatches: 'Đợt lưu kết quả xét điều kiện OJT',
  StudentOJTEligibility: 'Trạng thái điều kiện OJT', EligibleStudentHandoffs: 'Đợt bàn giao sinh viên',
  EligibleStudentHandoffBatches: 'Đợt bàn giao sinh viên',
  OJTRegistrationWindows: 'Đợt đăng ký OJT', OJTRegistrationExceptions: 'Ngoại lệ đăng ký OJT',
  OJTRegistrations: 'Hồ sơ đăng ký OJT', OJTResults: 'Kết quả thực tập',
  OJTAdvisorySchedules: 'Lịch tư vấn lộ trình OJT', OJTAdvisoryRuns: 'Đợt tư vấn lộ trình OJT',
  OjtCompletionCertificates: 'Chứng nhận hoàn thành OJT', AssessmentTemplates: 'Bộ tiêu chí đánh giá OJT',
  ProgramOJTGradeMappings: 'Quy đổi điểm thực tập', RecruitmentPosts: 'Tin tuyển dụng',
  RecruitmentWindows: 'Đợt tuyển dụng OJT', RecruitmentCampaigns: 'Chiến dịch tuyển dụng OJT',
  JobApplications: 'Hồ sơ ứng tuyển', ComboRegistrationWindows: 'Đợt đăng ký combo',
  StudentComboChoices: 'Lựa chọn combo', StudentCVFiles: 'Hồ sơ CV sinh viên',
  StudentCVExtractions: 'Kết quả phân tích CV',
  CVs: 'Hồ sơ CV sinh viên', Notifications: 'Thông báo',
  JobMatchingSettings: 'Cấu hình AI',
};

export function entityLabel(entityType: string): string {
  const normalized = entityType.replace(/[_\s-]/g, '').toLowerCase();
  return Object.entries(AUDIT_ENTITIES).find(([key]) => key.toLowerCase() === normalized)?.[1]
    || 'Đối tượng khác';
}

export const AUDIT_ACTIONS: Record<string, string> = {
  LOGIN: 'Đăng nhập', LOGOUT: 'Đăng xuất',
  CHANGE_PASSWORD: 'Đổi mật khẩu', RESET_PASSWORD: 'Đặt lại mật khẩu',
  ASSIGN: 'Phân công thực tập', ASSIGNMENT_STATUS: 'Cập nhật trạng thái thực tập',
  COORDINATE: 'Điều phối sinh viên', ENTERPRISE_DECISION: 'Doanh nghiệp phản hồi tiếp nhận',
  ENTERPRISE_DELETE: 'Xóa vĩnh viễn tin tuyển dụng',
  SUBMIT_EVALUATION: 'Nộp đánh giá thực tập', UPDATE_EVALUATION: 'Cập nhật đánh giá thực tập',
  RESET_DEMO_PASSWORD: 'Đặt lại mật khẩu tài khoản demo', SEED_DEMO: 'Khởi tạo dữ liệu demo',
  CREATE: 'Tạo mới', UPDATE: 'Cập nhật', DELETE: 'Xóa', SOFT_DELETE: 'Ngừng hoạt động / Xóa mềm',
  UPDATE_ACCOUNT: 'Cập nhật tài khoản', UPDATE_PROFILE: 'Cập nhật hồ sơ',
  UPDATE_OWN_PROFILE: 'Cập nhật hồ sơ cá nhân', REQUEST_PASSWORD_RESET: 'Yêu cầu đặt lại mật khẩu',
  ALLOW_SEMESTER_EXCEPTION: 'Cho phép ngoại lệ học kỳ', APPLY: 'Ứng tuyển',
  APPLY_COMBO_CHOICE: 'Áp dụng lựa chọn combo', ASSIGN_TASKS: 'Giao nhiệm vụ',
  CHECK_AND_UPDATE: 'Xét và cập nhật điều kiện OJT', CLOSE: 'Đóng',
  CLOSE_ASSESSMENT: 'Đóng đợt xét điều kiện', CLOSE_COMBO_WINDOW: 'Đóng đăng ký combo',
  CONFIGURE: 'Thiết lập', CONFIGURE_ASSESSMENT: 'Thiết lập đợt xét điều kiện',
  CONFIRM: 'Xác nhận', CORRECT_RESULT: 'Điều chỉnh kết quả học tập',
  CREATE_COMBO_WINDOW: 'Tạo đợt đăng ký combo', CREATE_COURSE: 'Tạo môn học',
  CREATE_MAJOR: 'Tạo chuyên ngành', EXTEND_COMBO_WINDOW: 'Gia hạn đăng ký combo',
  FINALIZE_COMBO_WINDOW: 'Chốt đăng ký combo', HANDOFF: 'Bàn giao',
  IMPORT_CURRICULUM: 'Nhập khung chương trình', IMPORT_RESULT: 'Nhập kết quả học tập',
  OPEN: 'Mở', OPEN_ASSESSMENT: 'Mở đợt xét điều kiện', OPEN_COMBO_WINDOW: 'Mở đăng ký combo',
  PUBLISH: 'Công bố', PUBLISH_FIXED_POLICY: 'Công bố quy tắc xét điều kiện',
  QUEUE: 'Đưa vào hàng đợi', QUEUE_ALERTS: 'Xếp hàng gửi cảnh báo',
  QUEUE_COMBO_REMINDERS: 'Xếp hàng nhắc đăng ký combo', REOPEN_ASSESSMENT: 'Mở lại đợt xét điều kiện',
  REPLACE_CURRICULUM: 'Thay khung chương trình', RESUBMIT: 'Nộp lại', RETIRE: 'Ngừng sử dụng',
  REVIEW: 'Xét duyệt', REVOKE: 'Thu hồi', SET_COMBO_PHASE_SCHEDULE: 'Thiết lập lịch đăng ký combo',
  SET_OJT_GRADE_MAPPING: 'Thiết lập quy đổi điểm OJT', SUBMIT: 'Nộp',
  SUBMIT_COMBO_CHOICE: 'Nộp lựa chọn combo', SYNC_OFFICIAL_OJT_GRADE: 'Đồng bộ điểm OJT chính thức',
  TRANSFER: 'Chuyển giao', UPDATE_ACADEMIC_PLACEMENT: 'Cập nhật phân nhóm học vụ',
  UPDATE_AI_MATCHING_SETTINGS: 'Cập nhật trọng số AI',
  UPDATE_COMBO_WINDOW: 'Cập nhật đợt đăng ký combo', UPDATE_COURSE: 'Cập nhật môn học',
  UPLOAD: 'Tải tệp lên', UPLOAD_CV: 'Tải CV lên',
  ADD_ROUND: 'Thêm đợt tuyển dụng bổ sung',
  ANALYZE_CV: 'Phân tích CV',
  CLOSED: 'Đóng tin tuyển dụng',
  COMMIT_IMPORT: 'Lưu dữ liệu nhập',
  CONFIRM_CV_PROFILE: 'Xác nhận hồ sơ từ CV',
  CONTINUE_REMAINING_SLOTS: 'Chuyển chỉ tiêu còn lại sang đợt sau',
  DELETE_DRAFT: 'Xóa đợt tuyển dụng chưa mở',
  DELETE_UNUSED_TASK: 'Xóa nhiệm vụ chưa sử dụng',
  DIRECT_APPLICATION: 'Ứng tuyển trực tiếp',
  DISABLE_ENTERPRISE_ACCESS: 'Tạm ngừng quyền truy cập của doanh nghiệp',
  EDIT_CV_PROFILE: 'Chỉnh sửa hồ sơ từ CV',
  EDIT_SCHEDULE: 'Chỉnh sửa lịch đợt tuyển dụng',
  ENABLE_ENTERPRISE_ACCESS: 'Khôi phục quyền truy cập của doanh nghiệp',
  ENTERPRISE_AUTO_CONTINUE: 'Tự động chuyển tin tuyển dụng sang đợt sau',
  ENTERPRISE_BULK_ACCEPT: 'Tiếp nhận nhiều sinh viên',
  ENTERPRISE_CREATE_DRAFT: 'Tạo bản nháp tin tuyển dụng',
  ENTERPRISE_PUBLISH: 'Doanh nghiệp công bố tin tuyển dụng',
  ENTERPRISE_UPDATE_DRAFT: 'Cập nhật bản nháp tin tuyển dụng',
  EXTEND_PHASES: 'Gia hạn giai đoạn tuyển dụng',
  FINALIZE_RESULTS: 'Chốt kết quả tuyển dụng',
  IMPORT_UPDATE_RESULT: 'Cập nhật kết quả học tập từ tệp nhập',
  PUBLISH_OJT_RESULTS: 'Công bố kết quả OJT',
  PUBLISH_OJT202: 'Công bố điểm học phần OJT202',
  PUBLISH_POLICY: 'Công bố chính sách xét điều kiện OJT',
  PUBLISHED: 'Duyệt và công bố tin tuyển dụng',
  QHDN_SUPPLEMENT: 'QHDN bổ sung điều phối sinh viên',
  REASSIGN: 'Điều phối lại sinh viên',
  RECORD_OJT202_IN_PROGRESS: 'Ghi nhận học phần OJT202 đang học',
  REJECTED: 'Từ chối tin tuyển dụng',
  REPLACE_CERTIFICATE: 'Thay thế chứng nhận OJT',
  RETRY_ACCOUNT_EMAIL: 'Gửi lại email tài khoản',
  SAVE_AUTOMATIC_ELIGIBILITY: 'Lưu kết quả xét điều kiện tự động',
  SAVE_EVALUATION_DRAFT: 'Lưu bản nháp đánh giá thực tập',
  SAVE_IMPORT_ELIGIBILITY: 'Lưu kết quả xét điều kiện từ tệp nhập',
  SAVE_IMPORT_OJT202_ELIGIBILITY: 'Lưu kết quả xét điều kiện từ dữ liệu OJT202',
  SAVE_MANUAL_ELIGIBILITY: 'Lưu kết quả xét điều kiện thủ công',
  SEED_CREATE_ACCOUNT: 'Khởi tạo tài khoản mẫu',
  SEED_CREATE_PLACEMENT: 'Khởi tạo phân nhóm học vụ mẫu',
  SEED_CREATE_STUDENT: 'Khởi tạo hồ sơ sinh viên mẫu',
  SEED_INSERT_COURSE_RESULT: 'Khởi tạo kết quả học tập mẫu',
  SET_OJT_GRADING_CRITERIA: 'Thiết lập tiêu chí chấm điểm OJT',
  SUBMIT_TASK: 'Nộp bài cho nhiệm vụ thực tập',
  SUPERSEDE_FOR_COORDINATION: 'Thay thế lượt điều phối trước',
  UPDATE_YEAR_CALENDAR: 'Cập nhật lịch học kỳ',
  UPDATE_ENTERPRISE_CLASSIFICATION: 'Cập nhật phân loại doanh nghiệp',
  UPLOAD_CERTIFICATE: 'Tải lên chứng nhận OJT',
  VALIDATE_IMPORT: 'Kiểm tra dữ liệu nhập',
};

const FIELD_NAMES: Record<string, string> = {
  id: 'ID', userid: 'ID tài khoản', username: 'Tên đăng nhập', fullname: 'Họ tên',
  email: 'Email', phone: 'Số điện thoại', status: 'Trạng thái', roleid: 'ID vai trò',
  rolecode: 'Mã vai trò', rolename: 'Tên vai trò', createdat: 'Ngày tạo', updatedat: 'Ngày cập nhật',
  lastloginat: 'Đăng nhập gần nhất', deletedat: 'Ngày xóa', studentid: 'ID sinh viên',
  studentcode: 'Mã sinh viên', enterpriseid: 'ID doanh nghiệp', companyid: 'ID doanh nghiệp',
  programid: 'ID chương trình', ojtsemesterid: 'ID kỳ OJT', semesterid: 'ID học kỳ',
  academicperiodid: 'ID kỳ học', cohortid: 'ID khóa', groupcode: 'Nhóm',
  name: 'Tên', code: 'Mã', reason: 'Lý do', message: 'Nội dung', description: 'Mô tả',
  before: 'Trước thay đổi', after: 'Sau thay đổi', detail: 'Nội dung chi tiết',
  logid: 'ID nhật ký', action: 'Hành động', actionat: 'Thời gian thực hiện',
  entitytype: 'Loại đối tượng', entityid: 'ID đối tượng', ipaddress: 'Địa chỉ IP',
  emailid: 'ID email', expiresat: 'Hết hạn', total: 'Tổng số', count: 'Số lượng',
  version: 'Phiên bản', result: 'Kết quả', results: 'Các kết quả', snapshot: 'Dữ liệu tại thời điểm ghi',
  mincredits: 'Tín chỉ tối thiểu', maxunpassedcourses: 'Số môn chưa đạt tối đa',
  mustchangepassword: 'Bắt buộc đổi mật khẩu', createdby: 'Người tạo', updatedby: 'Người cập nhật',
  actorrole: 'Vai trò thực hiện', enteredonbehalf: 'Nhập thay', source: 'Nguồn dữ liệu',
  requiredskills: 'Kỹ năng bắt buộc', suitablemajors: 'Chuyên ngành phù hợp',
  preferredskills: 'Kỹ năng ưu tiên', otherrequirements: 'Yêu cầu khác',
  isprioritypartner: 'Đối tác ưu tiên',
};

export const actionLabel = (action: string) =>
  Object.prototype.hasOwnProperty.call(AUDIT_ACTIONS, action) ? AUDIT_ACTIONS[action] : 'Hành động khác';
const ACCOUNT_ACTIONS: Record<string, string> = {
  CREATE: 'Tạo tài khoản', UPDATE: 'Chỉnh sửa tài khoản',
  UPDATE_ACCOUNT: 'Chỉnh sửa tài khoản', SOFT_DELETE: 'Ngừng hoạt động tài khoản',
  REQUEST_PASSWORD_RESET: 'Gửi yêu cầu đặt lại mật khẩu',
};
export const auditActionLabel = (action: string, entityType: string) =>
  (entityType === 'Users' || entityType === 'Accounts') && Object.prototype.hasOwnProperty.call(ACCOUNT_ACTIONS, action)
    ? ACCOUNT_ACTIONS[action]
    : actionLabel(action);
export const fieldLabel = (key: string) => FIELD_NAMES[key.replace(/_/g, '').toLowerCase()]
  || key.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

// Some older log rows contain a serialized object instead of an object.
export function parseLogValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (!text.startsWith('{') && !text.startsWith('[')) return value;
  try { return JSON.parse(text); } catch { return value; }
}

export function valuesEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => valuesEqual(value, right[index]));
  }
  if (isRecord(left) && isRecord(right)) {
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length
      && keys.every(key => Object.prototype.hasOwnProperty.call(right, key) && valuesEqual(left[key], right[key]));
  }
  return false;
}
