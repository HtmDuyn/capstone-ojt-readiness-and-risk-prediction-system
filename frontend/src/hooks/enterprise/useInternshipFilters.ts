import { useEffect, useMemo, useRef, useState } from 'react';
import type { EnterpriseInternshipItem } from '@/services/enterpriseService';
import type { InternshipRosterRow, InternTask, InternTaskStatusFilter } from '@/types/enterprise/enterpriseTypes';

interface InternshipFilterData {
  companyId: number | null;
  roster: readonly EnterpriseInternshipItem[];
  rosterById: ReadonlyMap<string, EnterpriseInternshipItem>;
  interns: readonly InternshipRosterRow[];
  tasks: readonly InternTask[];
  tasksByIntern: ReadonlyMap<string, readonly InternTask[]>;
}

// Dùng chung bộ lọc cho hai tab và quản lý lựa chọn trong bảng thực tập sinh.
export function useInternshipFilters({
  companyId, roster, rosterById, interns, tasks, tasksByIntern,
}: InternshipFilterData) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOjtSemesterId, setSelectedOjtSemesterId] = useState('');
  const [selectedPeriodStatus, setSelectedPeriodStatus] = useState<'' | 'ACTIVE' | 'CLOSED'>('ACTIVE');
  const [statusFilter, setStatusFilter] = useState<InternTaskStatusFilter>('ALL');

  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedPageContext = useRef('');
  const [pageSize, setPageSize] = useState(10);

  const ojtSemesterOptions = useMemo(() => {
    // Lấy đợt từ cả danh sách thực tập và nhiệm vụ để vẫn lọc được nhiệm vụ của các đợt cũ.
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

  const resetSelection = () => {
    // Bộ lọc mới có thể ẩn sinh viên đã chọn, nên về trang đầu và xóa lựa chọn cũ.
    setCurrentPage(1);
    setSelectedIds([]);
  };

  const onSearchChange = (value: string) => {
    setSearchTerm(value);
    resetSelection();
  };
  const onSemesterChange = (value: string) => {
    setSelectedOjtSemesterId(value);
    resetSelection();
  };
  const onPeriodStatusChange = (value: string) => {
    setSelectedPeriodStatus(value === 'ACTIVE' || value === 'CLOSED' ? value : '');
    onSemesterChange('');
  };
  const onTaskStatusChange = (value: string) => {
    if (value === 'ALL' || value === 'TODO' || value === 'OVERDUE' || value === 'DONE') setStatusFilter(value);
    resetSelection();
  };

  const searchQuery = searchTerm.trim().toLocaleLowerCase('vi');
  const matchingInternIds = useMemo(() => {
    if (!searchQuery) return new Set<string>();
    return new Set(interns.filter(intern =>
      [intern.fullName, intern.studentCode, intern.position, intern.mentorName]
        .some(value => value.toLocaleLowerCase('vi').includes(searchQuery)),
    ).map(intern => intern.id));
  }, [interns, searchQuery]);

  const filteredInterns = useMemo(() => {
    // Ở tab Thực tập sinh, trạng thái nhiệm vụ là trạng thái tổng hợp của từng sinh viên.
    return periodInterns.filter(intern =>
      (statusFilter === 'ALL' || intern.taskStatus === statusFilter)
      && (!searchQuery || matchingInternIds.has(intern.id) || tasksByIntern.get(intern.id)
        ?.some(task => task.title.toLocaleLowerCase('vi').includes(searchQuery))),
    );
  }, [periodInterns, statusFilter, searchQuery, matchingInternIds, tasksByIntern]);

  // Ở tab Nhiệm vụ đã giao, bộ lọc trạng thái áp dụng cho từng nhiệm vụ.
  const filteredTasks = useMemo(() => tasks.filter(task =>
      (!selectedOjtSemesterId || String(task.ojtSemesterId) === selectedOjtSemesterId)
      && (!selectedPeriodStatus || task.ojtPeriodStatus === selectedPeriodStatus)
      && (statusFilter === 'ALL' || task.status === statusFilter)
      && (!searchQuery || matchingInternIds.has(task.internId)
        || [task.title, task.internName, task.internStudentCode, task.positionTitle]
          .some(value => value?.toLocaleLowerCase('vi').includes(searchQuery))),
    ), [tasks, searchQuery, matchingInternIds, selectedOjtSemesterId, selectedPeriodStatus, statusFilter]);

  // Lần tải lại có thể loại sinh viên đã chốt đánh giá khỏi danh sách giao nhiệm vụ.
  useEffect(() => {
    setSelectedIds(previous => previous.every(id => rosterById.has(id))
      ? previous : previous.filter(id => rosterById.has(id)));
  }, [rosterById]);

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
    // Chọn sẵn sinh viên khi đổi trang hoặc bộ lọc. Giữ thao tác bỏ chọn khi dữ liệu tải lại.
    const context = [companyId, currentPage, pageSize, searchTerm, selectedOjtSemesterId, selectedPeriodStatus, statusFilter].join('|');
    if (selectedPageContext.current === context) return;
    selectedPageContext.current = context;
    setSelectedIds(paginatedInterns.map(intern => intern.id));
  }, [companyId, currentPage, pageSize, searchTerm, selectedOjtSemesterId, selectedPeriodStatus, statusFilter, paginatedInterns]);

  const selection = useMemo(() => new Set(selectedIds), [selectedIds]);
  const isAllCurrentPageSelected =
    paginatedInterns.length > 0 && paginatedInterns.every(intern => selection.has(intern.id));

  const onToggleAll = () => {
    const pageIds = new Set(paginatedInterns.map(intern => intern.id));
    setSelectedIds(previous => isAllCurrentPageSelected
      ? previous.filter(id => !pageIds.has(id))
      : [...new Set([...previous, ...pageIds])]);
  };

  const onToggleIntern = (id: string) => {
    setSelectedIds(previous => previous.includes(id)
      ? previous.filter(selectedId => selectedId !== id) : [...previous, id]);
  };

  const onPageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
  };

  return {
    periodInterns, filteredInterns, filteredTasks, selectedIds,
    filters: {
      searchTerm, selectedOjtSemesterId, selectedPeriodStatus, statusFilter, ojtSemesterOptions,
      selectedCount: selectedIds.length, onSearchChange, onSemesterChange, onPeriodStatusChange, onTaskStatusChange,
    },
    table: {
      interns: paginatedInterns, selectedIds: selection, isAllCurrentPageSelected,
      totalInterns: filteredInterns.length, currentPage, totalPages, pageSize,
      onToggleAll, onToggleIntern, onPageChange: setCurrentPage, onPageSizeChange,
    },
  };
}
