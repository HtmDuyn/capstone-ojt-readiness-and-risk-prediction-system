import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import AiConfigAuditLog from '@/components/admin/AiConfigAuditLog';
import AiProviderPanel from '@/components/admin/AiProviderPanel';
import { PageBanner } from '@/components/common/PageBanner';
import { getMatchingSettings, saveMatchingSettings } from '@/services/adminService';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { matchingCriteria, type MatchingWeights } from '@/utils/shared/matchingCriteria';

export default function AdminAiConfig() {
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof getMatchingSettings>>['data'] | null>(null);
  const [weights, setWeights] = useState<MatchingWeights | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [auditRefreshKey, setAuditRefreshKey] = useState(0);
  const [weightDrafts, setWeightDrafts] = useState<Partial<Record<keyof MatchingWeights, string>>>({});

  useEffect(() => {
    const controller = new AbortController();
    getMatchingSettings(controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setSettings(data);
        setWeights(data.weights);
      })
      .catch(error => {
        if (!controller.signal.aborted)
          setError(friendlyErrorMessage(error, 'Chưa tải được cấu hình AI. Vui lòng thử lại.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadAttempt]);

  const total = weights ? matchingCriteria.reduce((sum, { key }) => sum + weights[key], 0) : 0;
  const hasChanges = Boolean(settings && weights && matchingCriteria.some(({ key }) => weights[key] !== settings.weights[key]));
  const matchesDefaults = Boolean(settings && weights && matchingCriteria.every(({ key }) => weights[key] === settings.defaults[key]));
  const hasInvalidDraft = Boolean(weights && matchingCriteria.some(({ key }) => {
    const draft = weightDrafts[key];
    return draft !== undefined && (!/^\d+$/.test(draft) || Number(draft) !== weights[key]);
  }));
  const canSave = hasChanges && total === 100 && !hasInvalidDraft && !saving;

  function edit(next: MatchingWeights) {
    setWeights(next);
    setWeightDrafts({});
    setSaved(false);
    setError('');
  }

  function updateWeight(key: keyof MatchingWeights, value: number) {
    if (!weights || !Number.isInteger(value) || value < 0 || value > 100) return;
    setWeights(current => current ? { ...current, [key]: value } : current);
    setWeightDrafts(current => ({ ...current, [key]: String(value) }));
    setSaved(false);
    setError('');
  }

  function editWeightInput(key: keyof MatchingWeights, rawValue: string) {
    const value = rawValue.replace(/^0+(?=\d)/, '');
    setWeightDrafts(current => ({ ...current, [key]: value }));
    if (!/^\d+$/.test(value) || Number(value) > 100) return;
    setWeights(current => current ? { ...current, [key]: Number(value) } : current);
    setSaved(false);
    setError('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || !weights) return;
    setSaving(true);
    setError('');
    try {
      const { data } = await saveMatchingSettings(weights);
      setSettings(data);
      setWeights(data.weights);
      setWeightDrafts({});
      setSaved(true);
      setAuditRefreshKey(key => key + 1);
    } catch (error) {
      setError(friendlyErrorMessage(error, 'Chưa lưu được cấu hình AI. Vui lòng thử lại.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageBanner
        variant="admin"
        title="Cấu hình AI"
        description="Theo dõi model AI đang hoạt động và tinh chỉnh cách hệ thống xếp hạng vị trí thực tập."
        breadcrumb="TRUNG TÂM CẤU HÌNH AI"
      />
      <AiProviderPanel />
      <section aria-labelledby="matching-settings-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-orange-50 p-2.5 text-orange-700">
              <SlidersHorizontal size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id="matching-settings-title" className="text-base font-bold text-slate-900">Trọng số tiêu chí gợi ý</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
                Điều chỉnh mức độ ưu tiên của từng tiêu chí khi xếp hạng vị trí thực tập phù hợp.
              </p>
            </div>
          </div>
          {settings && weights && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
              hasChanges ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'
            }`}>
              {hasChanges ? <AlertCircle size={14} /> : <Check size={14} />}
              {hasChanges ? 'Có thay đổi chưa lưu' : 'Đang áp dụng'}
            </span>
          )}
        </header>

        <div className="p-5 sm:p-6">
          {loading && <div role="status" className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Đang tải cấu hình trọng số…</div>}
          {settings && weights && (
            <form onSubmit={save} className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
                <fieldset disabled={saving} className="space-y-4">
                  <legend className="sr-only">Điều chỉnh trọng số tiêu chí</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {matchingCriteria.map(({ key, label }) => {
                      const draft = weightDrafts[key] ?? String(weights[key]);
                      const invalidDraft = !/^\d+$/.test(draft) || Number(draft) !== weights[key];
                      return (
                        <div key={key} className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-orange-200">
                          <div className="flex items-center justify-between gap-3">
                            <label htmlFor={`weight-${key}`} className="text-sm font-semibold text-slate-800">{label}</label>
                            <div className="relative w-[88px] shrink-0">
                              <input
                                id={`weight-${key}`}
                                type="text"
                                inputMode="numeric"
                                maxLength={3}
                                value={draft}
                                onFocus={event => event.currentTarget.select()}
                                onChange={event => editWeightInput(key, event.target.value)}
                                onBlur={() => setWeightDrafts(current => ({ ...current, [key]: String(weights[key]) }))}
                                aria-invalid={invalidDraft}
                                aria-label={`${label}, phần trăm`}
                                className="w-full rounded-lg border border-slate-200 py-2 pl-3 pr-8 text-right text-sm font-bold tabular-nums text-slate-900 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50"
                              />
                              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">%</span>
                            </div>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={weights[key]}
                            onChange={event => updateWeight(key, Number(event.target.value))}
                            aria-label={`${label}, điều chỉnh thanh trượt`}
                            className="mt-4 h-2 w-full cursor-pointer accent-orange-600 disabled:cursor-not-allowed"
                          />
                          <div className="mt-1 flex justify-between text-[11px] text-slate-400"><span>0%</span><span>100%</span></div>
                        </div>
                      );
                    })}
                  </div>
                </fieldset>

                <aside className="rounded-xl bg-slate-50 p-4 sm:p-5">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Tổng phân bổ</p>
                  <p aria-live="polite" className={`mt-2 text-3xl font-extrabold tabular-nums ${total === 100 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {total}<span className="ml-1 text-lg font-semibold">%</span>
                  </p>
                  <div
                    role="progressbar"
                    aria-label="Tổng trọng số"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(total, 100)}
                    className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200"
                  >
                    <div className={`h-full rounded-full transition-all ${total === 100 ? 'bg-emerald-500' : 'bg-orange-500'}`} style={{ width: `${Math.min(total, 100)}%` }} />
                  </div>
                  <p className={`mt-2 text-xs leading-relaxed ${total === 100 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {total === 100 ? 'Phân bổ hợp lệ, có thể lưu cấu hình.' : `Cần điều chỉnh ${Math.abs(100 - total)}% để tổng bằng 100%.`}
                  </p>
                  <div className="mt-5 space-y-3 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-600">
                    <p><strong className="text-slate-800">Phạm vi:</strong> áp dụng cho tất cả sinh viên.</p>
                    <p><strong className="text-slate-800">Thời điểm:</strong> được dùng ở lượt tạo gợi ý tiếp theo.</p>
                    <p><strong className="text-slate-800">Lưu ý:</strong> trọng số chỉ phân bổ giữa các tiêu chí áp dụng cho từng vị trí.</p>
                  </div>
                </aside>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={saving || !hasChanges}
                  onClick={() => edit(settings.weights)}
                  className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw size={16} aria-hidden="true" /> Hoàn tác thay đổi
                </button>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving || matchesDefaults}
                    onClick={() => edit(settings.defaults)}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Khôi phục mặc định
                  </button>
                  <button
                    type="submit"
                    disabled={!canSave}
                    className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Save size={16} aria-hidden="true" />
                    {saving ? 'Đang lưu…' : 'Lưu cấu hình'}
                  </button>
                </div>
              </div>
            </form>
          )}
          {error && <p role="alert" className="mt-4 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
          {saved && <p role="status" className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm font-medium text-emerald-800"><Check size={17} /> Đã lưu cấu hình mới cho tất cả sinh viên.</p>}
          {!loading && !settings && (
            <button type="button" onClick={() => {
              setLoading(true);
              setError('');
              setLoadAttempt(attempt => attempt + 1);
            }} className="mt-4 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700">
              Thử tải lại
            </button>
          )}
        </div>
      </section>
      <AiConfigAuditLog refreshKey={auditRefreshKey} />
    </div>
  );
}
