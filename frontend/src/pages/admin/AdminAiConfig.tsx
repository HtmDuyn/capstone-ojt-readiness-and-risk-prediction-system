import { useEffect, useState, type FormEvent } from 'react';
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
  const hasChanges = settings && weights && matchingCriteria.some(({ key }) => weights[key] !== settings.weights[key]);
  const canSave = hasChanges && total === 100 && !saving;

  function edit(next: MatchingWeights) {
    setWeights(next);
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
      setSaved(true);
    } catch (error) {
      setError(friendlyErrorMessage(error, 'Chưa lưu được cấu hình AI. Vui lòng thử lại.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageBanner variant="admin" title="Cấu hình AI" description="Xem model Gemini và thiết lập trọng số xếp hạng vị trí thực tập." />
      <AiProviderPanel />
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        {loading && <p role="status" className="text-sm text-slate-600">Đang tải cấu hình AI…</p>}
        {settings && weights && (
          <form onSubmit={save} className="space-y-5">
            <fieldset disabled={saving} className="space-y-4">
              <legend className="text-base font-semibold text-slate-900">Trọng số tiêu chí gợi ý</legend>
              <p className="text-sm text-slate-600">
                Cấu hình áp dụng cho tất cả sinh viên ở lượt xem gợi ý tiếp theo. Trọng số được phân bổ giữa các tiêu chí
                áp dụng cho từng vị trí. Nếu tin tuyển dụng thiếu chuyên ngành, AI đối chiếu ngành học với tên và mô tả vị trí.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {matchingCriteria.map(({ key, label }) => (
                  <label key={key} className="block space-y-2 text-sm font-medium text-slate-700">
                    <span>{label}</span>
                    <span className="relative block">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        step={1}
                        value={weights[key]}
                        onFocus={event => event.currentTarget.select()}
                        onChange={event => {
                          const value = Number(event.target.value);
                          if (Number.isInteger(value) && value >= 0 && value <= 100)
                            edit({ ...weights, [key]: value });
                        }}
                        className="block w-full rounded-xl border border-slate-200 py-2.5 pl-3 pr-10 text-base font-semibold tabular-nums text-slate-900 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50"
                      />
                      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-400">%</span>
                    </span>
                  </label>
                ))}
              </div>
              <p aria-live="polite" className={total === 100 ? 'text-sm text-emerald-700' : 'text-sm text-red-700'}>
                Tổng {total}%{total !== 100 && '. Tổng trọng số phải bằng 100%.'}
              </p>
            </fieldset>
            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
              <button type="button" disabled={saving} onClick={() => edit(settings.defaults)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                Khôi phục mặc định
              </button>
              <button type="submit" disabled={!canSave} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50">
                {saving ? 'Đang lưu…' : 'Lưu cấu hình'}
              </button>
            </div>
          </form>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
        {saved && <p role="status" className="mt-4 text-sm text-emerald-700">Đã lưu cấu hình cho tất cả sinh viên.</p>}
        {!loading && !settings && (
          <button type="button" onClick={() => {
            setLoading(true);
            setError('');
            setLoadAttempt(attempt => attempt + 1);
          }} className="mt-3 text-sm font-semibold text-orange-700">
            Thử tải lại
          </button>
        )}
      </section>
    </div>
  );
}
