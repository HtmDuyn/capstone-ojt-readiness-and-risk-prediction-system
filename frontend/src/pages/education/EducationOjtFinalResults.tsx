import { useEducationOjtFinalResults } from '@/hooks/education/useEducationOjtFinalResults';
import { PageBanner } from "@/components/common/PageBanner";
import { educationFilterClass, educationInputClass, educationPanelClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/components/education/EducationWorkspaceUi';
import { EducationPagination } from '@/components/education/EducationPagination';
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass } from '@/components/education/EducationTableUi';
import { EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';
import { educationFormHintClass, educationFormSectionClass, educationLabelClass } from '@/components/education/EducationFormUi';
import { CheckCircle2, Search, UserRound } from 'lucide-react';
import { StudentDialog } from '@/components/student/StudentDialog';

import React from "react";

const statuses: Record<string, string> = {
  PASSED: "PASSED",
  FAILED: "FAILED",
};
const EducationOjtFinalResults: React.FC = () => {
  const { data, allTotal, totalError, selected, setSelected, semesterId, setSemesterId, search, setSearch, status, setStatus, page, setPage, loading, error, setError, semesters, semesterError } = useEducationOjtFinalResults();
  const totalPages = data ? Math.max(1, Math.ceil(data.total / 20)) : 1;
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <PageBanner
        variant="education"
        title="Kết quả OJT cuối kỳ"
        description="Kết quả môn OJT202 trong lịch sử học vụ của sinh viên."
        badge="Phòng Đào tạo"
      />
      <section className={educationPanelClass}>
        <div className={`${educationSectionHeaderClass} grid grid-cols-[40px_minmax(0,1fr)] items-start gap-3 sm:flex sm:flex-wrap sm:items-center`}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><CheckCircle2 size={20}/></span>
          <div className="min-w-0 sm:mr-auto"><h2 className="font-bold text-slate-900">Danh sách kết quả</h2><p className="mt-0.5 text-xs text-slate-500">Lần học OJT202 mới nhất của sinh viên trong từng kỳ học</p></div>
          {data && <span className="col-start-2 w-fit max-w-full break-words rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-600">{data.total} kết quả</span>}
        </div>
        <div className={`${educationFilterClass} m-4 grid gap-4 sm:m-5 sm:grid-cols-2 xl:m-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,0.9fr)]`}>
          <label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600 sm:col-span-2 xl:col-span-1">
            Tìm sinh viên
            <span className="relative block">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true"/>
            <input
            aria-label="Tìm kết quả OJT"
            className={`${educationInputClass} pl-10 font-normal`}
            placeholder="Mã hoặc tên sinh viên"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            />
            </span>
          </label>
          <label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">
            Kỳ OJT
          <select
            aria-label="Kỳ OJT"
            className={educationInputClass}
            value={semesterId}
            onChange={(e) => {
              setSemesterId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả kỳ OJT</option>
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          </label>
          <label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">
            Trạng thái kết quả
          <select
            aria-label="Trạng thái kết quả"
            className={educationInputClass}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả</option>
            {Object.entries(statuses).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
          </label>
        </div>
        {(error || semesterError) && <ErrorNotice message={error || semesterError} className="mx-4 mb-4 sm:mx-5 sm:mb-5 xl:mx-6" />}
        {loading && <LoadingState title="Đang tải kết quả..." />}
        {data && (
          <>
            {data.items.length > 0 ? <>
              <div role="region" className={educationTableScrollClass} tabIndex={0} aria-label="Bảng kết quả OJT cuối kỳ">
                <table className={`${educationTableClass} min-w-[900px]`}>
                  <thead className={`${educationTableHeadClass} sticky top-0`}>
                    <tr>
                      <th scope="col" className={`${educationTableHeaderCellClass} w-16 text-center`}>STT</th>
                      <th scope="col" className={`${educationTableHeaderCellClass} w-36`}>MSSV</th>
                      <th scope="col" className={`${educationTableHeaderCellClass} min-w-48`}>Họ và tên</th>
                      <th scope="col" className={`${educationTableHeaderCellClass} w-44`}>Kỳ học</th>
                      <th scope="col" className={`${educationTableHeaderCellClass} w-40 text-center`}>Điểm OJT202</th>
                      <th scope="col" className={`${educationTableHeaderCellClass} w-48`}>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((r, index) => (
                      <tr key={r.id} role="button" tabIndex={0} aria-label={`Xem chi tiết kết quả OJT của ${r.fullName}`} onClick={() => { setSelected(r); setError(''); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(r); setError(''); } }} className={`${educationTableRowClass} cursor-pointer !align-middle focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-orange-500`}>
                        <td className={`${educationTableCellClass} text-center tabular-nums text-slate-600`}>{(page - 1) * 20 + index + 1}</td>
                        <td className={`${educationTableCellClass} whitespace-nowrap font-semibold text-slate-700`}>{r.studentCode}</td>
                        <td className={`${educationTableCellClass} font-medium text-slate-900`}>{r.fullName}</td>
                        <td className={`${educationTableCellClass} whitespace-nowrap font-medium text-slate-800`}>{r.academicPeriodCode ?? r.semesterCode}</td>
                        <td className={`${educationTableCellClass} text-center`}><span className="font-bold tabular-nums text-slate-900">{r.officialScore ?? "—"}</span><span className="ml-1 text-xs text-slate-500">/ 10</span></td>
                        <td className={educationTableCellClass}><span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${r.outcome === 'PASSED' ? 'bg-emerald-50 text-emerald-700' : r.outcome === 'FAILED' ? 'bg-rose-50 text-rose-700' : 'text-slate-500'}`}>{statuses[r.outcome ?? ''] ?? '-'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.total > 20 && <EducationPagination page={page} totalPages={totalPages} onPageChange={setPage} disabled={loading} total={data.total} pageSize={20} itemLabel="kết quả" ariaLabel="Phân trang kết quả OJT cuối kỳ" />}
            </> : !loading && !error && !semesterError && (totalError
              ? <ErrorNotice message={totalError} className="m-4 sm:m-5 xl:m-6" />
              : allTotal === 0 || (allTotal === null && !search.trim() && !semesterId && !status)
                ? <EmptyState title="Chưa có kết quả OJT cuối kỳ" icon={<CheckCircle2 size={22} />} />
                : allTotal === null
                  ? <LoadingState title="Đang kiểm tra dữ liệu..." />
                  : <EmptyState title="Không tìm thấy kết quả phù hợp với điều kiện tìm kiếm." icon={<Search size={22} />} />)}
          </>
        )}
      </section>
      {selected && (
        <StudentDialog variant="education" title="Chi tiết kết quả OJT" onClose={() => setSelected(null)}>
          <div className="space-y-5">
            <section className={educationFormSectionClass}>
              <div className="flex min-w-0 items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-orange-100 bg-orange-50 text-orange-600"><UserRound size={21} aria-hidden="true"/></span>
              <div className="min-w-0"><p className={educationLabelClass}>Sinh viên</p><h3 className="mt-1 break-words text-base font-bold leading-6 text-slate-900">{selected.fullName}</h3><p className={`${educationFormHintClass} mt-1 break-words font-mono`}>{selected.studentCode}</p></div>
              </div>
            </section>
            <section className={educationFormSectionClass}>
            <h3 className="text-sm font-bold text-slate-900">Thông tin kết quả</h3>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              {[
                ['Môn học', 'OJT202'],
                ['Kỳ học', selected.academicPeriodCode ?? '—'],
                ['Lần học', selected.attemptNumber ?? '—'],
                ['Điểm OJT202', selected.officialScore ?? '—'],
                ['Điểm chữ', selected.grade ?? '—'],
                ['Kết quả', statuses[selected.outcome ?? ''] ?? '-'],
                ['Ngày ghi nhận', selected.recordedAt ? new Date(selected.recordedAt).toLocaleString('vi-VN') : '—'],
              ].map(([label, value]) => <div key={label} className="min-w-0 rounded-xl border border-slate-200/70 bg-white px-3.5 py-3"><dt className={educationLabelClass}>{label}</dt><dd className={`mt-1.5 break-words font-semibold leading-5 ${label === 'Kết quả' && selected.outcome === 'PASSED' ? 'text-emerald-700' : label === 'Kết quả' && selected.outcome === 'FAILED' ? 'text-rose-700' : 'text-slate-800'}`}>{value}</dd></div>)}
            </dl>
            </section>
          </div>
        </StudentDialog>
      )}
    </div>
  );
};
export default EducationOjtFinalResults;
