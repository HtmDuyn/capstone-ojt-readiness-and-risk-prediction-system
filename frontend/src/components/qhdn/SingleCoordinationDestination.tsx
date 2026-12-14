import { useState } from 'react';
import { Star } from 'lucide-react';
import { Field } from './QhdnUi';
import { workflowInput } from './StudentWorkflowUi';

export type CoordinationPosition = {
  id: number;
  title: string;
  companyId?: number;
  companyName: string;
  isPriorityPartner?: boolean;
  capacity: number | null;
  actualCount: number;
  canReceiveCoordination?: boolean | null;
};

type Company = { id: number; name: string; isPriorityPartner: boolean };
type CompanyOption = { key: string; name: string; isPriorityPartner: boolean; positions: CoordinationPosition[] };
type CompanyType = 'ALL' | 'PRIORITY' | 'STANDARD';

const companyTypeLabels = {
  ALL: 'Tất cả loại doanh nghiệp',
  PRIORITY: 'Đối tác ưu tiên',
  STANDARD: 'Tiêu chuẩn',
} satisfies Record<CompanyType, string>;

export function SingleCoordinationDestination({
  companies, positions, positionId, onPositionChange,
}: {
  companies: readonly Company[];
  positions: readonly CoordinationPosition[];
  positionId: string;
  onPositionChange: (id: string) => void;
}) {
  const [companyType, setCompanyType] = useState<CompanyType>('ALL');
  const [companyKey, setCompanyKey] = useState('');
  const options = new Map<string, CompanyOption>();

  for (const position of positions) {
    if (position.canReceiveCoordination === false) continue;
    const company = position.companyId === undefined
      ? companies.find(item => item.name === position.companyName)
      : companies.find(item => item.id === position.companyId);
    const companyId = company?.id ?? position.companyId;
    const key = companyId === undefined ? `name:${position.companyName}` : `id:${companyId}`;
    const isPriorityPartner = company?.isPriorityPartner ?? position.isPriorityPartner ?? false;
    const existing = options.get(key);
    if (existing) {
      existing.positions.push(position);
      existing.isPriorityPartner ||= isPriorityPartner;
    } else {
      options.set(key, { key, name: company?.name ?? position.companyName, isPriorityPartner, positions: [position] });
    }
  }

  const filteredCompanies = [...options.values()].filter(company =>
    companyType === 'ALL' || company.isPriorityPartner === (companyType === 'PRIORITY'));
  const selectedCompany = filteredCompanies.find(company => company.key === companyKey);
  const selectedPosition = selectedCompany?.positions.find(position => String(position.id) === positionId);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] [&>label]:min-w-0">
        <Field label="Loại doanh nghiệp">
          <select className={workflowInput} value={companyType} onChange={event => {
            setCompanyType(event.target.value as CompanyType);
            setCompanyKey('');
            onPositionChange('');
          }}>
            {Object.entries(companyTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label="Doanh nghiệp tiếp nhận">
          <select className={workflowInput} value={selectedCompany?.key ?? ''} required disabled={!filteredCompanies.length} onChange={event => {
            setCompanyKey(event.target.value);
            onPositionChange('');
          }}>
            <option value="" disabled>Chọn doanh nghiệp</option>
            {filteredCompanies.map(company => <option key={company.key} value={company.key}
              aria-label={company.isPriorityPartner ? `${company.name}, ${companyTypeLabels.PRIORITY}` : undefined}>
              {company.name}{company.isPriorityPartner ? ' ⭐' : ''}
            </option>)}
          </select>
        </Field>
      </div>
      {!filteredCompanies.length ? (
        <p role="status" className="text-sm text-[var(--ojt-warning)]">
          {options.size ? 'Không có doanh nghiệp phù hợp với loại đã chọn.' : 'Chưa có vị trí tiếp nhận trong kỳ OJT này.'}
        </p>
      ) : (
        <Field label="Vị trí thực tập">
          <select name="positionId" className={workflowInput} required disabled={!selectedCompany}
            value={selectedPosition ? positionId : ''} onChange={event => onPositionChange(event.target.value)}>
            <option value="" disabled>{selectedCompany ? 'Chọn vị trí thực tập' : 'Chọn doanh nghiệp trước'}</option>
            {selectedCompany?.positions.map(position => <option key={position.id} value={position.id}>{position.title}</option>)}
          </select>
        </Field>
      )}
      {selectedCompany && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-[var(--enterprise-warm)] px-3 py-2 text-sm text-[var(--ojt-muted)]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ojt-menu-accent-ink)]">
          {selectedCompany.isPriorityPartner ? <>
            <Star size={15} className="fill-yellow-400 text-yellow-600" aria-hidden="true" />
            <span className="sr-only">{companyTypeLabels.PRIORITY}</span>
          </> : companyTypeLabels.STANDARD}
        </span>
        {selectedPosition && <dl className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
          <div className="flex gap-1.5"><dt>Chỉ tiêu</dt><dd className="font-semibold text-[var(--ojt-ink)]">{selectedPosition.capacity ?? '—'}</dd></div>
          <div className="flex gap-1.5"><dt>Thực nhận</dt><dd className="font-semibold text-[var(--ojt-ink)]">{selectedPosition.actualCount}</dd></div>
        </dl>}
      </div>}
    </div>
  );
}
