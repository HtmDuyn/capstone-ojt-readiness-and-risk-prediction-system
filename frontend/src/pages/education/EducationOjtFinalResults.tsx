import { useEducationOjtFinalResults } from '@/hooks/education/useEducationOjtFinalResults';
import { PageBanner } from "@/components/common/PageBanner";
import { CheckCircle2, Search } from 'lucide-react';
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
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><CheckCircle2 size={20}/></span>
          <div className="mr-auto"><h2 className="font-bold text-slate-900">Danh sách kết quả</h2><p className="mt-0.5 text-xs text-slate-500">Lần học OJT202 mới nhất của sinh viên trong từng kỳ học</p></div>
          {data && <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-600">{data.total} kết quả</span>}
        </div>
        <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(240px,1fr)_220px_220px] sm:p-5">
          <label className="relative block min-w-0">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input
            aria-label="Tìm kết quả OJT"
            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-3 text-sm outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
            placeholder="Mã hoặc tên sinh viên"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            />
          </label>
          <select
            aria-label="Kỳ OJT"
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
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
          <select
            aria-label="Trạng thái kết quả"
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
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
        </div>
        {(error || semesterError) && (
          <p role="alert" className="px-4 pb-3 text-sm text-red-700">
            {error || semesterError}
          </p>
        )}
        {loading && <p role="status" className="px-5 py-5 text-sm text-slate-500 sm:px-6">Đang tải kết quả...</p>}
        {data && (
          <>
            {data.items.length > 0 ? <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th scope="col" className="w-16 px-3 py-3 text-center font-semibold">STT</th>
                      <th scope="col" className="w-36 px-5 py-3 font-semibold">MSSV</th>
                      <th scope="col" className="min-w-48 px-4 py-3 font-semibold">Họ và tên</th>
                      <th scope="col" className="w-44 px-4 py-3 font-semibold">Kỳ học</th>
                      <th scope="col" className="w-40 px-4 py-3 text-center font-semibold">Điểm OJT202</th>
                      <th scope="col" className="w-48 px-4 py-3 font-semibold">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.items.map((r, index) => (
                      <tr key={r.id} role="button" tabIndex={0} aria-label={`Xem chi tiết kết quả OJT của ${r.fullName}`} onClick={() => { setSelected(r); setError(''); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(r); setError(''); } }} className="cursor-pointer bg-white align-middle transition-colors hover:bg-orange-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-orange-500">
                        <td className="px-3 py-3 text-center tabular-nums text-slate-600">{(page - 1) * 20 + index + 1}</td>
                        <td className="whitespace-nowrap px-5 py-3 font-semibold text-orange-700">{r.studentCode}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{r.fullName}</td>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">{r.academicPeriodCode ?? r.semesterCode}</td>
                        <td className="px-4 py-3 text-center"><span className="font-bold tabular-nums text-slate-900">{r.officialScore ?? "—"}</span><span className="ml-1 text-xs text-slate-500">/ 10</span></td>
                        <td className="px-4 py-3"><span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${r.outcome === 'PASSED' ? 'bg-emerald-50 text-emerald-700' : r.outcome === 'FAILED' ? 'bg-rose-50 text-rose-700' : 'text-slate-500'}`}>{statuses[r.outcome ?? ''] ?? '-'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.total > 20 && <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600 sm:justify-end">
                <span>Trang {page}/{totalPages}</span>
                <button type="button" disabled={loading || page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-3 py-2 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Trước</button>
                <button type="button" disabled={loading || page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-3 py-2 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Sau</button>
              </div>}
            </> : <p role="status" className="px-5 py-12 text-center text-sm text-slate-500">{allTotal === 0 || (allTotal === null && !search.trim() && !semesterId && !status)
              ? 'Chưa có kết quả OJT cuối kỳ'
              : totalError
                ? totalError
                : allTotal === null
                  ? 'Đang kiểm tra dữ liệu...'
                  : 'Không tìm thấy kết quả phù hợp với điều kiện tìm kiếm.'}</p>}
          </>
        )}
      </section>
      {selected && (
        <StudentDialog title="Chi tiết kết quả OJT" onClose={() => setSelected(null)}>
          <div className="space-y-4 p-2">
            <h3 className="text-lg font-semibold text-slate-900">{selected.fullName} · {selected.studentCode}</h3>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              {[
                ['Môn học', 'OJT202'],
                ['Kỳ học', selected.academicPeriodCode ?? '—'],
                ['Lần học', selected.attemptNumber ?? '—'],
                ['Điểm OJT202', selected.officialScore ?? '—'],
                ['Điểm chữ', selected.grade ?? '—'],
                ['Kết quả', statuses[selected.outcome ?? ''] ?? '-'],
                ['Ngày ghi nhận', selected.recordedAt ? new Date(selected.recordedAt).toLocaleString('vi-VN') : '—'],
              ].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 font-semibold text-slate-800">{value}</dd></div>)}
            </dl>
          </div>
        </StudentDialog>
      )}
    </div>
  );
};
export default EducationOjtFinalResults;
