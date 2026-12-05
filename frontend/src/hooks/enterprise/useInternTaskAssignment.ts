import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { enterpriseService, type EnterpriseInternshipItem } from '@/services/enterpriseService';
import type { EnterpriseIntern, InternTask, InternTaskDraft } from '@/types/enterprise/enterpriseTypes';
import { notifyEnterprise } from '@/utils/enterprise/enterpriseToast';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { vietnamTaskMinute } from '@/utils/shared/taskTime';

const defaultTask: InternTaskDraft = {
  title: 'Xây dựng API quản lý lịch thực tập',
  description: 'Thiết kế và triển khai các API tạo, cập nhật, xem lịch thực tập. Kiểm tra dữ liệu đầu vào, xử lý lỗi phù hợp và viết unit test cho các luồng chính. Hoàn tất bằng cách gửi pull request kèm hướng dẫn chạy và kết quả kiểm thử.',
  deadline: '',
  assignedBy: 'Nguyễn Anh Tuấn (Tech Lead)',
};

const isTaskAssignable = (intern: EnterpriseIntern) =>
  ['ASSIGNED', 'ACTIVE', 'IN_PROGRESS'].includes(intern.assignmentStatus ?? '');

function getDeadlineRange(interns: readonly EnterpriseIntern[]) {
  let maxDate = '';
  for (const intern of interns) {
    const endDate = intern.assignmentEndDate?.slice(0, 10);
    if (!endDate) return { minDate: '', maxDate: '', valid: false };
    if (!maxDate || endDate < maxDate) maxDate = endDate;
  }
  const minDate = maxDate ? vietnamTaskMinute().slice(0, 10) : '';
  return { minDate, maxDate, valid: !!maxDate && minDate <= maxDate };
}

function suggestDeadline(minDate: string, maxDate: string, daysAhead: number) {
  if (!minDate || !maxDate) return '';
  const date = new Date(`${minDate}T00:00:00`);
  date.setDate(date.getDate() + daysAhead);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const target = `${year}-${month}-${day}`;
  return `${target < maxDate ? target : maxDate}T23:59`;
}

interface InternTaskAssignmentData {
  rosterById: ReadonlyMap<string, EnterpriseInternshipItem>;
  periodInterns: readonly EnterpriseIntern[];
  onTasksCreated: (tasks: InternTask[]) => void;
}

