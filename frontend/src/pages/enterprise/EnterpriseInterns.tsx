import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { displayTaskTime, vietnamTaskMinute } from '@/utils/shared/taskTime';
import { createPortal } from 'react-dom';
import { AssignedTasks, TaskSummary, taskStatusLabels, useAssignedTasks } from '@/components/enterprise/AssignedTasks';
import { EnterpriseScreenHeader } from '@/components/enterprise/EnterpriseScreenHeader';
import { useEnterpriseRecruitmentFeedback } from '@/components/enterprise/EnterpriseRecruitmentNoticeDialog';
import {
  CheckSquare,
  ClipboardPlus,
  Search,
  Users,
  Trash2,
  Briefcase,
  ListTodo,
  Eye,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import {
  enterpriseService,
  type EnterpriseInternshipItem,
  type EnterpriseInternshipTask,
} from '@/services/enterpriseService';
import { EnterpriseIntern, InternTask } from '@/types/enterprise/enterpriseTypes';
import { enterprisePeriodLabels } from '@/utils/enterprise/recruitment';
import { loadInternshipTasks } from '@/utils/enterprise/enterpriseLists';
import { notifyEnterprise } from '@/utils/enterprise/enterpriseToast';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { useEnterprise } from '@/contexts/EnterpriseContext';
import { EnterpriseTaskSubmissionDetails } from '@/components/enterprise/EnterpriseTaskSubmissionDetails';
import { useEnterpriseCacheRefresh } from '@/hooks/enterprise/useEnterpriseCacheRefresh';

// Adapter: map API data to existing UI's expected format
const mapApiToIntern = (item: EnterpriseInternshipItem, total: number, completed: number): EnterpriseIntern => ({
  id: String(item.id),
  studentCode: item.student?.studentCode || '',
  fullName: item.student?.fullName || '',
  major: item.student?.programName || item.student?.programCode || '',
  position: item.position?.title || '',
  mentorName: item.enterpriseSupervisorName || item.academicSupervisor?.fullName || 'Chưa có người hướng dẫn',
  mentorEmail: item.academicSupervisor?.email || '',
  startDate: item.startDate ? new Date(item.startDate).toLocaleDateString('vi-VN') : '',
  progressPercent: total ? Math.round((completed / total) * 100) : 0,
  completedTasks: completed,
  totalTasks: total,
  attendanceDays: 0,
  assignmentStatus: item.status?.toUpperCase(),
  assignmentStartDate: item.startDate,
  assignmentEndDate: item.endDate,
  status: (['CANCELLED', 'CANCELED', 'FAILED'].includes(item.status?.toUpperCase() || '') ? 'RISK' : item.status?.toUpperCase() === 'COMPLETED' ? 'COMPLETED' : 'ONGOING') as 'ONGOING' | 'COMPLETED' | 'RISK',
});

const DEFAULT_TASK_MENTOR = 'Người hướng dẫn thực tập (mẫu)';

const mapApiToTask = (item: EnterpriseInternshipTask): InternTask => {
  return {
    id: String(item.id),
    ojtSemesterId: item.ojtSemesterId,
    ojtSemesterName: item.semester?.name || item.semester?.code || item.semesterCode,
    ojtPeriodStatus: item.periodStatus,
    internId: String(item.assignmentId),
    internName: item.student?.fullName || item.fullName || 'Sinh viên',
    internStudentCode: item.student?.studentCode || item.student?.code || item.studentCode,
    positionTitle: item.position?.title || item.positionTitle,
    title: item.name,
    description: item.description || '',
    deadline: item.dueAt || item.dueDate?.slice(0, 10) || '',
    status: item.enterpriseStatus,
    canDelete: item.canDelete,
    assignedBy: item.assignedByName?.trim() || 'Chưa cập nhật người giao nhiệm vụ',
    createdAt: item.assignedAt || item.assignedDate?.slice(0, 10),
  };
};

const isTaskAssignable = (intern: EnterpriseIntern) =>
  ['ASSIGNED', 'ACTIVE', 'IN_PROGRESS'].includes(intern.assignmentStatus || '');

const localDateString = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getApiErrorMessage = (error: unknown): string | null => {
  return friendlyErrorMessage(error, 'Không thể hoàn thành yêu cầu lúc này. Vui lòng thử lại.');
};

type TaskStatusFilter = 'ALL' | InternTask['status'];

const isTaskStatusFilter = (value: string): value is TaskStatusFilter =>
  value === 'ALL' || value === 'TODO' || value === 'OVERDUE' || value === 'DONE';

export const EnterpriseInterns: React.FC = () => {
  const { loading: profileLoading, companyId } = useEnterprise();
  const [roster, setRoster] = useState<EnterpriseInternshipItem[]>([]);
  const [tasks, setTasks] = useState<InternTask[]>([]);
  const [apiLoading, setApiLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [cacheRevision,setCacheRevision]=useState(0);
  useEnterpriseCacheRefresh(['/enterprise/internships:', '/internship-tasks:'],()=>setCacheRevision(value=>value+1),300);

  const interns = useMemo(() => {
    const counts = new Map<string, {total: number; completed: number; overdue: number}>();
    for (const task of tasks) {
      const entry = counts.get(task.internId) ?? {total: 0, completed: 0, overdue: 0};
      entry.total++;
      if (task.status === 'DONE') entry.completed++;
      if (task.status === 'OVERDUE') entry.overdue++;
      counts.set(task.internId, entry);
    }
    return roster.map(item => {
      const count = counts.get(String(item.id));
      const taskStatus: InternTask['status'] = count?.overdue ? 'OVERDUE'
        : count?.total && count.completed === count.total ? 'DONE' : 'TODO';
      return { ...mapApiToIntern(item, count?.total ?? 0, count?.completed ?? 0), taskStatus };
    });
  }, [roster, tasks]);

  const activeRequest = useRef<AbortController | null>(null);
  const fetchInternships = useCallback(async (silent = false) => {
    if (profileLoading || (silent && activeRequest.current)) return;
    activeRequest.current?.abort();
    if (!companyId) {
      setApiLoading(false);
      setApiError('Không tìm thấy doanh nghiệp để tải danh sách task.');
      return;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    if (!silent) setApiLoading(true);
    setApiError(null);
    try {
      const [internshipResponse, taskItems] = await Promise.all([
        enterpriseService.listInternships({}, controller.signal),
        loadInternshipTasks(companyId, controller.signal),
      ]);
      if (controller.signal.aborted) return;
      if (!internshipResponse?.success || !internshipResponse.data) {
        throw new Error('Không thể tải danh sách thực tập sinh.');
      }
      const taskRoster = internshipResponse.data.items.filter(item =>
        item.evaluation?.status !== 'SUBMITTED' && item.evaluationLocked !== true);
      const rosterIds = new Set(taskRoster.map(item => String(item.id)));
      setRoster(taskRoster);
      setTableSelectedIds(previous => previous.filter(id => rosterIds.has(id)));
      setModalSelectedInternIds(previous => previous.filter(id => rosterIds.has(id)));
      setTasks(taskItems.map(mapApiToTask));
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const message = getApiErrorMessage(err) ||
        (err instanceof Error ? err.message : 'Không thể tải danh sách thực tập sinh');
      setApiError(message);
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setApiLoading(false);
      }
    }
  }, [companyId, profileLoading,cacheRevision]);

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => { if (mounted) void fetchInternships(); });
    return () => {
      mounted = false;
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [fetchInternships]);

  // Selected intern for task detail modal
  const [viewingId, setViewingId] = useState<string | null>(null);
  const taskDeleteFeedback = useEnterpriseRecruitmentFeedback();
  const viewingIntern = interns.find(intern => intern.id === viewingId);
  const [taskTab,setTaskTab] = useState<'students'|'assigned'>('students');

  // Table selection checkboxes (bulk action on main table)
  const [tableSelectedIds, setTableSelectedIds] = useState<string[]>([]);
  const selectedPageContext = useRef('');

  // Modal State for task assignment
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [modalSelectedInternIds, setModalSelectedInternIds] = useState<string[]>([]);
  const [taskSubmitting, setTaskSubmitting] = useState(false);
  const [taskSubmitError, setTaskSubmitError] = useState<string | null>(null);
  const taskRequestRef = useRef<{ signature: string; idempotencyKey: string } | null>(null);

  // Form State (No priority field as requested)
  const [newTask, setNewTask] = useState<{
    title: string;
    description: string;
    deadline: string;
    assignedBy: string;
  }>({
    title: 'Báo cáo tiến độ thực tập tuần 1 (mẫu)',
    description: 'Mẫu yêu cầu: tổng hợp công việc được giao, kết quả thực hiện, khó khăn và kế hoạch tuần tiếp theo. Đính kèm tài liệu hoặc đường dẫn sản phẩm để người hướng dẫn rà soát. Điều chỉnh nội dung theo nhiệm vụ thực tế trước khi giao.',
    deadline: '',
    assignedBy: DEFAULT_TASK_MENTOR,
  });

  // Filter & Search states for the main table (Using dropdowns instead of tabs)
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOjtSemesterId, setSelectedOjtSemesterId] = useState('');
  const [selectedPeriodStatus, setSelectedPeriodStatus] = useState<'' | 'ACTIVE' | 'CLOSED' | 'PLANNED'>('');
  const [statusFilter, setStatusFilter] = useState<TaskStatusFilter>('ALL');
  const [taskStatusFilter, setTaskStatusFilter] = useState<TaskStatusFilter>('ALL');

  // Pagination for main table (optimized for 200+ students)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const ojtSemesterOptions = useMemo(() => {
    const semesters = new Map<number, string>();
    for (const task of tasks) {
      if (task.ojtSemesterId && (!selectedPeriodStatus || task.ojtPeriodStatus === selectedPeriodStatus)) {
        semesters.set(task.ojtSemesterId, task.ojtSemesterName || 'Đợt OJT chưa cập nhật tên');
      }
    }
    for (const item of roster) {
      if (!selectedPeriodStatus || item.periodStatus === selectedPeriodStatus) {
        semesters.set(item.ojtSemesterId, item.semester?.name || item.semester?.code || 'Đợt OJT chưa cập nhật tên');
      }
    }
    return [...semesters].sort(([first], [second]) => second - first);
  }, [roster, tasks, selectedPeriodStatus]);

  const periodInterns = useMemo(() => {
    const assignmentIds = new Set(roster
      .filter(item => (!selectedOjtSemesterId || String(item.ojtSemesterId) === selectedOjtSemesterId)
        && (!selectedPeriodStatus || item.periodStatus === selectedPeriodStatus))
      .map(item => String(item.id)));
    return interns.filter(intern => assignmentIds.has(intern.id));
  }, [interns, roster, selectedOjtSemesterId, selectedPeriodStatus]);

  const resetTaskSelection = () => {
    setCurrentPage(1);
    setTableSelectedIds([]);
    setModalSelectedInternIds([]);
    setTaskSubmitError(null);
  };

  const handleOjtSemesterChange = (value: string) => {
    setSelectedOjtSemesterId(value);
    resetTaskSelection();
  };

  const matchingTaskInternIds = useMemo(() => {
    const term = searchTerm.trim().toLocaleLowerCase('vi');
    return new Set(tasks.filter(task => task.title.toLocaleLowerCase('vi').includes(term)).map(task => task.internId));
  }, [tasks, searchTerm]);

  // Filtered interns list for main table
  const filteredInterns = useMemo(() => {
    return periodInterns.filter((intern) => {
      const term = searchTerm.trim().toLocaleLowerCase('vi');
      const matchSearch =
        intern.fullName.toLocaleLowerCase('vi').includes(term) ||
        intern.studentCode.toLocaleLowerCase('vi').includes(term) ||
        intern.position.toLocaleLowerCase('vi').includes(term) ||
        intern.mentorName.toLocaleLowerCase('vi').includes(term) ||
        matchingTaskInternIds.has(intern.id);
      const matchStatus = statusFilter === 'ALL' || intern.taskStatus === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [periodInterns, searchTerm, statusFilter, matchingTaskInternIds]);

  const filteredTasks = useMemo(() => {
    const term = searchTerm.trim().toLocaleLowerCase('vi');
    const matchingInternIds = new Set(interns.filter(intern =>
      [intern.fullName, intern.studentCode, intern.position, intern.mentorName]
        .some(value => value.toLocaleLowerCase('vi').includes(term))).map(intern => intern.id));
    return tasks.filter(task =>
      (!selectedOjtSemesterId || String(task.ojtSemesterId) === selectedOjtSemesterId)
      && (!selectedPeriodStatus || task.ojtPeriodStatus === selectedPeriodStatus)
      && (statusFilter === 'ALL' || task.status === statusFilter)
      && (matchingInternIds.has(task.internId) || [task.title, task.internName, task.internStudentCode, task.positionTitle]
        .some(value => value?.toLocaleLowerCase('vi').includes(term))));
  }, [tasks, interns, searchTerm, selectedOjtSemesterId, selectedPeriodStatus, statusFilter]);
  const taskView = useAssignedTasks(filteredTasks);

  // Paginated interns
  const totalPages = Math.ceil(filteredInterns.length / pageSize) || 1;
  useEffect(() => {
    setCurrentPage(previous => Math.min(previous, totalPages));
  }, [totalPages]);
  const paginatedInterns = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredInterns.slice(start, start + pageSize);
  }, [filteredInterns, currentPage, pageSize]);

  useEffect(() => {
    if (!paginatedInterns.length) return;
    const context = [companyId, currentPage, pageSize, searchTerm, selectedOjtSemesterId, selectedPeriodStatus, statusFilter].join('|');
    if (selectedPageContext.current === context) return;
    selectedPageContext.current = context;
    setTableSelectedIds(paginatedInterns.map(intern => intern.id));
  }, [companyId, currentPage, pageSize, searchTerm, selectedOjtSemesterId, selectedPeriodStatus, statusFilter, paginatedInterns]);

  // Main table select all toggle
  const isAllCurrentPageSelected =
    paginatedInterns.length > 0 &&
    paginatedInterns.every((i) => tableSelectedIds.includes(i.id));

  const handleToggleSelectAllPage = () => {
    if (isAllCurrentPageSelected) {
      const pageIds = new Set(paginatedInterns.map((i) => i.id));
      setTableSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const newIds = new Set([...tableSelectedIds, ...paginatedInterns.map((i) => i.id)]);
      setTableSelectedIds(Array.from(newIds));
    }
  };

  const handleToggleSelectRow = (id: string) => {
    setTableSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Open task assignment modal
  const handleOpenAssignModal = (initialIds?: string[]) => {
    const assignableInterns = filteredInterns.filter(isTaskAssignable);
    const assignableIds = new Set(assignableInterns.map((intern) => intern.id));
    const requestedIds = initialIds?.length
      ? initialIds
      : tableSelectedIds.length
        ? tableSelectedIds
        : assignableInterns.map((intern) => intern.id);
    const selectedIds = requestedIds.filter((id) => assignableIds.has(id));
    setModalSelectedInternIds(selectedIds);
    const selectedInterns = assignableInterns.filter(intern => selectedIds.includes(intern.id));
    const endDates = selectedInterns.map(intern => intern.assignmentEndDate?.slice(0, 10));
    let suggestedDeadline = '';
    if (endDates.length && endDates.every((date): date is string => !!date)) {
      const today = vietnamTaskMinute().slice(0, 10);
      const latestAllowed = endDates.reduce((earliest, date) => date < earliest ? date : earliest);
      const target = new Date(`${today}T00:00:00`);
      target.setDate(target.getDate() + 3);
      const suggestedDate = localDateString(target) > latestAllowed ? latestAllowed : localDateString(target);
      suggestedDeadline = `${suggestedDate}T23:59`;
    }
    setNewTask(current => ({ ...current, deadline: suggestedDeadline }));
    setTaskSubmitError(
      selectedIds.length
        ? null
        : 'Chưa có thực tập sinh có thể nhận nhiệm vụ.'
    );
    setShowAddTaskModal(true);
  };

  const selectedTaskInterns = useMemo(
    () => periodInterns.filter((intern) => modalSelectedInternIds.includes(intern.id)),
    [periodInterns, modalSelectedInternIds]
  );

  const taskDeadlineRange = useMemo(() => {
    if (!selectedTaskInterns.length) {
      return { minDate: '', maxDate: '', valid: false };
    }

    const endDates = selectedTaskInterns.map((intern) => intern.assignmentEndDate?.slice(0, 10));
    if (endDates.some((date) => !date)) {
      return { minDate: '', maxDate: '', valid: false };
    }

    const availableEndDates = endDates.filter((date): date is string => date !== undefined);
    const earliestEndDate = availableEndDates.reduce((earliest, date) => date < earliest ? date : earliest);
    const minDate = vietnamTaskMinute().slice(0,10);

    return {
      minDate,
      maxDate: earliestEndDate,
      valid: minDate <= earliestEndDate,
    };
  }, [selectedTaskInterns]);

  const taskDeadlineInvalid = modalSelectedInternIds.length > 0 && (
    !taskDeadlineRange.valid ||
    !newTask.deadline ||
    newTask.deadline <= vietnamTaskMinute() || newTask.deadline.slice(0,10) < taskDeadlineRange.minDate ||
    newTask.deadline.slice(0,10) > taskDeadlineRange.maxDate
  );

  // Quick deadline helper
  const setQuickDeadline = (daysAhead: number) => {
    if (!taskDeadlineRange.valid) return;

    const targetDate = new Date(`${taskDeadlineRange.minDate}T00:00:00`);
    targetDate.setDate(targetDate.getDate() + daysAhead);
    let deadline = localDateString(targetDate);
    if (deadline > taskDeadlineRange.maxDate) deadline = taskDeadlineRange.maxDate;
    setNewTask((prev) => ({
      ...prev,
      deadline: deadline+'T23:59',
    }));
    setTaskSubmitError(null);
  };

  // Handle task submission (bulk or single)
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      modalSelectedInternIds.length === 0 ||
      !newTask.title.trim() ||
      !newTask.deadline
    ) {
      return;
    }

    const assignedStudents = periodInterns.filter((i) => modalSelectedInternIds.includes(i.id));
    const assignmentIds = assignedStudents.map((student) => Number(student.id));
    if (assignedStudents.length !== modalSelectedInternIds.length || assignmentIds.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
      setTaskSubmitError('Danh sách thực tập sinh không hợp lệ. Vui lòng tải lại trang và thử lại.');
      return;
    }
    if (assignmentIds.length > 500) {
      setTaskSubmitError('Mỗi lần chỉ có thể giao task cho tối đa 500 sinh viên.');
      return;
    }
    if (assignedStudents.some((student) => !isTaskAssignable(student))) {
      setTaskSubmitError('Chỉ có thể giao nhiệm vụ cho thực tập sinh đang hoạt động.');
      return;
    }

    if (newTask.deadline <= vietnamTaskMinute()) {
      setTaskSubmitError('Hạn nộp phải sau thời điểm giao nhiệm vụ.');
      return;
    }
    const invalidDeadlineStudents = assignedStudents.filter((student) => {
      const endDate = student.assignmentEndDate?.slice(0, 10);
      return !endDate || newTask.deadline.slice(0,10) > endDate;
    });
    if (invalidDeadlineStudents.length) {
      setTaskSubmitError(
        `Hạn nộp không được vượt ngày kết thúc thực tập của sinh viên: ${invalidDeadlineStudents.map((student) => student.fullName).join(', ')}.`
      );
      return;
    }

    setTaskSubmitting(true);
    setTaskSubmitError(null);
    let createdTasks: InternTask[];
    try {
      const tasksPayload = [{
        name: newTask.title.trim(),
        description: newTask.description.trim() || undefined,
        dueDate: newTask.deadline,
        assignedByName: newTask.assignedBy.trim() || null,
      }];
      const signature = JSON.stringify({ assignmentIds, tasks: tasksPayload });
      if (taskRequestRef.current?.signature !== signature) {
        taskRequestRef.current = {
          signature,
          idempotencyKey: `enterprise-task-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
        };
      }
      const response = await enterpriseService.assignTasksBulk(
        assignmentIds,
        tasksPayload,
        taskRequestRef.current.idempotencyKey
      );
      if (!response.success || !response.data || response.data.created !== assignmentIds.length || response.data.tasks.length !== assignmentIds.length) {
        throw new Error('Chưa thể xác nhận đã giao đủ nhiệm vụ cho sinh viên được chọn. Vui lòng tải lại danh sách để kiểm tra.');
      }
      createdTasks = response.data.tasks.map((task) => {
        const student = assignedStudents.find((item) => Number(item.id) === task.assignmentId);
        if (!student) {
          throw new Error('Kết quả giao nhiệm vụ chưa khớp với danh sách đã chọn. Vui lòng tải lại danh sách để kiểm tra.');
        }
        const internship = roster.find(item => String(item.id) === student.id);
        return {
          id: String(task.id),
          internId: student.id,
          internName: student.fullName,
          internStudentCode: student.studentCode,
          positionTitle: student.position,
          ojtSemesterId: internship?.ojtSemesterId,
          ojtSemesterName: internship?.semester?.name || internship?.semester?.code,
          ojtPeriodStatus: internship?.periodStatus,
          title: newTask.title.trim(),
          description: newTask.description.trim(),
          deadline: newTask.deadline,
          status: 'TODO',
          canDelete: true,
          assignedBy: task.assignedByName?.trim() || 'Chưa cập nhật người giao nhiệm vụ',
          createdAt: task.assignedAt ?? vietnamTaskMinute(),
        };
      });
      taskRequestRef.current = null;
    } catch (err: unknown) {
      const message = getApiErrorMessage(err) ||
        (err instanceof Error ? err.message : 'Không thể giao task. Vui lòng thử lại.');
      setTaskSubmitError(message);
      return;
    } finally {
      setTaskSubmitting(false);
    }

    // Update tasks state
    setTasks((prev) => [...createdTasks, ...prev]);

    const recipient = assignedStudents.length === 1 ? assignedStudents[0].fullName : `${assignedStudents.length} sinh viên`;
    notifyEnterprise(`Đã giao nhiệm vụ “${newTask.title.trim()}” cho ${recipient}.`);

    // Close and reset
    setShowAddTaskModal(false);
    setNewTask({
      title: 'Báo cáo tiến độ thực tập tuần 1 (mẫu)',
      description: 'Mẫu yêu cầu: tổng hợp công việc được giao, kết quả thực hiện, khó khăn và kế hoạch tuần tiếp theo. Đính kèm tài liệu hoặc đường dẫn sản phẩm để người hướng dẫn rà soát. Điều chỉnh nội dung theo nhiệm vụ thực tế trước khi giao.',
      deadline: '',
      assignedBy: DEFAULT_TASK_MENTOR,
    });
  };

  const handleDeleteTask = async (task: InternTask) => {
    if (!task.canDelete || !await taskDeleteFeedback.confirm({
      title: 'Xóa nhiệm vụ?',
      message: `Nhiệm vụ “${task.title}” sẽ bị xóa.`,
      confirmLabel: 'Xóa nhiệm vụ',
      tone: 'danger',
    })) return;
    try {
      await enterpriseService.deleteUnusedTask(task.id);
    } catch (error) {
      notifyEnterprise(getApiErrorMessage(error) || 'Không thể xóa nhiệm vụ.', 'error');
      return;
    }
    notifyEnterprise(`Đã xóa nhiệm vụ “${task.title}”.`);
    await fetchInternships();
  };

  // Tasks of viewed intern
  const viewedInternTasks = useMemo(() => {
    if (!viewingIntern) return [];
    return tasks
      .filter((t) => t.internId === viewingIntern.id)
      .filter((t) => taskStatusFilter === 'ALL' || t.status === taskStatusFilter);
  }, [tasks, viewingIntern, taskStatusFilter]);

  return (
    <div className="enterprise-screen space-y-5 pb-16">
      <EnterpriseScreenHeader title="Quản lý nhiệm vụ thực tập"
        description="Giao nhiệm vụ và theo dõi tiến độ của sinh viên đã tiếp nhận." />

      <TaskSummary groups={taskView.groups} ready={!apiLoading && !apiError} />

      <section className="enterprise-screen-panel overflow-clip" aria-label="Quản lý nhiệm vụ thực tập">
      <nav aria-label="Quản lý nhiệm vụ" className="flex flex-wrap gap-1 border-b border-[var(--ojt-line)] p-2 sm:px-4">
        {(['students','assigned'] as const).map(tab => <button type="button" key={tab} aria-current={taskTab===tab?'page':undefined}
          onClick={()=>setTaskTab(tab)} className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold active:opacity-80 ${taskTab===tab?'border-[var(--enterprise-warm-line)] bg-[var(--enterprise-warm)] text-[var(--ojt-menu-accent-ink)]':'border-transparent text-[var(--ojt-muted)] hover:bg-[var(--enterprise-wash)]'}`}>
          {tab==='students'?'Thực tập sinh':'Nhiệm vụ đã giao'}
        </button>)}
      </nav>
      {/* API Loading State */}
      {apiLoading && (
        <div className="flex items-center justify-center py-16">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-orange-500 motion-safe:animate-spin" />
            <p className="text-xs text-slate-500 font-medium">Đang tải danh sách thực tập sinh…</p>
          </div>
        </div>
      )}

      {/* API Error State */}
      {apiError && !apiLoading && (
        <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-center">
          <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-2" />
          <p className="text-sm text-rose-700 font-medium">{apiError}</p>
          <button
            onClick={() => void fetchInternships()}
            className="mt-3 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl transition-colors"
          >
            Thử lại
          </button>
        </div>
      )}

      {!apiLoading && !apiError && (
      <>

      <div className="enterprise-screen-toolbar p-4 sm:p-5">
          <div role="search" aria-label="Bộ lọc thực tập sinh và nhiệm vụ" className="grid grid-cols-1 items-end gap-3 min-[380px]:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-[minmax(16rem,1fr)_repeat(3,minmax(10rem,auto))_auto]">
            <label className="min-w-0 space-y-1.5 min-[380px]:col-span-2 xl:col-span-4 2xl:col-span-1">
              <span className="block text-xs font-semibold text-slate-600">Tìm kiếm</span>
              <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                aria-label="Tìm sinh viên hoặc nhiệm vụ"
                placeholder="Tên, mã sinh viên hoặc nhiệm vụ…"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  resetTaskSelection();
                }}
                className="h-10 w-full pl-9 pr-3 bg-white border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 transition-colors font-medium"
              />
              </div>
            </label>

            <label className="min-w-0 space-y-1.5">
              <span className="block text-xs font-semibold text-slate-600">Trạng thái kỳ thực tập</span>
            <select
              aria-label="Lọc trạng thái kỳ thực tập"
              value={selectedPeriodStatus}
              onChange={e => {
                const value = e.target.value;
                setSelectedPeriodStatus(value === 'ACTIVE' || value === 'CLOSED' || value === 'PLANNED' ? value : '');
                handleOjtSemesterChange('');
              }}
              className="h-10 w-full min-w-0 px-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">{enterprisePeriodLabels.ACTIVE}</option>
              <option value="PLANNED">Dự kiến</option>
              <option value="CLOSED">{enterprisePeriodLabels.CLOSED}</option>
            </select>
            </label>
            <label className="min-w-0 space-y-1.5">
              <span className="block text-xs font-semibold text-slate-600">Kỳ thực tập</span>
            <select
              aria-label="Lọc kỳ thực tập"
              value={selectedOjtSemesterId}
              onChange={e => handleOjtSemesterChange(e.target.value)}
              className="h-10 w-full min-w-0 px-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="">Tất cả đợt OJT</option>
              {ojtSemesterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            </label>

            <label className="min-w-0 space-y-1.5">
              <span className="block text-xs font-semibold text-slate-600">Trạng thái nhiệm vụ</span>
              <select
                aria-label="Lọc trạng thái nhiệm vụ"
                value={statusFilter}
                onChange={(e) => {
                  const value = e.target.value;
                  if (isTaskStatusFilter(value)) setStatusFilter(value);
                  resetTaskSelection();
                }}
                className="h-10 w-full min-w-0 px-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="ALL">Tất cả trạng thái nhiệm vụ</option>
                {Object.entries(taskStatusLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>

            {taskTab === 'students' && (
              <button
                type="button"
                onClick={() => handleOpenAssignModal()}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg enterprise-screen-primary px-4 py-2 text-sm font-semibold active:opacity-85"
              >
                <Users className="h-4 w-4" />
                <span>
                  {tableSelectedIds.length > 0
                    ? `Giao task cho ${tableSelectedIds.length} SV đã chọn`
                    : 'Giao task hàng loạt'}
                </span>
              </button>
            )}
          </div>

      </div>

      {taskTab === 'assigned' ? <AssignedTasks view={taskView} onDelete={handleDeleteTask}/> : <>
      {/* 3. Main Student List: Clean, high-density Table View (No circular avatars, easily manages 200+ students) */}
      <div className="min-w-0 bg-white">
        <div role="region" aria-label="Danh sách thực tập sinh" tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-orange-500">
          <table role="table" className="enterprise-screen-table enterprise-list-table enterprise-intern-table w-full min-w-[860px] border-collapse text-left text-sm">
            <thead role="rowgroup">
              <tr role="row" className="text-xs font-semibold">
                <th role="columnheader" className="py-3 px-4 w-12 text-center">
                  <label className="inline-flex items-center gap-2"><input
                    type="checkbox"
                    checked={isAllCurrentPageSelected}
                    onChange={handleToggleSelectAllPage}
                    className="w-4 h-4 rounded text-orange-600 focus:ring-orange-500 border-slate-300 cursor-pointer"
                    title="Chọn tất cả sinh viên trang này"
                    aria-label="Chọn tất cả sinh viên trang này"
                  /><span className="enterprise-mobile-select">Chọn tất cả sinh viên trên trang</span></label>
                </th>
                <th role="columnheader" className="py-3 px-3 w-12 text-center">STT</th>
                <th role="columnheader" className="py-3 px-4 min-w-[150px]">Sinh viên</th>
                <th role="columnheader" className="py-3 px-4 min-w-[160px]">Vị trí OJT & Ngành</th>
                <th role="columnheader" className="py-3 px-4 w-44">Tiến độ OJT</th>
                <th role="columnheader" className="py-3 px-4 w-28 text-center">Nhiệm vụ</th>
                <th role="columnheader" className="py-3 px-4 w-32 text-center">Trạng thái</th>
                <th role="columnheader" className="py-3 px-4 whitespace-nowrap text-center">Hành động</th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="divide-y divide-slate-100">
              {paginatedInterns.length === 0 ? (
                <tr role="row">
                  <td role="cell" colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                    Không tìm thấy sinh viên nào phù hợp với điều kiện tìm kiếm.
                  </td>
                </tr>
              ) : (
                paginatedInterns.map((intern, index) => {
                  const isChecked = tableSelectedIds.includes(intern.id);
                  const canAssignTask = isTaskAssignable(intern);
                  const rowNumber = (currentPage - 1) * pageSize + index + 1;

                  return (
                    <tr role="row"
                      key={intern.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isChecked ? 'bg-orange-50/40' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td role="cell" className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          aria-label={`Chọn ${intern.fullName}`}
                          onChange={() => handleToggleSelectRow(intern.id)}
                          className="w-4 h-4 rounded text-orange-600 focus:ring-orange-500 border-slate-300 cursor-pointer"
                        />
                      </td>

                      {/* STT */}
                      <td role="cell" className="py-3 px-3 text-center text-slate-400 font-semibold">
                        {rowNumber}
                      </td>

                      {/* Student info (No circular avatar) */}
                      <td role="cell" className="py-3 px-4">
                        <div className="font-bold text-slate-900 text-xs">
                          {intern.fullName}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500">
                          MSSV: {intern.studentCode}
                        </div>
                      </td>

                      {/* Position & Major */}
                      <td role="cell" className="py-3 px-4">
                        <div className="font-semibold text-slate-800 text-xs">
                          {intern.position}
                        </div>
                        <div className="mt-1 max-w-md break-words text-xs leading-relaxed text-slate-500">{intern.major}</div>
                      </td>

                      {/* Progress */}
                      <td role="cell" className="py-3 px-4">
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
                            className={`h-1.5 rounded-full ${
                              intern.taskStatus === 'OVERDUE' ? 'bg-rose-500' : 'bg-orange-500'
                            }`}
                            style={{ width: `${intern.progressPercent}%` }}
                          />
                        </div>
                      </td>

                      {/* Tasks count */}
                      <td role="cell" className="py-3 px-4 text-center">
                        <span className="font-bold text-slate-800 text-xs">
                          {intern.completedTasks} / {intern.totalTasks}
                        </span>
                        <div className="text-xs text-slate-600">nhiệm vụ</div>
                      </td>

                      {/* Status */}
                      <td role="cell" className="py-3 px-4 text-center">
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

                      {/* Actions */}
                      <td role="cell" className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingId(intern.id)}
                            className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 bg-white transition-colors hover:bg-slate-50"
                            aria-label={`Xem nhiệm vụ của ${intern.fullName}`}
                            title="Xem chi tiết & quản lý nhiệm vụ"
                          >
                            <Eye aria-hidden="true" className="h-4 w-4 text-slate-500" />
                          </button>
                          <span className="inline-flex" title={canAssignTask ? 'Giao nhiệm vụ' : 'Sinh viên chưa đủ điều kiện nhận nhiệm vụ'}>
                            <button
                              type="button"
                              onClick={() => handleOpenAssignModal([intern.id])}
                              disabled={!canAssignTask}
                              className="inline-flex size-9 items-center justify-center rounded-lg border border-orange-200 bg-orange-50 text-orange-800 transition-colors enabled:hover:bg-orange-100 disabled:pointer-events-none disabled:opacity-50"
                              aria-label={`Giao nhiệm vụ cho ${intern.fullName}`}
                            >
                              <ClipboardPlus aria-hidden="true" className="h-4 w-4" />
                            </button>
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination & Total Count Footer */}
        <div className="px-4 py-3 bg-slate-50/60 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2">
            <span>
              Hiển thị <strong>{filteredInterns.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}</strong> -{' '}
              <strong>{Math.min(currentPage * pageSize, filteredInterns.length)}</strong> trên tổng số{' '}
              <strong>{filteredInterns.length}</strong> sinh viên
            </span>
            <span aria-hidden="true" className="hidden text-slate-300 sm:inline">|</span>
            <div className="flex items-center gap-1">
              <span>Hiển thị mỗi trang:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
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
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-semibold">
              Trang {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 4. MODAL: GIAO NHIỆM VỤ HÀNG LOẠT (BULK TASK MODAL) */}
      {/* (No priority, No circular avatars, Clean List format) */}
      </>}
      {showAddTaskModal && createPortal(
        <div className="enterprise-dialog-overlay">
          <div role="dialog" aria-modal="true" aria-labelledby="bulk-task-modal-title" className="enterprise-dialog enterprise-dialog__frame max-w-5xl">
            {/* Modal Header */}
            <div className="enterprise-dialog__header">
              <div className="min-w-0">
                <div>
                  <h3 id="bulk-task-modal-title" className="font-extrabold text-slate-900 text-base">
                    Giao nhiệm vụ thực tập
                  </h3>
                  <p className="text-xs text-slate-500">
                    Nhập nội dung và hạn nộp cho sinh viên đã chọn.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng biểu mẫu giao nhiệm vụ"
                onClick={() => setShowAddTaskModal(false)}
                className="enterprise-dialog__button enterprise-dialog__close"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleCreateTask} className="flex min-h-0 flex-1 flex-col">
             <div className="enterprise-dialog__body flex-1 space-y-6">
              {taskSubmitError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                  {taskSubmitError}
                </div>
              )}
              {/* PHẦN 1: THÔNG TIN NHIỆM VỤ & HẠN GIAO (BỎ MỨC ĐỘ ƯU TIÊN THEO YÊU CẦU) */}
              <div className="space-y-4">
                <div className="flex items-center space-x-2 pb-1 border-b border-slate-100">
                  <Briefcase className="w-4 h-4 text-orange-600" />
                  <h4 className="font-bold text-slate-900 text-xs">
                    Thông tin nhiệm vụ và hạn nộp
                  </h4>
                </div>

                {/* Tiêu đề */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tiêu đề nhiệm vụ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Tên nhiệm vụ cần hoàn thành"
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none transition-colors placeholder:text-slate-400"
                    value={newTask.title}
                    onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  />
                </div>

                {/* Mô tả */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mô tả chi tiết
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Mô tả yêu cầu và kết quả cần bàn giao"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-orange-500 focus:outline-none transition-colors placeholder:text-slate-400"
                    value={newTask.description}
                    onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                  />
                </div>

                {/* Hạn hoàn thành & Người giao */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Hạn hoàn thành */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Hạn nộp<span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      required
                      min={vietnamTaskMinute(new Date(Date.now()+60000))}
                      max={taskDeadlineRange.valid ? taskDeadlineRange.maxDate+'T23:59' : undefined}
                      className="w-full px-3.5 py-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none transition-colors"
                      value={newTask.deadline}
                      onChange={(e) => {
                        setNewTask({ ...newTask, deadline: e.target.value });
                        setTaskSubmitError(null);
                      }}
                    />
                    {/* Quick shortcuts */}
                    <div className="flex items-center space-x-1.5 mt-2">
                      <span className="text-[10px] text-slate-400">Chọn nhanh:</span>
                      <button
                        type="button"
                        disabled={!taskDeadlineRange.valid}
                        onClick={() => setQuickDeadline(3)}
                        className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-orange-100 hover:text-orange-700 disabled:opacity-40 disabled:cursor-not-allowed text-[10px] font-medium text-slate-600 transition-colors"
                      >
                        +3 ngày
                      </button>
                      <button
                        type="button"
                        disabled={!taskDeadlineRange.valid}
                        onClick={() => setQuickDeadline(7)}
                        className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-orange-100 hover:text-orange-700 disabled:opacity-40 disabled:cursor-not-allowed text-[10px] font-medium text-slate-600 transition-colors"
                      >
                        +1 tuần
                      </button>
                      <button
                        type="button"
                        disabled={!taskDeadlineRange.valid}
                        onClick={() => setQuickDeadline(14)}
                        className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-orange-100 hover:text-orange-700 disabled:opacity-40 disabled:cursor-not-allowed text-[10px] font-medium text-slate-600 transition-colors"
                      >
                        +2 tuần
                      </button>
                    </div>
                    {modalSelectedInternIds.length > 0 && (
                      <p className={`mt-1 text-[10px] ${taskDeadlineRange.valid ? 'text-slate-500' : 'text-rose-600'}`}>
                        {taskDeadlineRange.valid
                          ? `Hạn task hợp lệ cho tất cả sinh viên: ${taskDeadlineRange.minDate} đến ${taskDeadlineRange.maxDate}.`
                          : 'Các sinh viên đã chọn không có khoảng thời gian thực tập hợp lệ chung để giao task.'}
                      </p>
                    )}
                    {taskDeadlineRange.valid && newTask.deadline && taskDeadlineInvalid && (
                      <p className="mt-1 text-[10px] text-rose-600">
                        Chọn giờ nộp sau thời điểm hiện tại và không vượt ngày kết thúc thực tập.
                      </p>
                    )}
                  </div>

                  {/* Người giao nhiệm vụ */}
                  <div>
                    <label htmlFor="enterprise-task-mentor" className="block text-xs font-semibold text-slate-700 mb-1">
                      Mentor
                    </label>
                    <input
                      id="enterprise-task-mentor"
                      type="text"
                      maxLength={150}
                      value={newTask.assignedBy}
                      onChange={(e) => setNewTask({ ...newTask, assignedBy: e.target.value })}
                      placeholder="Nhập họ tên mentor hoặc leader giao nhiệm vụ"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-orange-500 focus:outline-none transition-colors placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>

              <section className="space-y-3 border-t border-slate-100 pt-5">
                <header className="flex flex-wrap items-center justify-between gap-2"><h4 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Users className="h-4 w-4 text-orange-600"/>Sinh viên nhận nhiệm vụ</h4><span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">{modalSelectedInternIds.length} sinh viên đã chọn</span></header>
                <div className="border-y border-[var(--ojt-line)]">
                  <table role="table" aria-label="Sinh viên nhận nhiệm vụ" className="enterprise-dialog__table w-full border-collapse text-left text-sm">
                    <thead role="rowgroup" className="bg-[var(--ojt-paper)] text-[var(--ojt-muted)]">
                      <tr role="row">{['STT', 'Sinh viên', 'Mã sinh viên', 'Vị trí', 'Nhiệm vụ hoàn thành', 'Tiến độ'].map(label => <th key={label} role="columnheader" scope="col">{label}</th>)}</tr>
                    </thead>
                    <tbody role="rowgroup" className="divide-y divide-[var(--ojt-line)]">
                      {selectedTaskInterns.map((intern, index) => <tr key={intern.id} role="row">
                        <td role="cell" className="tabular-nums text-[var(--ojt-muted)]">{index + 1}</td>
                        <td role="cell" className="font-semibold">{intern.fullName}</td>
                        <td role="cell">{intern.studentCode}</td>
                        <td role="cell">{intern.position}</td>
                        <td role="cell" className="tabular-nums"><span aria-hidden="true" className="block text-xs text-[var(--ojt-muted)] md:hidden">Đã hoàn thành</span>{intern.completedTasks}/{intern.totalTasks}</td>
                        <td role="cell" className="font-semibold tabular-nums text-[var(--ojt-accent)]"><span aria-hidden="true" className="block text-xs font-normal text-[var(--ojt-muted)] md:hidden">Tiến độ</span>{intern.progressPercent}%</td>
                      </tr>)}
                      {selectedTaskInterns.length === 0 && <tr role="row"><td role="cell" colSpan={6} className="text-center text-[var(--ojt-muted)]">Chưa chọn sinh viên ở màn hình chính.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </section>

             </div>
              {/* Modal Footer */}
              <div className="enterprise-dialog__footer flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="text-xs text-slate-500 font-medium">
                  {modalSelectedInternIds.length > 0 ? (
                    <span className="text-slate-700">
                      Sẽ giao nhiệm vụ tới{' '}
                      <strong className="text-orange-600 font-bold">
                        {modalSelectedInternIds.length} sinh viên
                      </strong>{' '}
                      được chọn.
                    </span>
                  ) : (
                    <span className="text-slate-400">Chưa chọn sinh viên nào</span>
                  )}
                </div>

                <div className="enterprise-dialog__actions">
                  <button
                    type="button"
                    onClick={() => setShowAddTaskModal(false)}
                    className="enterprise-dialog__button"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={
                      taskSubmitting ||
                      modalSelectedInternIds.length === 0 ||
                      !newTask.title.trim() ||
                      !newTask.deadline ||
                      taskDeadlineInvalid
                    }
                    className="enterprise-dialog__button enterprise-dialog__button--primary"
                  >
                    {taskSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 motion-safe:animate-spin" />
                        <span>Đang giao nhiệm vụ…</span>
                      </>
                    ) : (
                      <>
                        <CheckSquare className="w-4 h-4" />
                        <span>Giao nhiệm vụ</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 5. MODAL: XEM CHI TIẾT TIẾN ĐỘ & QUẢN LÝ NHIỆM VỤ CỦA SINH VIÊN */}
      {viewingIntern && createPortal(
        <div className="enterprise-dialog-overlay">
          <div role="dialog" aria-modal="true" aria-labelledby="intern-progress-title" className="enterprise-dialog enterprise-dialog__frame max-w-3xl">
            {/* Header */}
            <div className="enterprise-dialog__header">
              <div className="min-w-0 break-words">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 id="intern-progress-title" className="font-extrabold text-slate-900 text-base">
                    {viewingIntern.fullName}
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-bold">
                    MSSV: {viewingIntern.studentCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      viewingIntern.status === 'RISK'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {viewingIntern.status === 'RISK' ? 'Chậm tiến độ' : 'Đúng tiến độ'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {viewingIntern.position} • Chuyên ngành: {viewingIntern.major} • Mentor:{' '}
                  <strong>{viewingIntern.mentorName}</strong>
                </p>
              </div>

              <button
                onClick={() => setViewingId(null)}
                aria-label="Đóng chi tiết sinh viên"
                className="enterprise-dialog__button enterprise-dialog__close"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {/* Content */}
            <div className="enterprise-dialog__body space-y-5">
              {/* Stats Bar */}
              <div className="partner-stat-grid grid-cols-1 min-[380px]:grid-cols-3">
                <div className="partner-stat-card">
                  <span className="text-[11px] text-slate-600 font-semibold block">
                    Tiến độ hoàn thành
                  </span>
                  <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-[var(--ojt-accent)] sm:text-2xl">
                    {viewingIntern.progressPercent}%
                  </span>
                </div>
                <div className="partner-stat-card">
                  <span className="text-[11px] text-slate-600 font-semibold block">
                    Nhiệm vụ xong
                  </span>
                  <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-emerald-700 sm:text-2xl">
                    {viewingIntern.completedTasks} / {viewingIntern.totalTasks}
                  </span>
                </div>
                <div className="partner-stat-card">
                  <span className="text-[11px] text-slate-600 font-semibold block">
                    Điểm danh làm việc
                  </span>
                  <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-[var(--ojt-accent)] sm:text-2xl">
                    {viewingIntern.attendanceDays} <span className="text-xs font-medium text-slate-600">ngày</span>
                  </span>
                </div>
              </div>

              {/* Tasks List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center space-x-2">
                    <ListTodo className="w-4 h-4 text-orange-600" />
                    <h4 className="font-bold text-slate-900 text-xs">
                      Danh sách nhiệm vụ ({viewedInternTasks.length})
                    </h4>
                  </div>

                  {/* Dropdown filter for tasks */}
                  <select
                    value={taskStatusFilter}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (isTaskStatusFilter(value)) setTaskStatusFilter(value);
                    }}
                    className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none"
                  >
                    <option value="ALL">Tất cả nhiệm vụ</option>
                    <option value="TODO">Chưa làm</option>
                    <option value="OVERDUE">Quá hạn</option>
                    <option value="DONE">Đã xong</option>
                  </select>
                </div>

                {viewedInternTasks.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400">
                    Chưa có nhiệm vụ nào trong danh mục này.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {viewedInternTasks.map((task) => (
                      <div
                        key={task.id}
                        className="p-3.5 rounded-xl border border-[var(--enterprise-card-border)] bg-white hover:border-slate-400 transition-colors shadow-xs space-y-2 text-xs"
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

                          {/* Quick Actions */}
                          <div className="flex items-center space-x-1.5 flex-shrink-0">
                            <button disabled={!task.canDelete}
                              onClick={() => void handleDeleteTask(task)}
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

            {/* Footer */}
            <div className="enterprise-dialog__footer enterprise-dialog__actions">
              <button
                onClick={() => setViewingId(null)}
                className="enterprise-dialog__button"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      </>
      )}
      </section>
      {taskDeleteFeedback.dialog}
    </div>
  );
};

export default EnterpriseInterns;
