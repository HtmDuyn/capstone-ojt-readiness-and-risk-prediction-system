import { ChevronLeft, ChevronRight, Eye } from 'lucide-react';
import { taskStatusLabels } from '@/components/enterprise/AssignedTasks';
import type { InternshipRosterRow } from '@/types/enterprise/enterpriseTypes';

interface InternshipRosterTableProps {
  interns: readonly InternshipRosterRow[];
  selectedIds: ReadonlySet<string>;
  isAllCurrentPageSelected: boolean;
  totalInterns: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  onToggleAll: () => void;
  onToggleIntern: (id: string) => void;
  onViewIntern: (id: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

// Bảng thực tập sinh hiển thị kết quả đã lọc, tiến độ và lựa chọn theo trang.
export function InternshipRosterTable({
  interns, selectedIds, isAllCurrentPageSelected, totalInterns, currentPage, totalPages, pageSize,
  onToggleAll, onToggleIntern, onViewIntern, onPageChange, onPageSizeChange,
}: InternshipRosterTableProps) {
  return (
    <div className="min-w-0 bg-white">
      <div role="region" aria-label="Danh sách thực tập sinh" tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-orange-500">
        <table className="w-full min-w-[1000px] border-collapse text-left text-sm">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
              <th className="py-3 px-4 w-12 text-center">
                <input
                  type="checkbox"
                  checked={isAllCurrentPageSelected}
                  onChange={onToggleAll}
                  className="w-4 h-4 rounded text-orange-600 focus:ring-orange-500 border-slate-300 cursor-pointer"
                  aria-label="Chọn tất cả sinh viên trang này"
                  title="Chọn tất cả sinh viên trang này"
                />
              </th>
              <th className="py-3 px-3 w-12 text-center">STT</th>
              <th className="py-3 px-4 min-w-[180px]">Sinh viên</th>
              <th className="py-3 px-4 min-w-[240px]">Vị trí OJT & Ngành</th>
              <th className="py-3 px-4 w-44">Tiến độ OJT</th>
              <th className="py-3 px-4 w-28 text-center">Nhiệm vụ</th>
              <th className="py-3 px-4 w-32 text-center">Trạng thái</th>
              <th className="py-3 px-4 w-36 text-center">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {interns.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                  Không tìm thấy sinh viên nào phù hợp với điều kiện tìm kiếm.
                </td>
              </tr>
            ) : (
              interns.map((intern, index) => {
                const isChecked = selectedIds.has(intern.id);
                const rowNumber = (currentPage - 1) * pageSize + index + 1;

                return (
                  <tr
                    key={intern.id}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      isChecked ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    <td className="py-3 px-4 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${intern.fullName} (${intern.studentCode})`}
                        checked={isChecked}
                        onChange={() => onToggleIntern(intern.id)}
                        className="w-4 h-4 rounded text-orange-600 focus:ring-orange-500 border-slate-300 cursor-pointer"
                      />
                    </td>

                    <td className="py-3 px-3 text-center text-slate-400 font-semibold">
                      {rowNumber}
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 text-xs">
                        {intern.fullName}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        MSSV: {intern.studentCode}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800 text-xs">
                        {intern.position}
                      </div>
                      <div className="mt-1 max-w-md break-words text-xs leading-relaxed text-slate-500">{intern.major}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center justify-between text-[11px] mb-1 font-semibold">
                        <span className="text-slate-500">Hoàn thành</span>
                        <span
                          className={
                            intern.taskStatus === 'OVERDUE' ? 'text-rose-600 font-bold' : 'text-slate-800 font-bold'
                          }
                        >
                          {intern.progressPercent}%
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-1.5 rounded-full transition-all ${
                            intern.taskStatus === 'OVERDUE' ? 'bg-rose-500' : 'bg-orange-500'
                          }`}
                          style={{ width: `${intern.progressPercent}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span className="font-bold text-slate-800 text-xs">
                        {intern.completedTasks} / {intern.totalTasks}
                      </span>
                      <div className="text-[10px] text-slate-400">tasks</div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          intern.taskStatus === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-700 border border-rose-200'
                            : intern.taskStatus === 'DONE'
                              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {taskStatusLabels[intern.taskStatus]}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => onViewIntern(intern.id)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-[11px] inline-flex items-center space-x-1 transition-colors"
                        title="Xem chi tiết & quản lý nhiệm vụ"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-500" />
                        <span>Tasks</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-3 bg-slate-50/60 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2">
          <span>
            Hiển thị <strong>{totalInterns === 0 ? 0 : (currentPage - 1) * pageSize + 1}</strong> -{' '}
            <strong>{Math.min(currentPage * pageSize, totalInterns)}</strong> trên tổng số{' '}
            <strong>{totalInterns}</strong> sinh viên
          </span>
          <span aria-hidden="true" className="hidden text-slate-300 sm:inline">|</span>
          <div className="flex items-center gap-1">
            <span>Hiển thị mỗi trang:</span>
            <select
              aria-label="Số sinh viên mỗi trang"
              value={pageSize}
              onChange={event => onPageSizeChange(Number(event.target.value))}
              className="px-2 py-0.5 bg-white border border-slate-200 rounded-md text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 self-end sm:self-auto">
          <button
            type="button"
            aria-label="Trang trước"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage === 1}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2 font-semibold">
            Trang {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            aria-label="Trang sau"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
