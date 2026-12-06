import { PageBanner } from "@/components/common/PageBanner";
import { ImportedStudents } from '@/components/education/ImportedStudents';
import { StudentImportResults } from '@/components/education/StudentImportResults';
import { loadAcademicCatalogs } from '@/services/educationService';
import { importService } from '@/services/educationService';
import type { AcademicCatalogs, ImportCommitResponse, ImportPreviewResponse, StudentImportRow } from '@/types/education/import.types';
import { STUDENT_STATUS_LABELS } from '@/utils/student/studentAcademicStatus';
import { notifyEducation } from '@/utils/education/educationToast';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import React from "react";
import { Link } from 'react-router-dom';
import { FileSpreadsheet, Download, AlertCircle } from 'lucide-react';
import { useRecruitmentFeedback } from '@/components/enterprise/RecruitmentNoticeDialog';
const EducationStudentImport: React.FC = () => {
  const feedback = useRecruitmentFeedback();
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
      <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
        <div role="tablist" aria-label="Chức năng Import dữ liệu sinh viên" className="flex gap-6 overflow-x-auto border-b border-slate-200 px-5 sm:px-7">
          <button type="button" role="tab" id="student-import-tab" aria-controls="student-import-panel" aria-selected={activeTab === 'import'} onClick={() => setActiveTab('import')} className={`-mb-px shrink-0 whitespace-nowrap border-b-2 py-4 text-sm transition-colors focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${activeTab === 'import' ? 'border-orange-600 font-semibold text-slate-900' : 'border-transparent font-medium text-slate-600 hover:text-slate-900'}`}>Nhập dữ liệu từ Excel</button>
          <button type="button" role="tab" id="student-list-tab" aria-controls="student-list-panel" aria-selected={activeTab === 'students'} onClick={() => setActiveTab('students')} className={`-mb-px shrink-0 whitespace-nowrap border-b-2 py-4 text-sm transition-colors focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${activeTab === 'students' ? 'border-orange-600 font-semibold text-slate-900' : 'border-transparent font-medium text-slate-600 hover:text-slate-900'}`}>Danh sách sinh viên</button>
        </div>
      <div role="tabpanel" id="student-import-panel" aria-labelledby="student-import-tab" hidden={activeTab !== 'import'} className={activeTab !== 'import' ? 'hidden' : ''}>
      <section className="space-y-4 p-5 sm:p-7">
        <h2 className="text-xl font-bold text-slate-900">Nhập dữ liệu từ Excel</h2>
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <p className="font-semibold">Lưu ý khi import</p>
          <ul className="mt-1 list-inside list-disc space-y-1">
            <li>Mã môn và mã kỳ phải tồn tại trong hệ thống.</li>
            <li>Nếu email chưa có tài khoản, khi xác nhận import hệ thống tạo tài khoản và gửi thông tin đăng nhập lần đầu qua email.</li>
          </ul>
        </div>
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <div className="flex max-w-full flex-col items-center gap-1">
            <FileSpreadsheet size={24} className="text-green-700" aria-hidden="true" />
            <p className="max-w-full break-all text-sm font-medium text-slate-700" aria-live="polite">{fileName || 'Chưa chọn tệp Excel'}</p>
          </div>
          <div className="flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
          <label className={`inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white transition hover:bg-orange-700 focus-within:ring-4 focus-within:ring-orange-200 sm:w-auto ${!!busy || !catalogs ? 'cursor-not-allowed opacity-50' : ''}`}>
            Chọn tệp Excel
            <input
              aria-label="Tệp sinh viên và bảng điểm"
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
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:border-orange-300 hover:text-orange-700 disabled:opacity-50 sm:w-auto"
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
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle size={18} className="shrink-0" /> {error}
          </p>
        )}
        {!catalogs && <p className="text-sm text-slate-500">Bạn có thể tải mẫu trống ngay. Cần tải danh mục chương trình, khóa và học kỳ để kiểm tra file khi import.</p>}
        {busy === 'read' && (
          <p role="status" className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
            Đang đọc và ghép dữ liệu...
          </p>
        )}
        {rows.length > 0 && (
          <section aria-label="Dữ liệu sinh viên trong tệp" className="space-y-5 rounded-2xl border border-slate-200 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                disabled={!!busy || !!result || !keptRows.length}
                onClick={() => void commit()}
              >
                Xác nhận Import {keptRows.length} sinh viên
              </button>
              <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50" disabled={!!busy} onClick={() => { setRows([]); setPreview(null); setPreviewSignature(''); setSkipped(new Set()); setReviewErrors({}); setFileName(''); setError(''); setSelected(null); }}>Quay lại chọn file</button>
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Xem trước dữ liệu Import</h2>
              <p className="mt-1 text-sm text-slate-500">Kiểm tra danh sách từ {fileName}. Sinh viên bị bỏ qua cùng toàn bộ kết quả học tập của họ sẽ không được gửi để lưu.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
            <input
              aria-label="Tìm sinh viên trong tệp"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 sm:max-w-sm"
              value={search}
              placeholder="MSSV, tên hoặc email"
              onChange={(e) => setSearch(e.target.value)}
            />
            <select aria-label="Lọc dữ liệu xem trước" value={reviewFilter} onChange={e => setReviewFilter(e.target.value as typeof reviewFilter)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm">
              <option value="all">Tất cả</option><option value="valid">Hợp lệ</option><option value="error">Có lỗi</option><option value="skipped">Bị bỏ qua</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="accent-orange-600" checked={errorCount > 0 && errorRows.every(row => skipped.has(row.code))} disabled={!errorCount || !!busy} onChange={e => { const next = new Set(skipped); errorRows.forEach(row => e.target.checked ? next.add(row.code) : next.delete(row.code)); setSkipped(next); setPreview(null); setPreviewSignature(''); setError(''); }} />Bỏ qua tất cả dòng lỗi</label>
            </div>
            <p className="text-sm text-slate-500">Hiển thị {visible.length}/{rows.length} sinh viên trong tệp. Cuộn ngang để xem đầy đủ thông tin; mở bảng điểm ngay tại từng sinh viên.</p>
            <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200" tabIndex={0} aria-label="Bảng xem trước sinh viên và bảng điểm">
              <table className="w-full min-w-[2200px] text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-[#CBD5E1] bg-[#EFF6FF] text-[#334155]">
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
                      <th key={h} className="whitespace-nowrap px-4 py-3 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <React.Fragment key={row.code}>
                    <tr key={row.code} className={`border-t border-[#E2E8F0] transition-colors duration-150 ${rowErrors(row).length ? 'bg-red-50/70' : 'bg-white hover:bg-[#EAF2FF]'} ${skipped.has(row.code) ? 'opacity-60' : ''}`}>
                      <td className="px-4 py-3 text-slate-500">{rows.indexOf(row) + 1}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{row.code}</td>
                      <td className="px-4 py-3">{row.fullName}</td>
                      <td className="px-4 py-3">{row.email}</td>
                      <td className="whitespace-nowrap px-4 py-3">{row.academic.phone ?? '—'}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{catalogs?.programs.find(p => p.id === row.academic.programId)?.aliases.find(alias => !alias.includes(' ') && /[A-Za-z]/.test(alias)) ?? `ID ${row.academic.programId}`}</p>
                        {catalogs?.programs.find(
                          (p) => p.id === row.academic.programId,
                        )?.label ?? row.academic.programId}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{catalogs?.programs.find(p => p.id === row.academic.programId)?.majorCode || '—'}</td>
                      <td className="px-4 py-3">{row.academic.status ? STUDENT_STATUS_LABELS[row.academic.status] : 'Mặc định khi tạo mới; giữ nguyên khi cập nhật'}</td>
                      <td className="px-4 py-3">
                        {catalogs?.cohorts.find(
                          (c) => c.id === row.academic.placement.cohortId,
                        )?.label ?? row.academic.placement.cohortCode ?? row.academic.placement.cohortId}
                      </td>
                      <td className="px-4 py-3">{row.academic.placement.groupCode}</td>
                      <td className="px-4 py-3">
                        {row.academic.courseResults.length} kết quả
                        {semesterPreview(row.code)?.currentSemester !== undefined && <div className="mt-1 whitespace-nowrap text-xs text-slate-500">
                          <p>Kỳ chương trình: {semesterPreview(row.code)?.currentSemester ?? 'Chưa xác định'}</p>
                          <p>Kỳ thực tế: {semesterPreview(row.code)?.actualSemester ?? 'Chưa xác định'}</p>
                        </div>}
                      </td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${rowErrors(row).length ? 'bg-red-100 text-red-700' : previewSignature ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800'}`}>{rowErrors(row).length ? 'Có lỗi' : previewSignature ? 'Hợp lệ' : 'Chờ kiểm tra'}</span></td>
                      <td className="max-w-64 px-4 py-3 text-red-700">{rowErrors(row).join('; ') || '—'}</td>
                      <td className="px-4 py-3"><input type="checkbox" aria-label={`Bỏ qua ${row.code}`} className="h-4 w-4 accent-orange-600" checked={skipped.has(row.code)} disabled={!!busy} onChange={() => toggleSkip(row.code)} /></td>
                      <td className="px-4 py-3">
                        <button
                          className="font-medium text-orange-700 hover:underline"
                          aria-expanded={selected?.code === row.code}
                          onClick={() => setSelected(selected?.code === row.code ? null : row)}
                        >
                          {selected?.code === row.code ? 'Ẩn bảng điểm' : 'Xem bảng điểm'}
                        </button>
                      </td>
                    </tr>
                    {selected?.code === row.code && <tr className="border-t border-orange-100 bg-orange-50/30"><td colSpan={17} className="p-4"><StudentImportCourseResults student={row} catalogs={catalogs} /></td></tr>}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {selectedErrorCount > 0 && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Còn {selectedErrorCount} sinh viên có lỗi được chọn. Hãy sửa file hoặc bỏ qua các dòng lỗi rồi bấm Xác nhận Import.</p>}
          </section>
        )}
        {preview && !busy && (
          <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            Kiểm tra: {preview.total} sinh viên, tạo mới {preview.created}, hồ
            sơ hiện có {preview.updated}. Dữ liệu chưa được lưu.
          </p>
        )}
        {result && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <h3 className="font-semibold text-slate-900">Kết quả nhập {result.total} sinh viên</h3>
            {!!result.students?.some(student => student.ojt202EligibilityAssigned) && <p role="status" className="font-semibold">
              {result.students.filter(student => student.ojt202EligibilityAssigned).length} sinh viên được gán đủ điều kiện OJT vì lần học OJT202 mới nhất đã đạt.
            </p>}
            <StudentImportResults result={result} />
            <Link to="/education/ojt-conditions" className="inline-flex rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white hover:bg-orange-700">
              Xét điều kiện
            </Link>
          </div>
        )}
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
    {!student.academic.courseResults.length ? <p className="text-slate-500">Chưa có kết quả học tập trong tệp.</p> : <table className="w-full table-fixed text-left text-sm">
      <colgroup><col className="w-[20%]" /><col className="w-[32%]" /><col className="w-[14%]" /><col className="w-[20%]" /><col className="w-[14%]" /></colgroup>
      <thead className="border-b border-[#CBD5E1] bg-[#EFF6FF] text-[#334155]"><tr>{['Mã môn', 'Học kỳ ghi nhận', 'Lần học', 'Trạng thái', 'Điểm số'].map(label => <th key={label} className="px-3 py-2 font-semibold">{label}</th>)}</tr></thead>
      <tbody>{student.academic.courseResults.map((result, index) => <tr key={index} className="border-t border-[#E2E8F0] bg-white transition-colors duration-150 hover:bg-[#EAF2FF]">
        <td className="break-words px-3 py-2 font-medium">{result.courseCode}</td>
        <td className="break-words px-3 py-2">{catalogs?.periods.find(p => p.id === result.academicPeriodId)?.label ?? result.academicPeriodId}</td>
        <td className="px-3 py-2">{result.attemptNumber ?? 1}</td>
        <td className="px-3 py-2">{resultStatusLabels[result.status] ?? result.status}</td>
        <td className="px-3 py-2">{result.score ?? '—'}</td>
      </tr>)}</tbody>
    </table>}
  </div>;
}

export default EducationStudentImport;
