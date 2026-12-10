import { PageBanner } from "@/components/common/PageBanner";
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass, educationTableCodeClass, educationTableActionClass } from '@/components/education/EducationTableUi';
import { ImportedStudents } from '@/components/education/ImportedStudents';
import { StudentImportResults } from '@/components/education/StudentImportResults';
import { EducationNotice, EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';
import { educationPanelBodyClass, educationFilterClass, educationInputClass, educationPanelClass, educationPrimaryButtonClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/components/education/EducationWorkspaceUi';
import { educationLabelClass, educationFormErrorClass, educationFormHintClass } from '@/components/education/EducationFormUi';
import { loadAcademicCatalogs } from '@/services/educationService';
import { importService } from '@/services/educationService';
import type { AcademicCatalogs, ImportCommitResponse, ImportPreviewResponse, StudentImportRow } from '@/types/education/import.types';
import { STUDENT_STATUS_LABELS } from '@/utils/student/studentAcademicStatus';
import { notifyEducation } from '@/utils/education/educationToast';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import React from "react";
import { Link } from 'react-router-dom';
import { FileSpreadsheet, Download } from 'lucide-react';
import { useRecruitmentFeedback } from '@/components/enterprise/RecruitmentNoticeDialog';
const EducationStudentImport: React.FC = () => {
  const feedback = useRecruitmentFeedback('education');
  const [activeTab, setActiveTab] = React.useState<'import' | 'students'>(() =>
    new URLSearchParams(window.location.search).get('tab') === 'students' ? 'students' : 'import');
  const [savedRevision, setSavedRevision] = React.useState(0);
  const [catalogs, setCatalogs] = React.useState<AcademicCatalogs | null>(null),
    [rows, setRows] = React.useState<StudentImportRow[]>([]);
  const [preview, setPreview] = React.useState<ImportPreviewResponse | null>(
      null,
    ),
    [result, setResult] = React.useState<ImportCommitResponse | null>(null);
  const [busy, setBusy] = React.useState(""),
    [error, setError] = React.useState(""),
    [fileName, setFileName] = React.useState(""),
    [search, setSearch] = React.useState(""),
    [selected, setSelected] = React.useState<StudentImportRow | null>(null);
  const [skipped, setSkipped] = React.useState<Set<string>>(new Set());
  const [reviewFilter, setReviewFilter] = React.useState<'all' | 'valid' | 'error' | 'skipped'>('all');
  const [reviewErrors, setReviewErrors] = React.useState<Record<string, string[]>>({});
  const [previewSignature, setPreviewSignature] = React.useState('');
  const completionRefresh = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!result?.importId || !result.students?.some(student => typeof student.hasPassedOjt202 !== 'boolean')) return;
    if (completionRefresh.current === result.importId) return;
    completionRefresh.current = result.importId;
    const controller = new AbortController();
    importService.getStudentImport(result.importId, controller.signal)
      .then(updated => { if (!controller.signal.aborted) setResult(updated); })
      .catch(() => {});
    return () => controller.abort();
  }, [result]);
  React.useEffect(() => {
    let active = true;
    setCatalogs(null);
    setError("");
    loadAcademicCatalogs()
      .then((data) => {
        if (active) setCatalogs(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  const keptRows = rows.filter(row => !skipped.has(row.code));
  const rowErrors = (row: StudentImportRow) => reviewErrors[row.code] ?? [];
  const semesterPreview = (code: string) => preview?.rows?.find(row => row.code === code);
  const gradeCount = keptRows.reduce(
    (n, row) => n + row.academic.courseResults.length,
    0,
  );
  const canCommit =
    preview?.preview === true && !!preview.importId &&
    previewSignature === keptRows.map(row => row.code).join('|') &&
    keptRows.length > 0 &&
    preview.total === keptRows.length &&
    preview.created + preview.updated === keptRows.length &&
    !preview.rows?.some((row) => row.errors?.length) &&
    !keptRows.some(row => rowErrors(row).length) &&
    !result;
  async function readFile(file: File) {
    if (!catalogs) return;
    setBusy("read");
    setRows([]);
    setPreview(null);
    setResult(null);
    setSelected(null);
    setError("");
    setFileName("");
    setSkipped(new Set());
    setReviewFilter('all');
    setReviewErrors({});
    setPreviewSignature('');
    try {
      if (!/\.(xlsx|xls)$/i.test(file.name))
        throw new Error("Chọn tệp Excel .xlsx hoặc .xls theo mẫu hai sheet.");
      if (file.size > 8 * 1024 * 1024)
        throw new Error("Tệp Excel không được vượt quá 8 MB.");
      const { parseStudentImportWorkbook } = await import('@/utils/student/studentImportWorkbook');
      const parsed = await parseStudentImportWorkbook(file, catalogs);
      setRows(parsed);
      setSearch('');
      setFileName(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đọc được tệp.");
    } finally {
      setBusy("");
    }
  }
  async function check() {
    if (!keptRows.length) return;
    setBusy("commit");
    setError("");
    setPreview(null);
    setPreviewSignature('');
    try {
      const response = await importService.previewStudentImport({
        kind: 'STUDENT',
        idempotencyKey: crypto.randomUUID(),
        rows: keptRows,
      });
      setPreview(response);
      setReviewErrors(Object.fromEntries(keptRows.map((row, index) => [row.code, response.rows?.[index]?.errors ?? []])));
      if (
        response.preview !== true ||
        !response.importId ||
        response.total !== keptRows.length ||
        response.created + response.updated !== keptRows.length ||
        response.rows?.some((row) => row.errors?.length)
      )
        throw new Error(
          "Kết quả kiểm tra chưa hợp lệ; chưa thể xác nhận import.",
        );
      setPreviewSignature(keptRows.map(row => row.code).join('|'));
      return response.importId;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Không kiểm tra được dữ liệu.";
        const issues = (e as { issues?: { studentCode: string; courseCodes: string[] }[] })?.issues;
        if (Array.isArray(issues)) {
          setReviewErrors(Object.fromEntries(issues.map(issue => [issue.studentCode,
            [`Mã môn không tồn tại: ${issue.courseCodes.join(', ')}.`]])));
        }
      const match = message.match(/(?:Row|Dòng)\s+(\d+)\s*:/i);
      const row = match ? keptRows[Number(match[1]) - 1] : undefined;
        if (row && !Array.isArray(issues)) setReviewErrors(previous => ({ ...previous, [row.code]: [message] }));
      setError(message);
    }
  }
  async function commit() {
    if (!keptRows.length || result || busy) return;
    if (
      !await feedback.confirm({
        title: 'Xác nhận nhập dữ liệu',
        message: `Nhập ${keptRows.length} sinh viên và ${gradeCount} kết quả học tập vào hệ thống?`,
        confirmLabel: 'Xác nhận nhập',
        tone: 'info',
      })
    )
      return;
    setBusy("commit");
    setError("");
    try {
      const importId = canCommit ? preview!.importId! : await check();
      if (!importId) return;
      setBusy("commit");
      const imported=await importService.commitStudentImport(importId);
      setResult(imported);
      const sent = imported.students?.filter(student => student.action === 'CREATED' && student.emailStatus === 'SENT').length ?? 0;
      const summary = imported.replayed
        ? `Yêu cầu nhập ${imported.total} sinh viên đã được xử lý trước đó.`
        : `Đã nhập ${imported.total} sinh viên và bảng điểm.`;
      if (sent < imported.created) {
        notifyEducation(`${summary} Đã xác nhận gửi ${sent}/${imported.created} email cấp tài khoản.`, 'warning');
      } else {
        notifyEducation(summary, imported.replayed ? 'info' : 'success');
      }
      setPreview(null);
      setRows([]); setSelected(null); setSearch(''); setSkipped(new Set()); setReviewErrors({}); setPreviewSignature('');
      setSavedRevision(value => value + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được dữ liệu.");
    } finally {
      setBusy("");
    }
  }
  const visible = rows.filter((row) =>
    (row.code + " " + row.fullName + " " + row.email)
      .toLowerCase()
      .includes(search.toLowerCase()),
  ).filter(row => reviewFilter === 'all' || (reviewFilter === 'skipped' ? skipped.has(row.code) : reviewFilter === 'error' ? !skipped.has(row.code) && !!rowErrors(row).length : !skipped.has(row.code) && !!previewSignature && !rowErrors(row).length));
  const errorRows = rows.filter(row => rowErrors(row).length > 0);
  const errorCount = errorRows.length;
  const selectedErrorCount = keptRows.filter(row => !!rowErrors(row).length).length;
  const toggleSkip = (code: string) => {
    setSkipped(previous => { const next = new Set(previous); if (next.has(code)) next.delete(code); else next.add(code); return next; });
    setPreview(null);
    setPreviewSignature('');
    setError('');
  };
  return (
    <div className="space-y-6 pb-8">
      {feedback.dialog}
      <PageBanner
        variant="education"
        title="Import sinh viên và bảng điểm"
        description="Tải file sinh viên và bảng điểm lên, xem lại thông tin rồi xác nhận import."
        badge="Phòng Đào tạo"
      />
      <div className={educationPanelClass}>
        <div role="tablist" aria-label="Chức năng Import dữ liệu sinh viên" className="grid grid-cols-2 gap-3 border-b border-slate-200 px-4 sm:flex sm:gap-6 sm:px-5 xl:px-6">
          <button type="button" role="tab" id="student-import-tab" aria-controls="student-import-panel" aria-selected={activeTab === 'import'} onClick={() => setActiveTab('import')} className={`-mb-px min-h-14 min-w-0 border-b-2 py-3 text-center text-xs leading-5 sm:shrink-0 sm:whitespace-nowrap sm:py-4 sm:text-left sm:text-sm transition-colors focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${activeTab === 'import' ? 'border-orange-600 font-semibold text-slate-900' : 'border-transparent font-medium text-slate-600 hover:text-slate-900'}`}>Nhập dữ liệu từ Excel</button>
          <button type="button" role="tab" id="student-list-tab" aria-controls="student-list-panel" aria-selected={activeTab === 'students'} onClick={() => setActiveTab('students')} className={`-mb-px min-h-14 min-w-0 border-b-2 py-3 text-center text-xs leading-5 sm:shrink-0 sm:whitespace-nowrap sm:py-4 sm:text-left sm:text-sm transition-colors focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${activeTab === 'students' ? 'border-orange-600 font-semibold text-slate-900' : 'border-transparent font-medium text-slate-600 hover:text-slate-900'}`}>Danh sách sinh viên</button>
        </div>
      <div role="tabpanel" id="student-import-panel" aria-labelledby="student-import-tab" hidden={activeTab !== 'import'} className={activeTab !== 'import' ? 'hidden' : ''}>
      <section>
        <div className={`${educationSectionHeaderClass} flex items-center gap-3`}><span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl border border-orange-100 bg-orange-50 text-orange-600"><FileSpreadsheet size={21} /></span><h2 className="text-lg font-bold text-slate-900">Nhập dữ liệu từ Excel</h2></div>
        <div className={`${educationPanelBodyClass} space-y-5 sm:space-y-6`}>
        <EducationNotice tone="info" title="Lưu ý khi import">
          <ul className="mt-1 list-inside list-disc space-y-1">
            <li>Mã môn và mã kỳ phải tồn tại trong hệ thống.</li>
            <li>Nếu email chưa có tài khoản, khi xác nhận import hệ thống tạo tài khoản và gửi thông tin đăng nhập lần đầu qua email.</li>
          </ul>
        </EducationNotice>
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-5 text-center sm:p-6">
          <div className="flex max-w-full flex-col items-center gap-1">
            <span className="mb-2 inline-flex size-12 items-center justify-center rounded-2xl border border-orange-100 bg-orange-50 text-orange-600"><FileSpreadsheet size={24} aria-hidden="true" /></span>
            <p id="student-import-file-name" className="max-w-full break-all text-sm font-medium text-slate-700" aria-live="polite">{fileName || 'Chưa chọn tệp Excel'}</p>
            <p id="student-import-file-hint" className={educationFormHintClass}>Hỗ trợ tệp Excel định dạng .xlsx hoặc .xls.</p>
          </div>
          <div className="flex w-full flex-col flex-wrap items-center justify-center gap-3 sm:w-auto sm:flex-row">
          <label className={`${educationPrimaryButtonClass} w-full cursor-pointer focus-within:ring-4 focus-within:ring-orange-200 sm:w-auto ${!!busy || !catalogs ? 'cursor-not-allowed opacity-50' : ''}`}>
            Chọn tệp Excel
            <input
              aria-label="Tệp sinh viên và bảng điểm"
              aria-describedby="student-import-file-name student-import-file-hint"
              className="sr-only"
              type="file"
              accept=".xlsx,.xls"
              disabled={!!busy || !catalogs}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void readFile(file);
              }}
            />
          </label>
          <button
            className={`${educationSecondaryButtonClass} w-full sm:w-auto`}
            disabled={!!busy}
            onClick={async () => {
              setBusy("template");
              try {
                const { downloadStudentImportTemplate } = await import('@/utils/student/studentImportWorkbook');
                downloadStudentImportTemplate();
                notifyEducation('Đã tải file mẫu nhập sinh viên.');
              }
              catch(e) { notifyEducation(friendlyErrorMessage(e, 'Không tải được mẫu Excel. Vui lòng thử lại.'), 'error'); }
              finally { setBusy(""); }
            }}
          >
            <Download size={16} /> Tải mẫu Excel
          </button>
          </div>
        </div>
        {error && <ErrorNotice message={error} />}
        {!catalogs && !error && <LoadingState compact title="Đang tải danh mục chương trình, khóa và học kỳ..." description="Bạn có thể tải mẫu trống ngay. Cần tải danh mục chương trình, khóa và học kỳ để kiểm tra file khi import." />}
        {!catalogs && error && <EducationNotice tone="info">Bạn có thể tải mẫu trống ngay. Cần tải danh mục chương trình, khóa và học kỳ để kiểm tra file khi import.</EducationNotice>}
        {busy === 'read' && <LoadingState compact title="Đang đọc và ghép dữ liệu..." />}
        {rows.length > 0 && (
          <section aria-label="Dữ liệu sinh viên trong tệp" className="min-w-0 space-y-5 rounded-2xl border border-slate-200 bg-slate-50/40 p-3 sm:p-4 xl:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                className={`${educationPrimaryButtonClass} w-full sm:w-auto`}
                disabled={!!busy || !!result || !keptRows.length}
                onClick={() => void commit()}
              >
                Xác nhận Import {keptRows.length} sinh viên
              </button>
              <button className={`${educationSecondaryButtonClass} w-full sm:w-auto`} disabled={!!busy} onClick={() => { setRows([]); setPreview(null); setPreviewSignature(''); setSkipped(new Set()); setReviewErrors({}); setFileName(''); setError(''); setSelected(null); }}>Quay lại chọn file</button>
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Xem trước dữ liệu Import</h2>
              <p className="mt-1 break-words text-sm leading-6 text-slate-500">Kiểm tra danh sách từ {fileName}. Sinh viên bị bỏ qua cùng toàn bộ kết quả học tập của họ sẽ không được gửi để lưu.</p>
            </div>
            <div className={`${educationFilterClass} grid gap-4 md:grid-cols-2`}>
            <label className={educationLabelClass}><span>Tìm sinh viên</span>
            <input
              aria-label="Tìm sinh viên trong tệp"
              className={educationInputClass}
              value={search}
              placeholder="MSSV, tên hoặc email"
              onChange={(e) => setSearch(e.target.value)}
            />
            </label>
            <label className={educationLabelClass}><span>Trạng thái kiểm tra</span>
            <select aria-label="Lọc dữ liệu xem trước" value={reviewFilter} onChange={e => setReviewFilter(e.target.value as typeof reviewFilter)} className={educationInputClass}>
              <option value="all">Tất cả</option><option value="valid">Hợp lệ</option><option value="error">Có lỗi</option><option value="skipped">Bị bỏ qua</option>
            </select>
            </label>
            <label className="flex min-h-11 items-center gap-2.5 rounded-xl border border-orange-100/80 bg-white/70 px-3 text-sm text-slate-700 md:col-span-2"><input type="checkbox" className="size-4 shrink-0 accent-orange-600" checked={errorCount > 0 && errorRows.every(row => skipped.has(row.code))} disabled={!errorCount || !!busy} onChange={e => { const next = new Set(skipped); errorRows.forEach(row => e.target.checked ? next.add(row.code) : next.delete(row.code)); setSkipped(next); setPreview(null); setPreviewSignature(''); setError(''); }} />Bỏ qua tất cả dòng lỗi</label>
            </div>
            <p className="text-sm text-slate-500">Hiển thị {visible.length}/{rows.length} sinh viên trong tệp. Cuộn ngang để xem đầy đủ thông tin; mở bảng điểm ngay tại từng sinh viên.</p>
            <div className={`${educationTableScrollClass} max-h-[70dvh] w-full overflow-y-auto rounded-2xl border border-slate-200`} role="region" tabIndex={0} aria-label="Bảng xem trước sinh viên và bảng điểm">
              <div className="[container-type:inline-size]">
                <table className={`${educationTableClass} min-w-[2200px]`}>
                  <thead className={`${educationTableHeadClass} sticky top-0 z-10`}>
                    <tr>
                      {[
                        "STT",
                        "Mã sinh viên",
                        "Họ tên",
                        "Email",
                        "Số điện thoại",
                        "Chương trình",
                        "Chuyên ngành",
                        "Trạng thái học vụ",
                        "Khóa",
                        "Nhóm",
                        "Kết quả học tập",
                        "Trạng thái kiểm tra",
                        "Chi tiết lỗi",
                        "Bỏ qua",
                        "Bảng điểm",
                      ].map((h) => (
                        <th key={h} scope="col" className={`${educationTableHeaderCellClass} whitespace-nowrap`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((row) => (
                      <React.Fragment key={row.code}>
                      <tr key={row.code} className={`${educationTableRowClass} ${rowErrors(row).length ? '!bg-red-50/70 hover:!bg-red-50' : ''} ${skipped.has(row.code) ? 'opacity-60' : ''}`}>
                        <td className={`${educationTableCellClass} text-slate-500`}>{rows.indexOf(row) + 1}</td>
                        <td className={`${educationTableCellClass} font-semibold text-slate-900`}><span className={educationTableCodeClass}>{row.code}</span></td>
                        <td className={educationTableCellClass}>{row.fullName}</td>
                        <td className={educationTableCellClass}>{row.email}</td>
                        <td className={`${educationTableCellClass} whitespace-nowrap`}>{row.academic.phone ?? '—'}</td>
                        <td className={educationTableCellClass}>
                          <p className="font-medium">{catalogs?.programs.find(p => p.id === row.academic.programId)?.aliases.find(alias => !alias.includes(' ') && /[A-Za-z]/.test(alias)) ?? `ID ${row.academic.programId}`}</p>
                          {catalogs?.programs.find(
                            (p) => p.id === row.academic.programId,
                          )?.label ?? row.academic.programId}
                        </td>
                        <td className={`${educationTableCellClass} whitespace-nowrap`}>{catalogs?.programs.find(p => p.id === row.academic.programId)?.majorCode || '—'}</td>
                        <td className={educationTableCellClass}>{row.academic.status ? STUDENT_STATUS_LABELS[row.academic.status] : 'Mặc định khi tạo mới; giữ nguyên khi cập nhật'}</td>
                        <td className={educationTableCellClass}>
                          {catalogs?.cohorts.find(
                            (c) => c.id === row.academic.placement.cohortId,
                          )?.label ?? row.academic.placement.cohortCode ?? row.academic.placement.cohortId}
                        </td>
                        <td className={educationTableCellClass}>{row.academic.placement.groupCode}</td>
                        <td className={educationTableCellClass}>
                          {row.academic.courseResults.length} kết quả
                          {semesterPreview(row.code)?.currentSemester !== undefined && <div className="mt-1 whitespace-nowrap text-xs text-slate-500">
                            <p>Kỳ chương trình: {semesterPreview(row.code)?.currentSemester ?? 'Chưa xác định'}</p>
                            <p>Kỳ thực tế: {semesterPreview(row.code)?.actualSemester ?? 'Chưa xác định'}</p>
                          </div>}
                        </td>
                        <td className={educationTableCellClass}><span className={`inline-block rounded-full px-2.5 py-1 align-middle text-xs font-semibold leading-5 ${rowErrors(row).length ? 'bg-red-100 text-red-700' : previewSignature ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800'}`}>{rowErrors(row).length ? 'Có lỗi' : previewSignature ? 'Hợp lệ' : 'Chờ kiểm tra'}</span></td>
                        <td className={`${educationTableCellClass} max-w-64 text-red-700`}>{rowErrors(row).join('; ') || '—'}</td>
                        <td className={educationTableCellClass}><label className={`inline-flex size-11 items-center justify-center rounded-xl transition hover:bg-orange-50 focus-within:outline focus-within:outline-2 focus-within:outline-orange-500 ${busy ? 'cursor-not-allowed' : 'cursor-pointer'}`}><input type="checkbox" aria-label={`Bỏ qua ${row.code}`} className="h-4 w-4 accent-orange-600" checked={skipped.has(row.code)} disabled={!!busy} onChange={() => toggleSkip(row.code)} /></label></td>
                        <td className={educationTableCellClass}>
                          <button
                            className={`${educationTableActionClass} !w-auto whitespace-nowrap px-3 font-medium`}
                            aria-expanded={selected?.code === row.code}
                            onClick={() => setSelected(selected?.code === row.code ? null : row)}
                          >
                            {selected?.code === row.code ? 'Ẩn bảng điểm' : 'Xem bảng điểm'}
                          </button>
                        </td>
                      </tr>
                      {selected?.code === row.code && (
                        <tr className="border-t border-orange-100 bg-orange-50/30">
                          <td colSpan={15} className="p-0">
                            <div className="sticky left-0 w-[100cqw] p-3 sm:p-4">
                              <StudentImportCourseResults student={row} catalogs={catalogs} />
                            </div>
                          </td>
                        </tr>
                      )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {!busy && !visible.length && <EmptyState compact title="Không có sinh viên phù hợp." description="Thử thay đổi từ khóa hoặc trạng thái kiểm tra." />}
            {selectedErrorCount > 0 && <p className={educationFormErrorClass}>Còn {selectedErrorCount} sinh viên có lỗi được chọn. Hãy sửa file hoặc bỏ qua các dòng lỗi rồi bấm Xác nhận Import.</p>}
          </section>
        )}
        {preview && !busy && (
          <EducationNotice tone="info">
            Kiểm tra: {preview.total} sinh viên, tạo mới {preview.created}, hồ
            sơ hiện có {preview.updated}. Dữ liệu chưa được lưu.
          </EducationNotice>
        )}
        {result && (
          <div className={`${educationPanelClass} ${educationPanelBodyClass} space-y-4 text-sm text-slate-700`}>
            <h3 className="font-semibold text-slate-900">Kết quả nhập {result.total} sinh viên</h3>
            {!!result.students?.some(student => student.ojt202EligibilityAssigned) && <EducationNotice tone="success">
              {result.students.filter(student => student.ojt202EligibilityAssigned).length} sinh viên được gán đủ điều kiện OJT vì lần học OJT202 mới nhất đã đạt.
            </EducationNotice>}
            <StudentImportResults result={result} />
            <Link to="/education/ojt-conditions" className={educationPrimaryButtonClass}>
              Xét điều kiện
            </Link>
          </div>
        )}
        </div>
      </section>
      </div>
      <div role="tabpanel" id="student-list-panel" aria-labelledby="student-list-tab" hidden={activeTab !== 'students'} className={activeTab !== 'students' ? 'hidden' : ''}>
        <ImportedStudents revision={savedRevision} catalogs={catalogs} />
      </div>
      </div>
    </div>
  );
};
function StudentImportCourseResults({ student, catalogs }: { student: StudentImportRow; catalogs: AcademicCatalogs | null }) {
  const resultStatusLabels: Record<string, string> = { PASSED: 'Đạt', FAILED: 'Không đạt' };
  return <div className="space-y-3">
    <h3 className="font-semibold text-slate-900">Bảng điểm trong tệp: {student.code} — {student.fullName}</h3>
    {!student.academic.courseResults.length ? <EmptyState compact title="Chưa có kết quả học tập trong tệp." /> : <div className={`${educationTableScrollClass} rounded-2xl border border-slate-200 bg-white`} role="region" tabIndex={0} aria-label={`Bảng điểm trong tệp của ${student.code}`}><table className={`${educationTableClass} min-w-[600px] table-fixed`}>
      <colgroup><col className="w-[20%]" /><col className="w-[32%]" /><col className="w-[14%]" /><col className="w-[20%]" /><col className="w-[14%]" /></colgroup>
      <thead className={educationTableHeadClass}><tr>{['Mã môn', 'Học kỳ ghi nhận', 'Lần học', 'Trạng thái', 'Điểm số'].map(label => <th key={label} scope="col" className={educationTableHeaderCellClass}>{label}</th>)}</tr></thead>
      <tbody>{student.academic.courseResults.map((result, index) => <tr key={index} className={educationTableRowClass}>
        <td className={`${educationTableCellClass} break-words font-medium`}><span className={educationTableCodeClass}>{result.courseCode}</span></td>
        <td className={`${educationTableCellClass} break-words`}>{catalogs?.periods.find(p => p.id === result.academicPeriodId)?.label ?? result.academicPeriodId}</td>
        <td className={educationTableCellClass}>{result.attemptNumber ?? 1}</td>
        <td className={educationTableCellClass}><span className={`inline-block max-w-full rounded-full border px-2.5 py-1 align-middle text-xs font-semibold leading-5 ${result.status === 'PASSED' ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : result.status === 'FAILED' ? 'border-rose-100 bg-rose-50 text-rose-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>{resultStatusLabels[result.status] ?? result.status}</span></td>
        <td className={educationTableCellClass}>{result.score ?? '—'}</td>
      </tr>)}</tbody>
    </table></div>}
  </div>;
}

export default EducationStudentImport;
