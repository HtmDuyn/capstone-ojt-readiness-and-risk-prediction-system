import { StudentProgressList } from '@/components/education/StudentProgressList';
import { useEducationStudentProgress } from '@/hooks/education/useEducationStudentProgress';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  GraduationCap,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import React from "react";
import { EducationDialogPortal } from '@/components/education/EducationDialogPortal';
import { educationDialogBackdropClass, educationDialogPanelClass, educationDialogHeaderClass, educationDialogTitleClass, educationDialogBodyClass, educationDialogFooterClass, educationDialogCloseClass, educationFormSectionClass, educationFormHintClass } from '@/components/education/EducationFormUi';
import { educationSecondaryButtonClass, educationTableHeadClass, educationTableRowClass } from '@/components/education/EducationWorkspaceUi';
import { educationTableCellClass, educationTableClass, educationTableCodeClass, educationTableHeaderCellClass, educationTableScrollClass } from '@/components/education/EducationTableUi';
import { EducationNotice, EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';

import { PageBanner } from "@/components/common/PageBanner";
import type { OjtEligibilityStatus, StudentProgress, SubjectStatus } from '@/types/education/studentProgress.types';

/* =========================================================
   TYPES
   ========================================================= */

/* =========================================================
   OJT RULE
   ========================================================= */

/*
 * Điều kiện OJT hiển thị theo kết quả API eligibility của backend.
 * Hai hằng số bên dưới chỉ dùng để giải thích ngưỡng trên giao diện;
 * frontend không tự quyết định trạng thái đủ/chưa đủ điều kiện.
 */

const OJT_MIN_CREDITS = 70;

const OJT_MAX_NOT_PASSED_SUBJECTS = 2;

const getNotPassedSubjectCount = (student: StudentProgress) => {
  return student.subjects.filter((subject) => subject.status === "Not Passed")
    .length;
};

const getOjtEligibilityStatus = (
  student: StudentProgress,
): OjtEligibilityStatus => student.eligibilityStatus;

/* =========================================================
   STYLES
   ========================================================= */

const SUBJECT_STATUS_STYLES: Record<SubjectStatus, string> = {
  Passed: "bg-emerald-50 text-emerald-700 border-emerald-200",

  "Not Passed": "bg-red-50 text-red-700 border-red-200",

  "Not Started": "bg-slate-100 text-slate-600 border-slate-200",

  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",

  "Chưa xác định": "bg-slate-100 text-slate-500 border-slate-200",
};

const SUBJECT_STATUS_LABELS: Partial<Record<SubjectStatus, string>> = {
  "Not Started": "Chưa học",
  "Not Passed": "Không đạt",
};

const COURSE_RESULT_STATUS_LABELS: Record<string, string> = {
  PASSED: 'Đạt', FAILED: 'Không đạt', IN_PROGRESS: 'Đang học',
  WITHDRAWN: 'Đã rút', RECOGNIZED: 'Được công nhận',
};

const OJT_ELIGIBILITY_STYLES: Record<OjtEligibilityStatus, string> = {
  "Đủ điều kiện": "border-emerald-200 bg-emerald-50 text-emerald-700",

  "Chưa đủ điều kiện": "border-red-200 bg-red-50 text-red-700",

  "Chưa có kết quả": "border-slate-200 bg-slate-50 text-slate-500",
  "Chưa đủ dữ liệu": "border-amber-200 bg-amber-50 text-amber-700",
  "Cần xét lại": "border-amber-200 bg-amber-50 text-amber-700",
};

/* =========================================================
   COMPONENT
   ========================================================= */

const EducationStudentProgress: React.FC = () => {
  const { students, loading, loadError, loadWarning, reload, loadDetails, loadGpa } = useEducationStudentProgress();

  const [selectedStudent, setSelectedStudent] =
    React.useState<StudentProgress | null>(null);

  const [selectedStudentLoading, setSelectedStudentLoading] = React.useState(false);
  const [selectedStudentError, setSelectedStudentError] = React.useState<string | null>(null);
  const selectionRequest = React.useRef(0);

  const handleSelectStudent = async (student: StudentProgress) => {
    const requestId = ++selectionRequest.current;
    setSelectedStudent(student);
    setSelectedStudentError(null);
    if (student.detailsLoaded) {
      setSelectedStudentLoading(false);
      return;
    }
    setSelectedStudentLoading(true);
    try {
      const detail = await loadDetails(Number(student.id));
      if (selectionRequest.current === requestId) setSelectedStudent(detail);
    } catch (error) {
      if (selectionRequest.current === requestId) {
        setSelectedStudentError(error instanceof Error ? error.message : 'Không tải được hồ sơ chi tiết.');
      }
    } finally {
      if (selectionRequest.current === requestId) setSelectedStudentLoading(false);
    }
  };

  const handleCloseStudentDetail = () => {
    selectionRequest.current += 1;
    setSelectedStudent(null);
    setSelectedStudentLoading(false);
    setSelectedStudentError(null);
  };

  const handleReload = () => {
    handleCloseStudentDetail();
    reload();
  };

  React.useEffect(() => {
    if (!selectedStudent) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleCloseStudentDetail();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedStudent]);

  /* =======================================================
       SELECTED STUDENT DATA
       ======================================================= */

  const completedPercentage =
    selectedStudent &&
    selectedStudent.completedCredits !== null &&
    selectedStudent.totalCredits !== null &&
    selectedStudent.totalCredits > 0
      ? Math.min(
          100,
          Math.round(
            (selectedStudent.completedCredits / selectedStudent.totalCredits) *
              100,
          ),
        )
      : null;

  const unfinishedSubjects = selectedStudent
    ? selectedStudent.subjects.filter((subject) => subject.status !== "Passed")
    : [];

  const selectedNotPassedCount = selectedStudent
    ? getNotPassedSubjectCount(selectedStudent)
    : 0;

  const selectedOjtEligibility = selectedStudent
    ? getOjtEligibilityStatus(selectedStudent)
    : null;
  /* =======================================================
       RENDER
       ======================================================= */

  return (
    <div className="space-y-6">
      <PageBanner
        variant="education"
        title="Theo dõi Tiến độ Học tập"
        description="Tra cứu hồ sơ, tín chỉ tích lũy, kết quả môn học và trạng thái xét OJT của sinh viên."
        badge="Quản lý sinh viên"
      />

      <StudentProgressList students={students} loading={loading} error={loadError} warning={loadWarning} onSelect={student => void handleSelectStudent(student)} onReload={handleReload} onLoadGpa={ids => void loadGpa(ids)} />

      {selectedStudent && <EducationDialogPortal>
        <div
          role="presentation"
          className={`${educationDialogBackdropClass} !z-[120] overflow-hidden`}
          onClick={handleCloseStudentDetail}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-progress-detail-title"
            className={`${educationDialogPanelClass} max-w-5xl`}
            onClick={(event) => event.stopPropagation()}
          >
            {/* HEADER */}

            <div className={educationDialogHeaderClass}>
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-orange-100 bg-white text-orange-600"><GraduationCap size={22} aria-hidden="true" /></span>
                <h2 id="student-progress-detail-title" className={`${educationDialogTitleClass} min-w-0 break-words`}>
                  Chi tiết Tiến độ Học tập & Điều kiện OJT
                </h2>

              </div>

              <button
                type="button"
                aria-label="Đóng chi tiết hồ sơ"
                onClick={handleCloseStudentDetail}
                className={educationDialogCloseClass}
              >
                <X size={20} />
              </button>
            </div>

            {/* BODY */}

            <div className={`${educationDialogBodyClass} space-y-6 overflow-x-hidden break-words`}>
              {selectedStudentLoading && <LoadingState compact title="Đang tải hồ sơ học tập chi tiết…" />}
              {selectedStudentError && <ErrorNotice message={selectedStudentError} action={<button type="button" onClick={() => void handleSelectStudent(selectedStudent)} className={educationSecondaryButtonClass}>Thử lại</button>} />}
              {selectedStudent.dataWarning && <EducationNotice tone="warning" role="status">{selectedStudent.dataWarning}</EducationNotice>}
              <div className="space-y-4">
              {/* STUDENT INFO */}

              <section className={educationFormSectionClass}>
                  <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-500 sm:h-12 sm:w-12">
                      <GraduationCap size={24} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h2 className="break-words text-lg font-bold tracking-tight text-slate-900">
                        {selectedStudent.fullName}
                      </h2>

                      <p className="mt-2 inline-flex max-w-full break-all rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {selectedStudent.studentCode}
                      </p>

                      <div className="mt-2 flex max-w-full flex-wrap gap-x-5 gap-y-1 text-sm">
                        <p className="min-w-0 max-w-full break-words text-slate-700">
                          <span className="font-semibold text-slate-900">Khóa:</span>{' '}{selectedStudent.cohort}
                        </p>
                        <p className="min-w-0 max-w-full break-words text-slate-700">
                          <span className="font-semibold text-slate-900">Khung chương trình:</span>{' '}{selectedStudent.curriculumCode}
                        </p>
                      </div>
                    </div>
                </div>
              </section>

              {/* SUMMARY */}

              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-sm text-slate-500">GPA hiện tại</p>

                  <p className="mt-2 break-words text-2xl font-bold tabular-nums text-slate-800">
                    {selectedStudent.gpa === null
                      ? "—"
                      : selectedStudent.gpa.toFixed(3)}
                  </p>

                </div>

                <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-sm text-slate-500">Tín chỉ hoàn thành</p>

                  <p className="mt-2 break-words text-2xl font-bold tabular-nums text-slate-800">
                    {selectedStudent.completedCredits ?? "—"}/
                    {selectedStudent.totalCredits ?? "—"}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    {completedPercentage ?? "—"}% chương trình
                  </p>
                </div>

              </section>
              </div>

              {/* =================================================
                    OJT ELIGIBILITY
                    ================================================= */}

              {selectedOjtEligibility && !selectedStudent.detailsUnavailable && (
                <section className={educationFormSectionClass}>
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-start gap-3">
                        {selectedOjtEligibility === "Đủ điều kiện" ? (
                          <CheckCircle2
                            size={22}
                            className="shrink-0 text-emerald-500"
                          />
                        ) : selectedOjtEligibility === "Chưa có kết quả" ? (
                          <Circle size={22} className="shrink-0 text-slate-400" />
                        ) : (
                          <XCircle size={22} className="shrink-0 text-red-500" />
                        )}

                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-lg font-bold tracking-tight text-slate-900">
                            Kết quả điều kiện OJT đã lưu
                          </h3>

                          <p className="mt-1 text-sm text-slate-500">
                            Sinh viên cần tích lũy ít nhất {OJT_MIN_CREDITS} tín
                            chỉ và có không quá {OJT_MAX_NOT_PASSED_SUBJECTS}{" "}
                            môn chưa đạt.
                          </p>
                          <p className="mt-1 text-xs text-slate-500">{selectedStudent.eligibilitySource === 'BACKEND' || selectedStudent.eligibilitySource === 'FRONTEND' ? 'Kết quả xét điều kiện đã lưu trên hệ thống.' : selectedStudent.eligibilitySource === 'OFFICIAL' ? 'Theo quyết định OJT chính thức.' : 'Chưa có kết quả đã lưu.'}</p>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`inline-flex w-fit max-w-full items-center gap-2 break-words rounded-full border px-4 py-2 text-sm font-semibold ${
                        OJT_ELIGIBILITY_STYLES[selectedOjtEligibility]
                      }`}
                    >
                      {selectedOjtEligibility === "Đủ điều kiện" ? (
                        <CheckCircle2 size={17} />
                      ) : selectedOjtEligibility === "Chưa có kết quả" ? (
                        <Circle size={17} />
                      ) : (
                        <XCircle size={17} />
                      )}

                      {selectedOjtEligibility}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {/* CREDIT CONDITION */}

                    <div className="h-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-slate-500">
                            Tín chỉ tích lũy
                          </p>

                          <p className="mt-1 text-2xl font-bold text-slate-800">
                            {selectedStudent.completedCredits ?? "—"}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            Yêu cầu tối thiểu: {OJT_MIN_CREDITS} tín chỉ
                          </p>
                        </div>

                        {selectedStudent.completedCredits === null ? (
                          <Circle
                            size={22}
                            className="shrink-0 text-slate-400"
                          />
                        ) : selectedStudent.completedCredits >=
                          OJT_MIN_CREDITS ? (
                          <CheckCircle2
                            size={22}
                            className="shrink-0 text-emerald-500"
                          />
                        ) : (
                          <XCircle
                            size={22}
                            className="shrink-0 text-red-500"
                          />
                        )}
                      </div>
                    </div>

                    {/* NOT PASSED CONDITION */}

                    <div className="h-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-slate-500">
                            Số môn chưa đạt
                          </p>

                          <p className="mt-1 text-2xl font-bold text-slate-800">
                            {selectedStudent.subjects.length === 0
                              ? "—"
                              : selectedNotPassedCount}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            Cho phép tối đa: {OJT_MAX_NOT_PASSED_SUBJECTS} môn
                          </p>
                        </div>

                        {selectedStudent.subjects.length === 0 ? (
                          <Circle
                            size={22}
                            className="shrink-0 text-slate-400"
                          />
                        ) : selectedNotPassedCount <=
                          OJT_MAX_NOT_PASSED_SUBJECTS ? (
                          <CheckCircle2
                            size={22}
                            className="shrink-0 text-emerald-500"
                          />
                        ) : (
                          <XCircle
                            size={22}
                            className="shrink-0 text-red-500"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* =================================================
                    PROGRESS
                    ================================================= */}

              <section>
                {/* CURRICULUM PROGRESS */}

                <div className={educationFormSectionClass}>
                  <div className="flex min-w-0 items-start gap-3">
                    <TrendingUp size={20} className="shrink-0 text-orange-500" />

                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-lg font-bold tracking-tight text-slate-900">
                        Tiến độ theo khung chương trình
                      </h3>

                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
                      <span className="min-w-0 font-medium text-slate-600">
                        Tín chỉ đã hoàn thành
                      </span>

                      <span className="shrink-0 font-semibold tabular-nums text-slate-800">
                        {completedPercentage}%
                      </span>
                    </div>

                    <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-orange-500 transition-all"
                        style={{
                          width: `${completedPercentage}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* SEMESTERS */}

                  <div className="mt-5 grid grid-cols-3 gap-x-2 gap-y-3 min-[400px]:grid-cols-5 md:grid-cols-10">
                    {Array.from(
                      {
                        length: 10,
                      },
                      (_, semester) => {
                        const semesterSubjects =
                          selectedStudent.subjects.filter(
                            (subject) =>
                              subject.curriculumSemester === semester,
                          );

                        const hasKnownSubjects = semesterSubjects.length > 0;

                        const allPassed =
                          hasKnownSubjects &&
                          semesterSubjects.every(
                            (subject) => subject.status === "Passed",
                          );

                        const hasNotPassed = semesterSubjects.some(
                          (subject) => subject.status === "Not Passed",
                        );

                        return (
                          <div key={semester} className="text-center">
                            <div
                              className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full border text-sm font-bold sm:h-10 sm:w-10 ${
                                allPassed
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : hasNotPassed
                                    ? "border-red-200 bg-red-50 text-red-700"
                                    : semester ===
                                        selectedStudent.currentCurriculumSemester
                                      ? "border-orange-200 bg-orange-50 text-orange-600"
                                      : "border-slate-200 bg-slate-50 text-slate-500"
                              }`}
                            >
                              {semester}
                            </div>

                            <p className="mt-1 text-[11px] text-slate-500">
                              Kỳ {semester}
                            </p>
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>

              </section>

              {/* =================================================
                    UNFINISHED SUBJECTS
                    ================================================= */}

              <section className={educationFormSectionClass}>
                <div className="flex min-w-0 items-start gap-3">
                  <GraduationCap size={20} className="shrink-0 text-orange-600" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-bold tracking-tight text-slate-900">Lịch sử các môn đã học</h3>
                    <p className={educationFormHintClass}>Tất cả kết quả và các lần học đã lưu</p>
                  </div>
                </div>
                {selectedStudentLoading ? (
                  <LoadingState compact className="mt-4" title="Đang tải lịch sử môn học…" />
                ) : selectedStudent.courseHistory?.length ? (
                  <div role="region" aria-label="Lịch sử các môn đã học" tabIndex={0} className={`${educationTableScrollClass} mt-4 rounded-2xl border border-slate-200`}>
                    <table className={`${educationTableClass} min-w-[700px]`}>
                      <thead className={educationTableHeadClass}><tr>{['Mã môn','Tên môn','Học kỳ','Lần học','Trạng thái','Điểm'].map(label => <th key={label} scope="col" className={`${educationTableHeaderCellClass} whitespace-nowrap ${label === 'Điểm' ? 'text-right' : label === 'Lần học' ? 'text-center' : ''}`}>{label}</th>)}</tr></thead>
                      <tbody>{selectedStudent.courseHistory.map(attempt => <tr key={attempt.id} className={educationTableRowClass}>
                        <td className={educationTableCellClass}><span className={`${educationTableCodeClass} max-w-48 break-all`}>{attempt.code}</span></td>
                        <td className={`${educationTableCellClass} max-w-72 font-medium text-slate-800 [overflow-wrap:anywhere]`}>{attempt.name}</td>
                        <td className={`${educationTableCellClass} max-w-64 break-all`}>{attempt.academicPeriod}</td>
                        <td className={`${educationTableCellClass} text-center tabular-nums`}>{attempt.attemptNumber}</td>
                        <td className={`${educationTableCellClass} whitespace-nowrap`}>{(COURSE_RESULT_STATUS_LABELS[attempt.status] ?? attempt.status) || '—'}</td>
                        <td className={`${educationTableCellClass} text-right font-semibold tabular-nums text-slate-800`}>{attempt.score ?? '—'}</td>
                      </tr>)}</tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState compact className="mt-4" title="Chưa có kết quả môn học đã lưu cho sinh viên này" icon={<GraduationCap size={22} />} />
                )}
              </section>

              <section className={educationFormSectionClass}>
                <div className="flex min-w-0 items-start gap-3">
                  <AlertTriangle size={20} className="shrink-0 text-orange-500" />

                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-bold tracking-tight text-slate-900">
                      Môn chưa hoàn thành
                    </h3>

                  </div>
                </div>

                {selectedStudent.subjects.length === 0 ? (
                  <EmptyState compact className="mt-5" loading={selectedStudentLoading} loadingTitle="Đang tải kết quả môn học…" title="Chưa có dữ liệu kết quả môn học cho sinh viên này" icon={<GraduationCap size={22} />} />
                ) : unfinishedSubjects.length === 0 ? (
                  <EducationNotice tone="success" className="mt-5">
                    Không có môn chưa hoàn thành trong dữ liệu hiện tại.
                  </EducationNotice>
                ) : (
                  <div className="mt-4 grid grid-cols-1 items-stretch gap-3 lg:grid-cols-2">
                    {unfinishedSubjects.map((subject) => (
                      <div
                        key={subject.id}
                        className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 transition-colors duration-150 hover:bg-orange-50/40"
                      >
                        <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <p className="break-all font-semibold text-slate-800">
                              {subject.code}
                            </p>

                            <p className="mt-0.5 break-words text-sm text-slate-500">
                              {subject.name}
                            </p>
                          </div>

                          <span
                            className={`max-w-full shrink-0 break-words rounded-full border px-2.5 py-1 text-xs font-semibold ${
                              SUBJECT_STATUS_STYLES[subject.status]
                            }`}
                          >
                            {SUBJECT_STATUS_LABELS[subject.status] ?? subject.status}
                          </span>
                        </div>

                        {subject.prerequisite.length > 0 && (
                          <div className="mt-2 border-t border-slate-100 pt-2">
                            <p className="text-xs text-slate-400">
                              Môn tiên quyết
                            </p>

                            <div className="mt-2 flex flex-wrap gap-2">
                              {subject.prerequisite.map((prerequisite) => (
                                <span
                                  key={prerequisite}
                                  className="min-w-0 max-w-full break-all rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-600"
                                >
                                  {prerequisite}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* FOOTER */}

            <div className={educationDialogFooterClass}>
              <button
                type="button"
                onClick={handleCloseStudentDetail}
                className={educationSecondaryButtonClass}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      </EducationDialogPortal>}
    </div>
  );
};

export default EducationStudentProgress;
