import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { enterpriseService, type EnterpriseInternshipItem, type EnterpriseInternshipTask } from '@/services/enterpriseService';
import type { EnterpriseIntern, InternshipRosterRow, InternTask } from '@/types/enterprise/enterpriseTypes';
import { useEnterpriseCacheRefresh } from '@/hooks/enterprise/useEnterpriseCacheRefresh';
import { internshipCachePrefixes, loadInternshipTasks } from '@/utils/enterprise/enterpriseLists';
import { notifyEnterprise } from '@/utils/enterprise/enterpriseToast';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';

// Chuẩn hóa trạng thái và giá trị mặc định từ API trước khi đưa vào bảng.
function mapApiToIntern(item: EnterpriseInternshipItem, total: number, completed: number): EnterpriseIntern {
  const assignmentStatus = item.status?.toUpperCase();
  const atRisk = ['CANCELLED', 'CANCELED', 'FAILED'].includes(assignmentStatus ?? '');
  return {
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
    assignmentStatus,
    assignmentStartDate: item.startDate,
    assignmentEndDate: item.endDate,
    status: atRisk ? 'RISK' : assignmentStatus === 'COMPLETED' ? 'COMPLETED' : 'ONGOING',
  };
}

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

// Tải và cập nhật dữ liệu thực tập, sau đó tính tiến độ từ các nhiệm vụ đang hiển thị.
export function useEnterpriseInternshipData(companyId: number | null) {
  const [roster, setRoster] = useState<EnterpriseInternshipItem[]>([]);
  const [tasks, setTasks] = useState<InternTask[]>([]);
  const [apiLoading, setApiLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [cacheRevision, setCacheRevision] = useState(0);
  useEnterpriseCacheRefresh(internshipCachePrefixes, () => setCacheRevision(value => value + 1));

  // Lập chỉ mục một lần để bảng tiến độ và hộp chi tiết dùng chung danh sách theo sinh viên.
  const tasksByIntern = useMemo(() => {
    const groups = new Map<string, InternTask[]>();
    for (const task of tasks) {
      const group = groups.get(task.internId);
      if (group) group.push(task);
      else groups.set(task.internId, [task]);
    }
    return groups;
  }, [tasks]);
  const interns = useMemo<InternshipRosterRow[]>(() => roster.map(item => {
    const assignedTasks = tasksByIntern.get(String(item.id)) ?? [];
    let completed = 0;
    let hasOverdue = false;
    for (const task of assignedTasks) {
      if (task.status === 'DONE') completed++;
      if (task.status === 'OVERDUE') hasOverdue = true;
    }
    const total = assignedTasks.length;
    const taskStatus: InternTask['status'] = hasOverdue ? 'OVERDUE' : total > 0 && completed === total ? 'DONE' : 'TODO';
    return { ...mapApiToIntern(item, total, completed), taskStatus };
  }), [roster, tasksByIntern]);

  const activeRequest = useRef<AbortController | null>(null);
  // Tải danh sách thực tập và nhiệm vụ song song để ghép tiến độ với từng sinh viên.
  const reload = useCallback(async () => {
    activeRequest.current?.abort();
    if (!companyId) {
      setApiLoading(false);
      setApiError('Không tìm thấy doanh nghiệp để tải danh sách thực tập.');
      return;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    setApiLoading(true);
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
      // Hồ sơ đã chốt hoặc bị khóa đánh giá được loại khỏi danh sách thực tập sinh tại màn này.
      const taskRoster = internshipResponse.data.items.filter(item =>
        item.evaluation?.status !== 'SUBMITTED' && item.evaluationLocked !== true);
      setRoster(taskRoster);
      setTasks(taskItems.map(mapApiToTask));
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setApiError(friendlyErrorMessage(err, 'Không thể tải danh sách thực tập sinh. Vui lòng thử lại.'));
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setApiLoading(false);
      }
    }
  }, [companyId]);

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => { if (mounted) void reload(); });
    return () => {
      mounted = false;
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [reload, cacheRevision]);
  const rosterById = useMemo(() => new Map(roster.map(item => [String(item.id), item])), [roster]);

  const addTasks = (createdTasks: InternTask[]) => {
    const createdIds = new Set(createdTasks.map(task => task.id));
    // Danh sách có thể đã nhận nhiệm vụ mới từ một lượt tải lại đồng thời.
    setTasks(current => [...createdTasks, ...current.filter(task => !createdIds.has(task.id))]);
  };

  // Quyền xóa do API cung cấp. Tải lại sau khi xóa để cập nhật tiến độ của sinh viên.
  const deleteTask = async (task: InternTask) => {
    if (!task.canDelete || !window.confirm(`Xóa nhiệm vụ “${task.title}”?`)) return;
    try {
      await enterpriseService.deleteUnusedTask(task.id);
    } catch (error) {
      notifyEnterprise(friendlyErrorMessage(error, 'Không thể xóa nhiệm vụ. Vui lòng thử lại.'), 'error');
      return;
    }
    notifyEnterprise(`Đã xóa nhiệm vụ “${task.title}”.`);
    await reload();
  };

  return { roster, rosterById, interns, tasks, tasksByIntern, apiLoading, apiError, reload, addTasks, deleteTask };
}
