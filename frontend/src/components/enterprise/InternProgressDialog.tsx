import { createPortal } from 'react-dom';
import { ListTodo, Trash2 } from 'lucide-react';
import { taskStatusLabels } from '@/components/enterprise/AssignedTasks';
import { EnterpriseTaskSubmissionDetails } from '@/components/enterprise/EnterpriseTaskSubmissionDetails';
import type { EnterpriseIntern, InternTask, InternTaskStatusFilter } from '@/types/enterprise/enterpriseTypes';
import { displayTaskTime } from '@/utils/shared/taskTime';

interface InternProgressDialogProps {
  intern: EnterpriseIntern;
  tasks: readonly InternTask[];
  statusFilter: InternTaskStatusFilter;
  onStatusChange: (status: InternTaskStatusFilter) => void;
  onClose: () => void;
  onDelete: (task: InternTask) => void;
}

// Hộp tiến độ của một sinh viên gồm thống kê, bộ lọc nhiệm vụ và mục xem bài nộp.
export function InternProgressDialog({
  intern, tasks, statusFilter, onStatusChange, onClose, onDelete,
}: InternProgressDialogProps) {
  const visibleTasks = statusFilter === 'ALL' ? tasks : tasks.filter(task => task.status === statusFilter);

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
      <div role="dialog" aria-modal="true" aria-labelledby="intern-progress-title" className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[calc(100dvh-2rem)]">
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-gradient-to-r from-slate-50 via-white to-orange-50/30">
          <div className="min-w-0 break-words">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="intern-progress-title" className="font-extrabold text-slate-900 text-base">
                {intern.fullName}
              </h3>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-bold">
                MSSV: {intern.studentCode}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  intern.status === 'RISK'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {intern.status === 'RISK' ? 'Chậm tiến độ' : 'Đúng tiến độ'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {intern.position} • Chuyên ngành: {intern.major} • Mentor:{' '}
              <strong>{intern.mentorName}</strong>
            </p>
          </div>

          <button
            onClick={onClose}
            aria-label="Đóng chi tiết sinh viên"
            className="shrink-0 w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-center">
              <span className="text-[11px] text-slate-400 font-semibold block uppercase">
                Tiến độ hoàn thành
              </span>
              <span className="text-lg font-extrabold text-slate-900 mt-0.5 block">
                {intern.progressPercent}%
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-center">
              <span className="text-[11px] text-slate-400 font-semibold block uppercase">
                Nhiệm vụ xong
              </span>
              <span className="text-lg font-extrabold text-emerald-600 mt-0.5 block">
                {intern.completedTasks} / {intern.totalTasks}
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-center">
              <span className="text-[11px] text-slate-400 font-semibold block uppercase">
                Điểm danh làm việc
              </span>
              <span className="text-lg font-extrabold text-blue-600 mt-0.5 block">
                {intern.attendanceDays} ngày
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center space-x-2">
                <ListTodo className="w-4 h-4 text-orange-600" />
                <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                  Danh sách nhiệm vụ ({visibleTasks.length})
                </h4>
              </div>

              <select
                aria-label="Lọc trạng thái nhiệm vụ"
                value={statusFilter}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === 'ALL' || value === 'TODO' || value === 'DONE' || value === 'OVERDUE') onStatusChange(value);
                }}
                className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none"
              >
                <option value="ALL">Tất cả nhiệm vụ</option>
                <option value="TODO">Chưa làm</option>
                <option value="OVERDUE">Quá hạn</option>
                <option value="DONE">Đã xong</option>
              </select>
            </div>

            {visibleTasks.length === 0 ? (
              <div className="p-8 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400">
                Chưa có nhiệm vụ nào trong danh mục này.
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleTasks.map((task) => (
                  <div
                    key={task.id}
                    className="p-3.5 rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 transition-all shadow-xs space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-slate-900 text-xs">
                            {task.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              task.status === 'DONE'
                                ? 'bg-emerald-100 text-emerald-700'
                                : task.status === 'OVERDUE'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {taskStatusLabels[task.status]}
                          </span>
                        </div>
                        <p className="text-slate-600 mt-1 leading-relaxed text-[11px]">
                          {task.description || 'Không có mô tả chi tiết.'}
                        </p>
                      </div>

                      <div className="flex items-center space-x-1.5 flex-shrink-0">
                        <button disabled={!task.canDelete}
                          onClick={() => onDelete(task)}
                          className="p-1 rounded-lg text-slate-400 enabled:hover:text-rose-600 disabled:opacity-30"
                          title={task.canDelete ? "Xóa nhiệm vụ" : "Đã có hoạt động, không thể xóa"}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span>
                          Hạn chót: <strong className="text-slate-700">{displayTaskTime(task.deadline)}</strong>
                        </span>
                        <span>
                          Giao bởi: <strong className="text-slate-700">{task.assignedBy}</strong>
                        </span>
                      </div>
                      {task.createdAt && <span>Ngày giao: {displayTaskTime(task.createdAt)}</span>}
                    </div>
                    <EnterpriseTaskSubmissionDetails taskId={Number(task.id)} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 px-6 py-3 border-t border-slate-100 flex items-center justify-end bg-slate-50/50">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
