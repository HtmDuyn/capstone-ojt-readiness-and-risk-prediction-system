import { useEffect, useState, type FormEvent } from 'react';
import { Activity, BrainCircuit, Check, Copy, FlaskConical, KeyRound, ListOrdered, Loader2, RefreshCw } from 'lucide-react';
import { PageBanner } from '@/components/common/PageBanner';
import { getAiMatchingStatus, runAiMatchingTest, saveAiMatchingKey, type AiMatchingStatus, type AiMatchingTest } from '@/services/aiService';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';

const secondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50';
const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:opacity-50';
const panel = 'min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm';
const panelPadding = 'p-5 sm:p-6';
const scoreFormat = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });

export default function AdminAiConfig() {
  const [status, setStatus] = useState<AiMatchingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<{ enabled: boolean; model: string } | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState('');
  const [result, setResult] = useState<AiMatchingTest | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getAiMatchingStatus(controller.signal).then(value => {
      if (controller.signal.aborted) return;
      setStatus(value);
      setDraft(previous => previous ?? { enabled: value.enabled, model: value.model ?? '' });
    }).catch(error => {
      if (!controller.signal.aborted) {
        setLoadError(friendlyErrorMessage(error, 'Không tải được cấu hình trên máy chủ.'));
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  const model = draft?.model.trim() ?? '';
  const modelValid = !model ? !draft?.enabled : /^rerank-[a-zA-Z0-9._-]+$/.test(model);
  const env = draft && modelValid ? `COHERE_RERANK_ENABLED=${draft.enabled}\nCOHERE_RERANK_MODEL=${model}` : '';
  const readyToTest = Boolean(status?.enabled && status.hasApiKey && status.model);
  const dirty = Boolean(draft && status && (draft.enabled !== status.enabled || model !== (status.model ?? '')));

  function changeDraft(next: NonNullable<typeof draft>) {
    setDraft(next);
    setCopyFeedback(null);
  }

  async function copyConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!env) return;
    try {
      await navigator.clipboard.writeText(env);
      setCopyFeedback({ text: 'Đã sao chép cấu hình.' });
    } catch {
      setCopyFeedback({ text: 'Hãy chọn và sao chép nội dung trong ô cấu hình.', error: true });
    }
  }

  async function testConnection() {
    if (!readyToTest || testing || savingKey || loading || loadError) return;
    setTesting(true);
    setTestError('');
    setResult(null);
    try {
      setResult(await runAiMatchingTest());
    } catch (error) {
      setTestError(error instanceof Error ? error.message : 'Không nhận được kết quả xếp hạng từ Cohere.');
    } finally {
      setTesting(false);
    }
  }

  async function saveKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = apiKey.trim();
    if (!key || !status?.canSaveKey || savingKey || testing || loading || loadError) return;
    setSavingKey(true);
    setKeyFeedback(null);
    try {
      setStatus(await saveAiMatchingKey(key));
      setApiKey('');
      setTestError('');
      setResult(null);
      setKeyFeedback({ text: 'Đã lưu API key cho Cohere Rerank.' });
    } catch (error) {
      setKeyFeedback({ text: error instanceof Error ? error.message : 'Không lưu được Cohere API key.', error: true });
    } finally {
      setSavingKey(false);
    }
  }

  const summary = [
    { label: 'Trạng thái gợi ý', value: !status ? (loading ? 'Đang tải…' : 'Chưa xác định') : !status.enabled ? 'Đã tắt' : readyToTest ? 'Đã bật' : 'Thiếu cấu hình', icon: Activity },
    { label: 'Model đang áp dụng', value: status?.model ?? '—', icon: BrainCircuit },
    { label: 'Giới hạn kết quả', value: `Top ${status?.topLimit ?? 5} vị trí`, icon: ListOrdered },
  ];

  return <div className="mx-auto w-full max-w-[1440px] space-y-6">
    <PageBanner variant="admin" title="Cấu hình AI matching" description="Quản lý gợi ý vị trí thực tập phù hợp với CV bằng Cohere Rerank." />

    <section aria-label="Cấu hình đang áp dụng" className="grid gap-4 sm:grid-cols-3">
      {summary.map(({ label, value, icon: Icon }) => <div key={label} className={`${panel} p-5`}>
        <Icon size={22} className="text-orange-500" aria-hidden="true" />
        <p className="mt-3 text-sm text-slate-500">{label}</p>
        <p className="mt-2 break-words text-lg font-bold text-slate-900">{value}</p>
      </div>)}
    </section>

    {loadError && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{loadError}</p>}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section aria-labelledby="ai-settings" className={`${panel} ${panelPadding} space-y-4`}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="ai-settings" className="text-lg font-bold text-slate-900">Cấu hình Cohere Rerank</h2>
          <button type="button" className={secondary} disabled={loading || testing || savingKey} onClick={() => { setLoadError(''); setLoading(true); setRevision(value => value + 1); }}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : undefined} />Làm mới trạng thái
          </button>
        </header>
        {status && <form onSubmit={saveKey} className="space-y-3 rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="cohere-api-key" className="flex items-center gap-2 text-sm font-semibold text-slate-800"><KeyRound size={17} className="text-orange-600" aria-hidden="true" />Cohere API key</label>
            <span className="text-xs font-medium text-slate-500">{status.keySource === 'saved' ? 'Đã lưu trên máy chủ' : status.hasApiKey ? 'Đang dùng key từ môi trường' : 'Chưa thiết lập'}</span>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input id="cohere-api-key" type="password" value={apiKey} onChange={event => { setApiKey(event.target.value); setKeyFeedback(null); }}
              autoComplete="new-password" spellCheck={false} maxLength={512} disabled={!status.canSaveKey || savingKey}
              aria-describedby="cohere-key-help" placeholder={status.hasApiKey ? 'Nhập API key mới để thay thế' : 'Dán Cohere API key'}
              className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50" />
            <button type="submit" className={`${primary} shrink-0`} disabled={!apiKey.trim() || !status.canSaveKey || savingKey || testing || loading || Boolean(loadError)}>
              {savingKey ? 'Đang lưu…' : 'Lưu API key'}
            </button>
          </div>
          <p id="cohere-key-help" className="text-xs leading-relaxed text-slate-500">Tạo hoặc sao chép key từ tài khoản Cohere. <a href="https://dashboard.cohere.com/api-keys" target="_blank" rel="noreferrer" className="font-semibold text-orange-700 underline">Mở Cohere API Keys</a></p>
          {!status.canSaveKey && <p className="text-xs text-amber-800">Cần cập nhật cơ sở dữ liệu và thiết lập khóa mã hóa backend để lưu key từ Admin.</p>}
          {keyFeedback && <p role={keyFeedback.error ? 'alert' : 'status'} className={`text-sm ${keyFeedback.error ? 'text-rose-700' : 'text-emerald-700'}`}>{keyFeedback.text}</p>}
        </form>}
        {draft && <form onSubmit={copyConfig} className="space-y-4">
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">
            Bật gợi ý vị trí bằng AI
            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-orange-600" checked={draft.enabled} onChange={event => changeDraft({ ...draft, enabled: event.target.checked })} />
          </label>
          <label className="block space-y-1.5 text-sm font-medium text-slate-700">
            <span>Tên model</span>
            <input value={draft.model} onChange={event => changeDraft({ ...draft, model: event.target.value })} placeholder="rerank-..." aria-invalid={!modelValid} aria-describedby="ai-model-help" autoComplete="off" spellCheck={false}
              className="block w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100" />
            <span id="ai-model-help" className={modelValid ? 'text-xs text-slate-500' : 'text-xs text-rose-700'}>Tên model bắt đầu bằng <code>rerank-</code>.</span>
          </label>
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <label htmlFor="ai-env-config" className="text-sm font-semibold text-slate-800">Cấu hình triển khai{dirty ? ' · Bản nháp' : ''}</label>
            <textarea id="ai-env-config" readOnly rows={2} value={env} className="block w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-sm leading-5 text-slate-800" />
            <p className="text-xs leading-relaxed text-slate-500">Cập nhật hai biến này ở môi trường backend, sau đó khởi động lại hoặc triển khai lại để áp dụng.</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button type="submit" className={primary} disabled={!env}><Copy size={16} />Sao chép cấu hình</button>
              {dirty && status && <button type="button" className={secondary} onClick={() => changeDraft({ enabled: status.enabled, model: status.model ?? '' })}>Khôi phục theo máy chủ</button>}
            </div>
            {copyFeedback && <p role={copyFeedback.error ? 'alert' : 'status'} className={`text-sm ${copyFeedback.error ? 'text-rose-700' : 'text-emerald-700'}`}>{copyFeedback.text}</p>}
          </div>
        </form>}
      </section>

      <section aria-labelledby="ai-test" className={`${panel} ${panelPadding} space-y-4`}>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700"><FlaskConical size={20} /></span>
          <div><h2 id="ai-test" className="text-lg font-bold text-slate-900">Kiểm tra Top {status?.topLimit ?? 5}</h2><p className="mt-1 text-sm leading-relaxed text-slate-500">Gửi một hồ sơ và sáu vị trí mẫu đến Cohere bằng cấu hình đang áp dụng trên máy chủ.</p></div>
        </div>
        {status && !readyToTest && <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900">Bật gợi ý và thiết lập API key cùng model trên máy chủ để chạy kiểm tra.</p>}
        {testError && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-800">{testError}</p>}
        <button type="button" className={primary} disabled={!readyToTest || testing || savingKey || loading || Boolean(loadError)} onClick={() => void testConnection()}>
          {testing ? <Loader2 size={17} className="animate-spin" /> : <FlaskConical size={17} />}{testing ? 'Đang kiểm tra Cohere…' : 'Chạy kiểm tra'}
        </button>
        {result && <p role="status" className="flex items-center gap-2 text-sm font-medium text-emerald-700"><Check size={17} />Đã nhận {result.matches.length} kết quả từ Cohere.</p>}
      </section>
    </div>

    {result && <section aria-labelledby="ai-results" className={`${panel} ${panelPadding} space-y-4`}>
      <div className="space-y-2">
        <h2 id="ai-results" className="text-lg font-bold text-slate-900">Kết quả xếp hạng mẫu</h2>
        <p className="text-sm text-slate-600">{result.profile}</p>
        <p className="break-words text-xs font-medium text-slate-500">{result.model} · {result.candidateCount} vị trí đầu vào · {result.durationMs.toLocaleString('vi-VN')} ms · {dateFormat.format(new Date(result.checkedAt))}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[440px] text-left text-sm">
          <thead className="border-b border-slate-200 text-slate-500"><tr><th scope="col" className="p-3">Hạng</th><th scope="col" className="p-3">Vị trí mẫu</th><th scope="col" className="p-3 text-right">Điểm liên quan (0–1)</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{result.matches.map((match, index) => <tr key={match.title}>
            <td className="p-3 font-semibold tabular-nums text-orange-700">{index + 1}</td>
            <th scope="row" className="p-3 font-semibold text-slate-800">{match.title}<span className="mt-1 block text-xs font-normal text-slate-500">{match.requirements}</span></th>
            <td className="p-3 text-right font-semibold tabular-nums text-slate-800">{scoreFormat.format(match.score)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>}
  </div>;
}
