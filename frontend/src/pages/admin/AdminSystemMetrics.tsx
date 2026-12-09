import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Activity, FileText, RefreshCw } from 'lucide-react';
import AuditLogDetails from '@/components/admin/AuditLogDetails';
import { actionLabel, auditActionLabel, entityLabel } from '@/utils/admin/auditDisplay';
import { PageBanner } from '@/components/common/PageBanner';
import { formatDate, getAuditLogs, ROLE_NAMES, type AuditFilters, type AuditLog } from '@/services/adminService';

const PAGE_SIZE = 20;
const initialQuery = { page: 1, limit: PAGE_SIZE };
const emptyFilters = { userId: '', roleCode: '', action: '', entityType: '', fromDate: '', toDate: '' };
const filterInput = 'mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 font-normal outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100';

export default function AdminSystemMetrics() {
  const [filters, setFilters] = useState(emptyFilters);
  const [query, setQuery] = useState<AuditFilters>(initialQuery);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const generation = useRef(0);
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [availableEntities, setAvailableEntities] = useState<string[]>([]);
  const closeDetails = useCallback(() => setSelected(null), []);
  const actionOptions = [...availableActions]
    .sort((left, right) => actionLabel(left).localeCompare(actionLabel(right), 'vi'));
  const entityOptions = [...availableEntities]
    .sort((left, right) => entityLabel(left).localeCompare(entityLabel(right), 'vi'));
  useEffect(() => {
    const current = ++generation.current;
    setLoading(true); setError('');
    const started = performance.now();
    getAuditLogs(query).then(result => {
      if (generation.current !== current) return;
      setLogs(result.data.items); setTotal(result.data.total);
      setAvailableActions(result.data.actions ?? []);
      setAvailableEntities(result.data.entityTypes ?? []);
      setDuration(Math.round(performance.now() - started)); setLoadedAt(new Date().toISOString());
    }).catch(e => {
      if (generation.current !== current) return;
      setError(e instanceof Error ? e.message : 'Không tải được nhật ký.'); setLogs([]); setTotal(0); setDuration(null); setLoadedAt(null);
    }).finally(() => { if (generation.current === current) setLoading(false); });
    return () => { generation.current++; };
  }, [query]);
  const apply = (event: FormEvent) => {
    event.preventDefault();
    setQuery({
      ...initialQuery,
      userId: filters.userId ? Number(filters.userId) : undefined,
      roleCode: filters.roleCode || undefined,
      action: filters.action || undefined,
      entityType: filters.entityType || undefined,
      fromDate: filters.fromDate || undefined,
      toDate: filters.toDate || undefined,
    });
  };
  const page = query.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return <div className="space-y-6">
    <PageBanner variant="admin" title="Nhật ký hoạt động" description="Tra cứu hoạt động của các vai trò trong hệ thống." />
    <section className="grid gap-4 sm:grid-cols-3">{[
      { label: 'Nhật ký khớp bộ lọc', value: error ? '—' : loading ? '…' : total, icon: FileText },
      { label: 'Thời gian tải nhật ký', value: duration === null || loading ? '—' : duration + ' ms', icon: Activity },
      { label: 'Lần tải thành công', value: loading ? '…' : formatDate(loadedAt), icon: RefreshCw },
    ].map(({label,value,icon: Icon}) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><Icon size={22} className="text-orange-500" /><p className="mt-3 text-sm text-slate-500">{label}</p><p className="mt-2 text-lg font-bold">{value}</p></div>)}</section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <form onSubmit={apply} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm font-semibold">ID người thực hiện<input type="number" min="1" max="2147483647" step="1" value={filters.userId} onChange={e => setFilters(current => ({...current,userId:e.target.value}))} className={filterInput} placeholder="Tất cả người thực hiện" /></label>
        <label className="text-sm font-semibold">Vai trò hiện tại<select value={filters.roleCode} onChange={e => setFilters(current => ({ ...current, roleCode: e.target.value }))} className={filterInput}>
          <option value="">Tất cả vai trò</option>
          {Object.entries(ROLE_NAMES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select></label>
        <label className="text-sm font-semibold">Hành động<select value={filters.action} onChange={e => setFilters(current => ({...current,action:e.target.value}))} className={filterInput}><option value="">Tất cả hành động</option>{actionOptions.map(action => <option key={action} value={action}>{actionLabel(action)}</option>)}</select></label>
        <label className="text-sm font-semibold">Đối tượng<select value={filters.entityType} onChange={e => setFilters(current => ({ ...current, entityType: e.target.value }))} className={filterInput}>
          <option value="">Tất cả đối tượng</option>
          {entityOptions.map(entity => <option key={entity} value={entity}>{entityLabel(entity)}</option>)}
        </select></label>
        <label className="text-sm font-semibold">Từ ngày
          <input type="date" lang="vi" min="1900-01-01" max={filters.toDate || '2200-12-31'} value={filters.fromDate} onInput={event => {
            const fromDate = event.currentTarget.value;
            setFilters(current => ({ ...current, fromDate }));
          }} className={filterInput} />
        </label>
        <label className="text-sm font-semibold">Đến ngày
          <input type="date" lang="vi" min={filters.fromDate || '1900-01-01'} max="2200-12-31" value={filters.toDate} onInput={event => {
            const toDate = event.currentTarget.value;
            setFilters(current => ({ ...current, toDate }));
          }} className={filterInput} />
        </label>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
          <button disabled={loading} className="rounded-xl bg-orange-500 px-4 py-3 font-semibold text-white disabled:opacity-50">Lọc</button>
          <button type="button" disabled={loading} onClick={() => { setFilters(emptyFilters); setQuery({ ...initialQuery }); }} className="rounded-xl border px-4 py-3">Xóa lọc</button>
          <button type="button" disabled={loading} onClick={() => setQuery(current => ({ ...current, page: 1 }))} aria-label="Tải lại nhật ký" title="Tải lại nhật ký" className="rounded-xl border p-3"><RefreshCw size={20} /></button>
        </div>
      </form>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
      {loading && <p role="status" className="mt-4">Đang tải nhật ký...</p>}
      {!loading && !error && <>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead><tr className="border-b text-slate-500">
              {['ID', 'Thời gian', 'Người thực hiện', 'Vai trò hiện tại', 'Hành động', 'Đối tượng', 'Địa chỉ IP', 'Chi tiết']
                .map(name => <th key={name} scope="col" className="px-3 py-3">{name}</th>)}
            </tr></thead>
            <tbody>
              {logs.map(log => <tr key={log.id} className="border-b border-slate-100">
                <td className="p-3">{log.id}</td>
                <td className="p-3">{formatDate(log.createdAt)}</td>
                <td className="p-3">{log.user?.fullName || log.user?.username || (log.userId ? '#' + log.userId : 'Hệ thống')}</td>
                <td className="p-3">{log.user?.roleCode ? ROLE_NAMES[log.user.roleCode] || log.user.roleCode : '—'}</td>
                <td className="p-3"><span className="inline-flex rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">{auditActionLabel(log.action, log.entityType)}</span></td>
                <td className="p-3 font-medium text-slate-700">{entityLabel(log.entityType)}{log.entityId !== null && <> #{log.entityId}</>}</td>
                <td className="p-3">{log.ipAddress || '—'}</td>
                <td className="p-3"><button className="font-semibold text-orange-600" onClick={() => setSelected(log)}>Xem chi tiết</button></td>
              </tr>)}
              {!logs.length && <tr><td colSpan={8} className="p-8 text-center text-slate-500">Không có nhật ký phù hợp.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-sm text-slate-500">Trang {page}/{pages} · {total} nhật ký</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setQuery(current => ({ ...current, page: page - 1 }))} className="rounded-lg border px-3 py-2 disabled:opacity-40">Trước</button>
            <button disabled={page >= pages} onClick={() => setQuery(current => ({ ...current, page: page + 1 }))} className="rounded-lg border px-3 py-2 disabled:opacity-40">Sau</button>
          </div>
        </div>
      </>}
    </section>
    {selected && <AuditLogDetails log={selected} onClose={closeDetails} />}
  </div>;
}
