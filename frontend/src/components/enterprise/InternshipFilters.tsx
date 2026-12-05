import { Search, Users } from 'lucide-react';
import { taskStatusLabels } from '@/components/enterprise/AssignedTasks';
import { enterprisePeriodLabels } from '@/utils/enterprise/recruitment';

const toolbarFieldClass = 'h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100';
const toolbarLabelClass = 'grid min-w-0 gap-1.5 text-xs font-semibold text-slate-600';

interface InternshipFiltersProps {
  searchTerm: string;
  selectedPeriodStatus: string;
  selectedOjtSemesterId: string;
  statusFilter: string;
  ojtSemesterOptions: ReadonlyArray<readonly [number, string]>;
  showAssignment: boolean;
  selectedCount: number;
  onSearchChange: (value: string) => void;
  onPeriodStatusChange: (value: string) => void;
  onSemesterChange: (value: string) => void;
  onTaskStatusChange: (value: string) => void;
  onAssign: () => void;
}

// Thanh tìm kiếm và bộ lọc dùng chung cho danh sách thực tập sinh và nhiệm vụ.
export function InternshipFilters({
  searchTerm, selectedPeriodStatus, selectedOjtSemesterId, statusFilter, ojtSemesterOptions,
  showAssignment, selectedCount, onSearchChange, onPeriodStatusChange, onSemesterChange,
  onTaskStatusChange, onAssign,
}: InternshipFiltersProps) {
  return (
    <div className="border-b border-slate-100 p-4 [container-type:inline-size] sm:p-5">
      {/* Xếp theo chiều rộng vùng nội dung thực tế vì thanh bên có thể mở rộng. */}
      <div
        role="search"
        aria-label="Bộ lọc thực tập sinh và nhiệm vụ"
        className={`grid grid-cols-1 items-end gap-2.5 [@container_(min-width:32rem)]:grid-cols-2 ${showAssignment
          ? '[@container_(min-width:46rem)]:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_auto]'
          : '[@container_(min-width:46rem)]:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]'}`}
      >
        <label className={`${toolbarLabelClass} [@container_(min-width:32rem)]:col-span-2 [@container_(min-width:46rem)]:col-span-1`}>
          <span>Tìm kiếm</span>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Tìm sinh viên hoặc nhiệm vụ"
              placeholder="Tên, MSSV, vị trí, nhiệm vụ"
              value={searchTerm}
              onChange={event => onSearchChange(event.target.value)}
              className={`${toolbarFieldClass} pl-9 placeholder:font-normal placeholder:text-slate-400`}
            />
          </div>
        </label>

        <label className={toolbarLabelClass}>
          <span>Trạng thái đợt</span>
          <select
            aria-label="Lọc trạng thái đợt OJT"
            value={selectedPeriodStatus}
            onChange={event => onPeriodStatusChange(event.target.value)}
            className={toolbarFieldClass}
          >
            <option value="">Tất cả</option>
            <option value="ACTIVE">{enterprisePeriodLabels.ACTIVE}</option>
            <option value="CLOSED">{enterprisePeriodLabels.CLOSED}</option>
          </select>
        </label>

        <label className={toolbarLabelClass}>
          <span>Đợt OJT</span>
          <select
            aria-label="Lọc đợt OJT"
            value={selectedOjtSemesterId}
            onChange={event => onSemesterChange(event.target.value)}
            className={toolbarFieldClass}
          >
            <option value="">Tất cả</option>
            {ojtSemesterOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>

        <label className={toolbarLabelClass}>
          <span>Trạng thái nhiệm vụ</span>
          <select
            aria-label="Lọc trạng thái nhiệm vụ"
            value={statusFilter}
            onChange={event => onTaskStatusChange(event.target.value)}
            className={toolbarFieldClass}
          >
            <option value="ALL">Tất cả</option>
            {Object.entries(taskStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>

        {showAssignment && (
          <button
            type="button"
            onClick={onAssign}
            className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-orange-600 px-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            <Users aria-hidden="true" className="h-4 w-4 shrink-0" />
            Giao nhiệm vụ
            {selectedCount > 0 && (
              <span className="rounded-md bg-white/20 px-1.5 text-xs tabular-nums">
                {selectedCount}<span className="sr-only"> sinh viên đã chọn</span>
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
