import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ClipboardList,
  Clock3,
  CheckCircle2,
  FileText,
  Search,
  Send,
  Upload,
  UserRound,
} from 'lucide-react';
import { useStudentPortal } from '@/contexts/StudentPortalContext';
import { useStudentResource } from '@/hooks/student/useStudentResource';
import { getAssignedTasks, getTaskSemesters, getTaskSubmissions, submitAssignedTask } from '@/services/studentService';
import type { Task } from '@/types/student/portal';
import { StudentBanner } from '@/components/student/StudentBanner';
import { TaskSubmissionsDialog } from '@/components/student/TaskSubmissionsDialog';
import { displayTaskTime } from '@/utils/shared/taskTime';
import { notifyStudent } from '@/utils/student/studentToast';
import { buttonClass, dateText, Empty, Pagination, ResourceState, statusText } from '@/components/student/PortalUI';

type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
type TaskFilter = 'ALL' | TaskStatus;

const filters: { value: TaskFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'TODO', label: 'Chưa thực hiện' },
  { value: 'IN_PROGRESS', label: 'Đang thực hiện' },
  { value: 'DONE', label: 'Hoàn thành' },
];

function taskStatus(task: Task): TaskStatus {
  const status = task.status.toUpperCase();
  return status === 'DONE' || status === 'COMPLETED'
    ? 'DONE'
    : status === 'IN_PROGRESS'
      ? 'IN_PROGRESS'
      : 'TODO';
}

function statusStyle(status: TaskStatus) {
  if (status === 'DONE') return 'bg-emerald-50 text-emerald-700';
  if (status === 'IN_PROGRESS') return 'bg-orange-50 text-orange-700';
  return 'bg-slate-100 text-slate-600';
}

function deadlineNotice(task: Task) {
  if (taskStatus(task) === 'DONE') return null;
  const due = task.dueAt ?? task.dueDate;
  if (!due) return null;
  const timeLeft = new Date(due).getTime() - Date.now();
  if (!Number.isFinite(timeLeft)) return null;
  if (timeLeft < 0) return { label: 'Quá hạn', style: 'bg-red-50 text-red-700' };
  if (timeLeft <= 3 * 24 * 60 * 60 * 1000)
    return { label: 'Sắp đến hạn', style: 'bg-orange-50 text-orange-700' };
  return null;
}

