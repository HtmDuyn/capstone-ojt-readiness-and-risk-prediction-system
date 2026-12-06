import { useEffect, useState } from 'react';
import { ChevronDown, History, RefreshCw } from 'lucide-react';
import { formatDate, getAuditLogs, type AuditLog } from '@/services/adminService';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { matchingCriteria } from '@/utils/shared/matchingCriteria';
import { isRecord, parseLogValue } from '@/utils/admin/auditDisplay';

const PAGE_SIZE = 5;

function WeightChanges({ log }: { log: AuditLog }) {
  const parsed = parseLogValue(log.detail);
  const detail = isRecord(parsed) ? parsed : {};
  const before = isRecord(detail.before) ? detail.before : {};
  const after = isRecord(detail.after) ? detail.after : {};

  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="grid grid-cols-[minmax(0,1fr)_64px_64px] gap-3 bg-slate-50 px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-slate-500 sm:grid-cols-[minmax(0,1fr)_84px_84px]">
        <span>Tiêu chí</span>
        <span className="text-right">Trước</span>
        <span className="text-right">Sau</span>
      </div>
      <dl className="divide-y divide-slate-100">
        {matchingCriteria.map(({ key, label }) => (
          <div key={key} className="grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-3 px-3 py-2 text-xs sm:grid-cols-[minmax(0,1fr)_84px_84px]">
            <dt className="text-slate-600">{label}</dt>
            <dd className="text-right font-medium tabular-nums text-slate-500">
              {typeof before[key] === 'number' ? `${before[key]}%` : '—'}
            </dd>
            <dd className="text-right font-bold tabular-nums text-slate-900">
              {typeof after[key] === 'number' ? `${after[key]}%` : '—'}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function AiConfigAuditLog({ refreshKey }: { refreshKey: number }) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setPage(1);
  }, [refreshKey]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getAuditLogs({
      page,
      limit: PAGE_SIZE,
      entityType: 'JobMatchingSettings',
      action: 'UPDATE_AI_MATCHING_SETTINGS',
    }, controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setLogs(data.items);
        setTotal(data.total);
      })
      .catch(cause => {
        if (!controller.signal.aborted)
          setError(friendlyErrorMessage(cause, 'Chưa tải được nhật ký cấu hình AI. Vui lòng thử lại.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, attempt, refreshKey]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section aria-labelledby="ai-config-log-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-slate-100 p-2.5 text-slate-700"><History size={19} aria-hidden="true" /></span>
          <div>
            <h2 id="ai-config-log-title" className="text-base font-bold text-slate-900">Lịch sử cấu hình AI</h2>
            <p className="mt-1 text-xs text-slate-500">Bản ghi mới nhất ở trên · {total} lần thay đổi</p>
          </div>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => setAttempt(value => value + 1)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
          Làm mới
        </button>
      </header>

      <div className="space-y-3 p-5 sm:p-6">
        {loading && <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Đang tải lịch sử cấu hình…</p>}
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 p-4">
            <p role="alert" className="text-sm text-red-700">{error}</p>
            <button type="button" onClick={() => setAttempt(value => value + 1)} className="text-sm font-semibold text-red-800 hover:underline">
              Thử lại
            </button>
          </div>
        )}
        {!loading && !error && !logs.length && (
          <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
            Chưa có thay đổi cấu hình AI nào được ghi nhận.
          </p>
        )}
        {!error && logs.map((log, index) => {
          const isLatest = page === 1 && index === 0;
          return (
            <article
              key={log.id}
              className={`rounded-xl border p-4 ${
                isLatest ? 'border-orange-200 bg-orange-50/40 shadow-sm' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                    isLatest ? 'bg-orange-100 text-orange-800' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {isLatest ? 'Mới nhất' : 'Lịch sử'}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">Cập nhật trọng số gợi ý</span>
                </div>
                <time dateTime={log.createdAt} className="text-xs font-medium tabular-nums text-slate-500">{formatDate(log.createdAt)}</time>
              </div>
              <p className="mt-2 text-xs text-slate-600">
                Người thực hiện:{' '}
                <span className="font-semibold text-slate-800">
                  {log.user?.fullName || log.user?.username || (log.userId ? `Tài khoản #${log.userId}` : 'Quản trị viên')}
                </span>
              </p>
              <details className="group mt-3 border-t border-slate-200/80 pt-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-xs font-semibold text-slate-700 marker:hidden">
                  <span>Chi tiết trọng số trước và sau chỉnh sửa</span>
                  <ChevronDown size={16} className="shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <WeightChanges log={log} />
              </details>
            </article>
          );
        })}
        {!loading && !error && total > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-500">Trang {page}/{pageCount}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(current => current - 1)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={page >= pageCount}
                onClick={() => setPage(current => current + 1)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