// Quản lý người nhận, hạn nộp, bản nháp và yêu cầu giao nhiệm vụ.
export function useInternTaskAssignment({ rosterById, periodInterns, onTasksCreated }: InternTaskAssignmentData) {
  const [isOpen, setIsOpen] = useState(false);
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [draft, setDraft] = useState(defaultTask);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestKey = useRef<{ signature: string; idempotencyKey: string } | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    setRecipientIds(previous => previous.every(id => rosterById.has(id))
      ? previous : previous.filter(id => rosterById.has(id)));
  }, [rosterById]);

  const recipients = useMemo(() => {
    const selection = new Set(recipientIds);
    return periodInterns.filter(intern => selection.has(intern.id));
  }, [periodInterns, recipientIds]);

  // Hạn nộp dùng giờ Việt Nam và theo ngày kết thúc thực tập sớm nhất của nhóm.
  const deadlineRange = useMemo(() => getDeadlineRange(recipients), [recipients]);
  const deadlineDay = draft.deadline.slice(0, 10);
  const deadlineInvalid = recipientIds.length > 0 && (
    !deadlineRange.valid || !draft.deadline || draft.deadline <= vietnamTaskMinute()
      || deadlineDay < deadlineRange.minDate || deadlineDay > deadlineRange.maxDate
  );

  const open = (filteredInterns: readonly EnterpriseIntern[], selectedIds: readonly string[]) => {
    // Nếu bảng chưa tích sinh viên nào, lấy tất cả kết quả lọc đủ điều kiện giao việc.
    const selected = new Set(selectedIds);
    const eligible = filteredInterns.filter(intern =>
      isTaskAssignable(intern) && (!selected.size || selected.has(intern.id)),
    );
    const { minDate, maxDate } = getDeadlineRange(eligible);
    setRecipientIds(eligible.map(intern => intern.id));
    setDraft(current => ({ ...current, deadline: suggestDeadline(minDate, maxDate, 3) }));
    setError(eligible.length ? null : 'Chưa có thực tập sinh có thể nhận nhiệm vụ.');
    setIsOpen(true);
  };

  const close = () => setIsOpen(false);

  const updateField = (field: keyof InternTaskDraft, value: string) => {
    setDraft(current => ({ ...current, [field]: value }));
    if (field === 'deadline') setError(null);
  };

  const setQuickDeadline = (daysAhead: number) => {
    if (deadlineRange.valid) {
      updateField('deadline', suggestDeadline(deadlineRange.minDate, deadlineRange.maxDate, daysAhead));
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || !recipientIds.length || !draft.title.trim() || !draft.deadline) return;

    const assignmentIds = recipients.map(intern => Number(intern.id));
    if (recipients.length !== recipientIds.length || assignmentIds.some(id => !Number.isSafeInteger(id) || id <= 0)) {
      setError('Danh sách thực tập sinh không hợp lệ. Vui lòng tải lại trang và thử lại.');
      return;
    }
    if (assignmentIds.length > 500) {
      setError('Mỗi lần chỉ có thể giao nhiệm vụ cho tối đa 500 sinh viên.');
      return;
    }
    if (recipients.some(intern => !isTaskAssignable(intern))) {
      setError('Chỉ có thể giao nhiệm vụ cho thực tập sinh đang hoạt động.');
      return;
    }
    if (draft.deadline <= vietnamTaskMinute()) {
      setError('Hạn nộp phải sau thời điểm giao nhiệm vụ.');
      return;
    }
    const invalidDeadlineStudents = recipients.filter(intern => {
      const endDate = intern.assignmentEndDate?.slice(0, 10);
      return !endDate || deadlineDay > endDate;
    });
    if (invalidDeadlineStudents.length) {
      const names = invalidDeadlineStudents.map(intern => intern.fullName).join(', ');
      setError(`Hạn nộp không được vượt ngày kết thúc thực tập của sinh viên: ${names}.`);
      return;
    }

    const taskInput = {
      name: draft.title.trim(),
      description: draft.description.trim() || undefined,
      dueDate: draft.deadline,
      assignedByName: draft.assignedBy.trim() || null,
    };
    const tasks = [taskInput];
    const signature = JSON.stringify({ assignmentIds, tasks });
    // Giữ khóa khi gửi lại cùng nội dung để một lần thử lại không tạo nhiệm vụ trùng.
    if (requestKey.current?.signature !== signature) {
      requestKey.current = {
        signature,
        idempotencyKey: `enterprise-task-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
      };
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    try {
      const response = await enterpriseService.assignTasksBulk(assignmentIds, tasks, requestKey.current.idempotencyKey);
      if (!response.success || !response.data || response.data.created !== assignmentIds.length || response.data.tasks.length !== assignmentIds.length) {
        throw new Error('Chưa thể xác nhận đã giao đủ nhiệm vụ cho sinh viên được chọn. Vui lòng tải lại danh sách để kiểm tra.');
      }

      const studentsByAssignment = new Map(recipients.map(intern => [Number(intern.id), intern]));
      const createdTasks = response.data.tasks.map((task): InternTask => {
        const intern = studentsByAssignment.get(task.assignmentId);
        if (!intern) {
          throw new Error('Kết quả giao nhiệm vụ chưa khớp với danh sách đã chọn. Vui lòng tải lại danh sách để kiểm tra.');
        }

        const internship = rosterById.get(intern.id);
        return {
          id: String(task.id),
          internId: intern.id,
          internName: intern.fullName,
          internStudentCode: intern.studentCode,
          positionTitle: intern.position,
          ojtSemesterId: internship?.ojtSemesterId,
          ojtSemesterName: internship?.semester?.name || internship?.semester?.code,
          ojtPeriodStatus: internship?.periodStatus,
          title: taskInput.name,
          description: taskInput.description ?? '',
          deadline: taskInput.dueDate,
          status: 'TODO',
          canDelete: true,
          assignedBy: task.assignedByName?.trim() || 'Chưa cập nhật người giao nhiệm vụ',
          createdAt: task.assignedAt ?? vietnamTaskMinute(),
        };
      });
      requestKey.current = null;
      onTasksCreated(createdTasks);
      const recipientLabel = recipients.length === 1 ? recipients[0].fullName : `${recipients.length} sinh viên`;
      notifyEnterprise(`Đã giao nhiệm vụ “${taskInput.name}” cho ${recipientLabel}.`);
      close();
      setDraft(defaultTask);
    } catch (error) {
      setError(friendlyErrorMessage(error, 'Không thể giao nhiệm vụ. Vui lòng thử lại.'));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return {
    isOpen, open,
    dialog: {
      draft, recipients, recipientCount: recipientIds.length, deadlineRange, deadlineInvalid,
      isSubmitting, error, onClose: close, onFieldChange: updateField, onQuickDeadline: setQuickDeadline, onSubmit: submit,
    },
  };
}