function ProgressContent({ semesterId, semesterFilter, portalStatus }: {
  semesterId?: number;
  semesterFilter: ReactNode;
  portalStatus: ReactNode;
}) {
  const { profile, revision } = useStudentPortal();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<TaskFilter>('ALL');
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const tasks = useStudentResource(
    `assigned-tasks:${profile!.id}:${semesterId ?? 'all'}:${revision}:${page}`,
    signal => getAssignedTasks(semesterId, page, signal),
  );
  const taskPage = tasks.data ?? { items: [], total: 0 };
  const visibleTasks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return taskPage.items.filter(task => {
      const matchesSearch = `${task.name} ${task.description ?? ''} ${task.assignedByName ?? ''}`.toLocaleLowerCase().includes(query);
      return matchesSearch && (filter === 'ALL' || taskStatus(task) === filter);
    });
  }, [taskPage.items, search, filter]);
  const counts = useMemo(() => {
    const values: Record<TaskFilter, number> = { ALL: taskPage.items.length, TODO: 0, IN_PROGRESS: 0, DONE: 0 };
    for (const task of taskPage.items) values[taskStatus(task)] += 1;
    return values;
  }, [taskPage.items]);

  useEffect(() => {
    if (!visibleTasks.length) {
      setSelectedTaskId(null);
    } else if (!visibleTasks.some(task => task.id === selectedTaskId)) {
      setSelectedTaskId(visibleTasks[0].id);
    }
  }, [visibleTasks, selectedTaskId]);

  const activeTask = visibleTasks.find(task => task.id === selectedTaskId) ?? visibleTasks[0] ?? null;
  const dueNotice = activeTask ? deadlineNotice(activeTask) : null;

  return (
    <>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Tổng quan nhiệm vụ">
        {([
          { label: taskPage.total > counts.ALL ? 'Nhiệm vụ trong trang' : 'Tổng nhiệm vụ', value: counts.ALL, icon: ClipboardList, tone: 'bg-blue-50 text-blue-700' },
          { label: 'Đang thực hiện', value: counts.IN_PROGRESS, icon: Clock3, tone: 'bg-orange-50 text-orange-700' },
          { label: 'Đã hoàn thành', value: counts.DONE, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
        ] as const).map(item => <div key={item.label} className="student-panel flex items-center gap-3 px-4 py-3">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${item.tone}`}><item.icon size={20} /></span>
          <span className="min-w-0"><span className="block text-xs font-medium text-slate-500">{item.label}</span><span className="mt-0.5 block text-xl font-bold tabular-nums text-slate-900">{item.value}</span></span>
        </div>)}
      </section>

      {semesterFilter}
      {portalStatus}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(17rem,0.86fr)_minmax(0,1.14fr)]">
        <section className="student-panel flex flex-col lg:min-h-[30rem]" aria-label="Danh sách nhiệm vụ">
          <div className="border-b border-slate-200 p-4">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900"><ClipboardList size={19} className="text-orange-600" /> Nhiệm vụ được giao</h2>
          <div className="relative">
            <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Tìm nhiệm vụ"
              placeholder="Tìm nhiệm vụ"
              value={search}
              onChange={event => setSearch(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Lọc nhiệm vụ theo trạng thái">
            {filters.map(item => (
              <button
                key={item.value}
                type="button"
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
                className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  filter === item.value
                    ? 'border-orange-100 bg-orange-100 text-orange-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-orange-200 hover:text-orange-700'
                }`}
              >
                {item.label} <span className="ml-1 tabular-nums opacity-70">{counts[item.value]}</span>
              </button>
            ))}
          </div>
          </div>

          <ResourceState loading={tasks.loading} error={tasks.error} retry={tasks.reload} />
          {tasks.loading && !taskPage.items.length ? (
            <div className="flex flex-1 items-center justify-center text-sm text-slate-500">Đang tải nhiệm vụ…</div>
          ) : tasks.error ? null : !visibleTasks.length ? (
            <div className="flex flex-1 items-center justify-center px-3 text-center">
              <Empty>
                {search || filter !== 'ALL'
                    ? 'Không có nhiệm vụ phù hợp với bộ lọc.'
                    : 'Chưa có nhiệm vụ được giao.'}
              </Empty>
            </div>
          ) : (
            <div className="flex-1 space-y-2 overflow-y-auto p-3 sm:p-4 lg:max-h-[30rem]" role="list" aria-label="Các nhiệm vụ">
              {visibleTasks.map(task => {
                const status = taskStatus(task);
                const due = task.dueAt ?? task.dueDate;
                const isSelected = activeTask?.id === task.id;
                return (
                  <div key={task.id} role="listitem">
                    <button
                      type="button"
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => {
                        setSelectedTaskId(task.id);
                        if (!window.matchMedia('(min-width: 1024px)').matches) document.getElementById('student-task-detail')?.scrollIntoView({ block: 'start' });
                      }}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        isSelected
                          ? 'border-orange-300 bg-orange-50/70 shadow-sm ring-1 ring-orange-100'
                          : 'border-slate-200 bg-white hover:border-orange-200 hover:bg-orange-50/30'
                      }`}
                    >
                      <span className="flex items-start gap-3">
                        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${statusStyle(status)}`}>
                          {status === 'DONE' ? <Check size={18} /> : status === 'IN_PROGRESS' ? <Clock3 size={18} /> : <ClipboardList size={18} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-start justify-between gap-2">
                            <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-900">{task.name}</span>
                            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusStyle(status)}`}>{statusText(status)}</span>
                          </span>
                          <span className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                            <CalendarDays size={14} aria-hidden="true" />
                            Hạn nộp: {displayTaskTime(due)}
                          </span>
                          <span className="mt-1.5 flex items-start gap-1.5 text-xs leading-5 text-slate-500">
                            <UserRound size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                            <span className="min-w-0 break-words">Giao bởi: {task.assignedByName?.trim() || 'Chưa cập nhật người giao nhiệm vụ'}</span>
                          </span>
                        </span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-auto border-t border-slate-100 px-4 py-3">
            <div className="flex items-center">
              <Pagination
                page={page}
                total={taskPage.total}
                visibleCount={search.trim() || filter !== 'ALL' ? visibleTasks.length : undefined}
                onChange={setPage}
                disabled={tasks.loading}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">Danh sách tự cập nhật khi bạn quay lại trang.</p>
          </div>
        </section>

        <section id="student-task-detail" className="student-panel scroll-mt-20 overflow-hidden" aria-label="Chi tiết nhiệm vụ">
          {activeTask ? (
            <>
              <header className="border-b border-slate-200 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold leading-snug text-slate-900 sm:text-2xl">{activeTask.name}</h2>
                    {activeTask.company?.name && <p className="mt-1 text-sm text-slate-500">{activeTask.company.name}</p>}
                  </div>
                  {dueNotice && (
                    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${dueNotice.style}`}>
                      <AlertTriangle size={15} /> {dueNotice.label}
                    </span>
                  )}
                </div>
                <div className="mt-4 flex items-start gap-3 rounded-xl border border-orange-100 bg-orange-50/60 px-3.5 py-3">
                  <UserRound size={18} className="mt-0.5 shrink-0 text-orange-600" aria-hidden="true" />
                  <div className="min-w-0"><p className="text-xs font-medium text-slate-500">Mentor / Leader giao nhiệm vụ</p><p className="mt-1 break-words text-sm font-semibold text-slate-800">{activeTask.assignedByName?.trim() || 'Chưa cập nhật người giao nhiệm vụ'}</p></div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
                  <span className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${statusStyle(taskStatus(activeTask))}`}>
                    {taskStatus(activeTask) === 'DONE' ? <Check size={15} /> : <Clock3 size={15} />}
                    {statusText(taskStatus(activeTask))}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <CalendarDays size={17} className="text-slate-500" />
                    Hạn nộp {displayTaskTime(activeTask.dueAt ?? activeTask.dueDate)}
                  </span>
                </div>
              </header>

              <section className="border-b border-slate-100 px-5 py-5 sm:px-6">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <FileText size={20} /> Yêu cầu nhiệm vụ
                </h3>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                  {activeTask.description || 'Doanh nghiệp chưa bổ sung mô tả cho nhiệm vụ này.'}
                </p>
              </section>

              <section className="px-5 py-5 sm:px-6">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Upload size={20} /> Bài nộp của bạn
                </h3>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3.5 sm:px-4">
                  <div className="min-w-0 text-sm">
                    {activeTask.latestSubmission ? (
                      <>
                        <p className="font-semibold text-emerald-700">
                          Đã nộp · {dateText(activeTask.latestSubmission.submittedAt)}
                          {activeTask.latestSubmission.isLate && <span className="ml-2 text-amber-700">Nộp sau hạn</span>}
                        </p>
                        <p className="mt-1 line-clamp-2 break-all text-slate-600">{activeTask.latestSubmission.content || activeTask.latestSubmission.attachment?.fileName}</p>
                      </>
                    ) : (
                      <p className="text-slate-600">Chưa nộp bài</p>
                    )}
                  </div>
                  <button
                    type="button"
                    className={buttonClass + ' inline-flex shrink-0 items-center gap-2 rounded-lg'}
                    onClick={() => setSelectedTask(activeTask)}
                  >
                    <Send size={16} />
                    {activeTask.canSubmit ? activeTask.latestSubmission ? 'Nộp lại' : 'Nộp bài' : 'Xem bài nộp'}
                  </button>
                </div>
              </section>
            </>
          ) : (
            <div className="flex min-h-[30rem] flex-col items-center justify-center px-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <ClipboardList size={24} />
              </span>
              <h2 className="mt-4 font-bold text-slate-800">Chọn một nhiệm vụ</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">Thông tin yêu cầu, hạn nộp và bài nộp sẽ hiển thị tại đây.</p>
            </div>
          )}
        </section>
      </div>

      {selectedTask && (
        <TaskSubmissionsDialog
          taskId={selectedTask.id}
          name={selectedTask.name}
          assignedByName={selectedTask.assignedByName}
          initialContent={selectedTask.latestSubmission?.content}
          load={(historyPage, signal) => getTaskSubmissions(selectedTask.id, historyPage, signal)}
          submit={selectedTask.canSubmit ? (content, attachment) => submitAssignedTask(selectedTask.id, content, attachment) : undefined}
          onClose={() => setSelectedTask(null)}
          onSubmitted={() => { setSelectedTask(null); notifyStudent('Đã gửi bài nộp cho doanh nghiệp.'); tasks.reload(); }}
        />
      )}
    </>
  );
}

export default function StudentOJTProgress() {
  const portal = useStudentPortal();
  const ready = !portal.loading && !portal.error && !!portal.profile;
  const [requestedSemesterId, setRequestedSemesterId] = useState<number>();
  const semesterOptions = useStudentResource(
    ready ? `task-semesters:${portal.profile?.id}:${portal.revision}` : null,
    getTaskSemesters,
  );
  const semesters = semesterOptions.data ?? [];
  const semesterId = semesters.some(semester => semester.id === requestedSemesterId) ? requestedSemesterId : undefined;

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <StudentBanner
        title="Nhiệm vụ thực tập"
        description="Theo dõi yêu cầu, hạn nộp và bài nộp cho các nhiệm vụ OJT."
        badge={null}
      />

      {ready ? (
        <ProgressContent
          key={semesterId??'all'}
          semesterId={semesterId}
          semesterFilter={
            <div className="student-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor="ojt-semester-filter" className="text-sm font-medium text-slate-600">Kỳ thực tập</label>
              <select id="ojt-semester-filter" value={semesterId ?? ''} disabled={semesterOptions.loading} onChange={event => setRequestedSemesterId(Number(event.target.value) || undefined)} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 sm:w-auto">
                <option value="">Tất cả kỳ OJT</option>
                {semesters.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </div>
          }
          portalStatus={<>
            <ResourceState loading={portal.loading} refreshing={portal.refreshing} error={portal.error} retry={portal.refresh} />
            <ResourceState loading={semesterOptions.loading} error={semesterOptions.error} retry={semesterOptions.reload} />
            {portal.warnings.map(warning => (
              <div key={warning} role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                {warning}{' '}
                <button type="button" className="underline" onClick={portal.refresh}>Thử lại</button>
              </div>
            ))}
          </>}
        />
      ) : (
        <>
          <ResourceState loading={portal.loading} refreshing={portal.refreshing} error={portal.error} retry={portal.refresh} />
          {portal.warnings.map(warning => (
            <div key={warning} role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              {warning}{' '}
              <button type="button" className="underline" onClick={portal.refresh}>Thử lại</button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
