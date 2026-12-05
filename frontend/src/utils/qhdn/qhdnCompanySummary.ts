interface PlacementCompany {
  id: number;
  name: string;
  capacity: number;
  actualCount: number;
  isPriorityPartner?: boolean;
}

interface PlacementPosition {
  id: number;
  companyId?: number;
  companyName: string;
  capacity: number | null;
  isPriorityPartner?: boolean;
}

interface PlacementStudent {
  id: number;
  companyId?: number;
  companyName?: string;
  positionId?: number;
  decision?: string;
  receivedAt?: string;
  hasAssignment?: boolean;
}

export interface CompanySummary {
  key: string;
  id: number | null;
  name: string;
  capacity: number;
  actualCount: number;
  availableSlots: number;
  isPriorityPartner: boolean;
}

interface CompanyGroup extends Omit<CompanySummary, 'availableSlots'> {
  positionIds: Set<number>;
  studentIds: Set<number>;
  positionCapacity: number;
}

interface PlacementBoard {
  companies?: PlacementCompany[];
  positions?: PlacementPosition[];
  items: PlacementStudent[];
}

// Ghép doanh nghiệp với vị trí và hồ sơ thực nhận, kể cả phản hồi cũ thiếu danh sách doanh nghiệp.
export function summarizePlacementCompanies({ companies = [], positions = [], items }: PlacementBoard): CompanySummary[] {
  const groups = new Map<string, CompanyGroup>();
  const groupsByName = new Map<string, CompanyGroup[]>();
  const positionsById = new Map<number, PlacementPosition>();
  const companiesById = new Map<number, PlacementCompany>();

  const getGroup = (name: string, id?: number) => {
    const normalizedName = name.trim().toLocaleLowerCase();
    const key = id ? `id:${id}` : `name:${normalizedName}`;
    const matches = groupsByName.get(normalizedName);
    // Chỉ ghép theo tên khi tên đó xác định được duy nhất một nhóm.
    const existing = groups.get(key)
      ?? (matches?.length === 1 && (!id || matches[0].id === null) ? matches[0] : undefined);
    if (existing) {
      if (id && existing.id === null) {
        groups.delete(existing.key);
        existing.key = key;
        existing.id = id;
        groups.set(key, existing);
      }
      return existing;
    }

    const group: CompanyGroup = {
      key, id: id ?? null, name, capacity: 0, actualCount: 0, isPriorityPartner: false,
      positionIds: new Set(), studentIds: new Set(), positionCapacity: 0,
    };
    groups.set(key, group);
    if (matches) matches.push(group);
    else groupsByName.set(normalizedName, [group]);
    return group;
  };

  for (const company of companies) {
    if (!companiesById.has(company.id)) companiesById.set(company.id, company);
    const group = getGroup(company.name, company.id);
    group.capacity = Number(company.capacity) || 0;
    group.actualCount = Number(company.actualCount) || 0;
    group.isPriorityPartner ||= Boolean(company.isPriorityPartner);
  }
  for (const position of positions) {
    if (!positionsById.has(position.id)) positionsById.set(position.id, position);
    const group = getGroup(position.companyName, position.companyId);
    group.isPriorityPartner ||= Boolean(position.isPriorityPartner);
    if (!group.positionIds.has(position.id)) {
      group.positionIds.add(position.id);
      group.positionCapacity += Number(position.capacity) || 0;
    }
  }
  for (const student of items) {
    if (student.decision !== 'ACCEPTED' && !student.hasAssignment && !student.receivedAt) continue;
    const position = student.positionId === undefined ? undefined : positionsById.get(student.positionId);
    const companyId = student.companyId ?? position?.companyId;
    const company = companyId === undefined ? undefined : companiesById.get(companyId);
    const name = student.companyName ?? position?.companyName ?? company?.name ?? 'Chưa xác định doanh nghiệp';
    getGroup(name, companyId).studentIds.add(student.id);
  }

  return [...groups.values()].map(group => {
    // Một sinh viên chỉ tính một lần. Số thực nhận có thể vượt chỉ tiêu, phần còn lại tối thiểu là 0.
    const capacity = group.positionIds.size ? group.positionCapacity : group.capacity;
    const actualCount = Math.max(group.actualCount, group.studentIds.size);
    return {
      key: group.key, id: group.id, name: group.name, capacity, actualCount,
      availableSlots: Math.max(0, capacity - actualCount), isPriorityPartner: group.isPriorityPartner,
    };
  }).sort((first, second) => first.name.localeCompare(second.name));
}
