import { useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { PageBanner } from '@/components/common/PageBanner';
import { AssignedTasks, TaskSummary, useAssignedTasks } from '@/components/enterprise/AssignedTasks';
import { InternProgressDialog } from '@/components/enterprise/InternProgressDialog';
import { InternTaskAssignmentDialog } from '@/components/enterprise/InternTaskAssignmentDialog';
import { InternshipFilters } from '@/components/enterprise/InternshipFilters';
import { InternshipRosterTable } from '@/components/enterprise/InternshipRosterTable';
import { useEnterprise } from '@/contexts/EnterpriseContext';
import { useEnterpriseInternshipData } from '@/hooks/enterprise/useEnterpriseInternshipData';
import { useInternshipFilters } from '@/hooks/enterprise/useInternshipFilters';
import { useInternTaskAssignment } from '@/hooks/enterprise/useInternTaskAssignment';
import type { InternTaskStatusFilter } from '@/types/enterprise/enterpriseTypes';

const tabs = [
  { id: 'students', label: 'Thực tập sinh' },
  { id: 'assigned', label: 'Nhiệm vụ đã giao' },
] as const;
type InternshipTab = typeof tabs[number]['id'];

// Trang kết nối dữ liệu, bộ lọc, bảng thực tập sinh và hộp giao nhiệm vụ.
export function EnterpriseInterns() {
  const { companyId } = useEnterprise();
  const data = useEnterpriseInternshipData(companyId);
  const roster = useInternshipFilters({
    companyId,
    roster: data.roster,
    rosterById: data.rosterById,
    interns: data.interns,
    tasks: data.tasks,
    tasksByIntern: data.tasksByIntern,
  });
  const assignment = useInternTaskAssignment({
    rosterById: data.rosterById,
    periodInterns: roster.periodInterns,
    onTasksCreated: data.addTasks,
  });
  const assignedTasks = useAssignedTasks(roster.filteredTasks);
  const [tab, setTab] = useState<InternshipTab>('students');
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [detailStatus, setDetailStatus] = useState<InternTaskStatusFilter>('ALL');
  // Lấy chi tiết theo ID để luôn dùng thông tin mới nhất sau khi tải lại.
  const viewingIntern = viewingId === null ? undefined : data.interns.find(intern => intern.id === viewingId);

  return (
    <div className="min-w-0 space-y-6 pb-16">
      <PageBanner
        variant="enterprise"
        title="Quản lý & Giao Nhiệm vụ Thực tập OJT"
        description="Giao nhiệm vụ và theo dõi tiến độ của sinh viên đã được doanh nghiệp tiếp nhận."
        badge="Doanh nghiệp tiếp nhận OJT"
      />
      <TaskSummary groups={assignedTasks.groups} ready={!data.apiLoading && !data.apiError} />
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <nav aria-label="Quản lý nhiệm vụ" className="flex gap-5 border-b border-slate-200 px-4 sm:px-5">
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => setTab(id)}
              className={`whitespace-nowrap border-b-2 py-3 text-sm font-semibold ${tab === id ? 'border-orange-600 text-orange-700' : 'border-transparent text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </nav>

        {data.apiLoading ? (
          <div role="status" className="flex flex-col items-center justify-center gap-3 py-16">
            <Loader2 aria-hidden="true" className="h-8 w-8 animate-spin text-orange-500" />
            <p className="text-xs font-medium text-slate-500">Đang tải danh sách thực tập sinh...</p>
          </div>
        ) : data.apiError ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
            <AlertCircle aria-hidden="true" className="mx-auto mb-2 h-8 w-8 text-rose-400" />
            <p className="text-sm font-medium text-rose-700">{data.apiError}</p>
            <button
              type="button"
              onClick={() => void data.reload()}
              className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <>
            <InternshipFilters
              {...roster.filters}
              showAssignment={tab === 'students'}
              onAssign={() => assignment.open(roster.filteredInterns, roster.selectedIds)}
            />
            {tab === 'assigned' ? (
              <AssignedTasks view={assignedTasks} onDelete={data.deleteTask} />
            ) : (
              <InternshipRosterTable {...roster.table} onViewIntern={setViewingId} />
            )}
            {assignment.isOpen && <InternTaskAssignmentDialog {...assignment.dialog} />}
            {viewingIntern && (
              <InternProgressDialog
                intern={viewingIntern}
                tasks={data.tasksByIntern.get(viewingIntern.id) ?? []}
                statusFilter={detailStatus}
                onStatusChange={setDetailStatus}
                onClose={() => setViewingId(null)}
                onDelete={task => void data.deleteTask(task)}
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}

export default EnterpriseInterns;
