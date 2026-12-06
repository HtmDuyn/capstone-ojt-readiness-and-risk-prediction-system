import { useEffect, useState } from 'react';
import { BrainCircuit, Check, Clock3, FileSearch, KeyRound, ListOrdered, RefreshCw, ScrollText, ShieldCheck } from 'lucide-react';
import { getAiProviderSettings, type AiProviderSettings } from '@/services/adminService';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';

const features = [
  { icon: FileSearch, title: 'Đọc CV', detail: 'Trích xuất thông tin để sinh viên kiểm tra và xác nhận.' },
  { icon: ScrollText, title: 'Đọc tin tuyển dụng', detail: 'Xử lý các tin đã đăng để chuẩn bị dữ liệu gợi ý.' },
  { icon: ListOrdered, title: 'Gợi ý Top 5', detail: 'Chấm điểm từng tiêu chí và giải thích các vị trí được gợi ý.' },
];

export default function AiProviderPanel() {
  const [settings, setSettings] = useState<AiProviderSettings | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setRefreshing(true);
    getAiProviderSettings(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setSettings(data);
      })
      .catch(error => {
        if (!controller.signal.aborted)
          setError(friendlyErrorMessage(error, 'Chưa tải được thông tin Gemini. Vui lòng thử lại.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setRefreshing(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const configured = settings && settings.model && settings.apiKeyConfigured;

  return (
    <section aria-labelledby="ai-provider-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-violet-50 p-2.5 text-violet-700"><BrainCircuit size={21} aria-hidden="true" /></span>
          <div>
            <h2 id="ai-provider-title" className="text-base font-bold text-slate-900">Nhà cung cấp AI</h2>
            <p className="mt-1 text-xs text-slate-500">Thông tin model Gemini đang được backend sử dụng</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {settings && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
              !settings.enabled ? 'bg-slate-100 text-slate-700' : configured ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${!settings.enabled ? 'bg-slate-400' : configured ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {!settings.enabled ? 'Đang tắt' : configured ? 'Đủ cấu hình' : 'Cần kiểm tra'}
            </span>
          )}
          <button
            type="button"
            aria-label="Làm mới thông tin model AI"
            disabled={refreshing}
            onClick={() => {
              setError('');
              setAttempt(value => value + 1);
            }}
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RefreshCw size={17} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="space-y-6 p-5 sm:p-6">
        {!settings && !error && <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Đang tải thông tin model…</p>}
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm">
            <p role="alert" className="text-red-700">{error}</p>
            <button type="button" onClick={() => {
              setError('');
              setAttempt(value => value + 1);
            }} className="font-semibold text-red-800 hover:underline">
              Thử tải lại
            </button>
          </div>
        )}
        {settings && (
          <>
            <dl className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-violet-100 bg-gradient-to-br from-violet-50 to-white p-4 md:col-span-1">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-violet-700">
                  <BrainCircuit size={15} aria-hidden="true" /> Model hiện tại
                </dt>
                <dd className="mt-3 break-all font-mono text-lg font-bold text-slate-900">{settings.model ?? 'Chưa đặt model hợp lệ'}</dd>
                <p className="mt-2 text-xs text-slate-500">Được nạp từ cấu hình backend</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <KeyRound size={15} aria-hidden="true" /> Khóa API
                </dt>
                <dd className={`mt-3 flex items-center gap-2 text-sm font-bold ${settings.apiKeyConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                  <ShieldCheck size={17} aria-hidden="true" />
                  {settings.apiKeyConfigured ? 'Đã thiết lập' : 'Chưa thiết lập'}
                </dd>
                <p className="mt-2 text-xs text-slate-500">Giá trị bí mật không hiển thị trên trang</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Clock3 size={15} aria-hidden="true" /> Thời gian chờ
                </dt>
                <dd className="mt-3 text-2xl font-bold tabular-nums text-slate-900">{settings.timeoutSeconds}<span className="ml-1 text-sm font-medium text-slate-500">giây</span></dd>
                <p className="mt-2 text-xs text-slate-500">Giới hạn cho mỗi lượt gọi</p>
              </div>
            </dl>
            <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
              <Check size={15} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
              Trạng thái lấy từ cấu hình backend. Muốn đổi model, cập nhật <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-slate-800">GEMINI_MODEL</code> rồi khởi động lại backend.
            </p>
          </>
        )}
        <div className="border-t border-slate-100 pt-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Các tính năng đang dùng AI</h3>
            <span className="text-xs text-slate-400">Gemini</span>
          </div>
          <ul className="mt-3 grid gap-3 md:grid-cols-3">
            {features.map(({ icon: Icon, title, detail }) => (
              <li key={title} className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-sm">
                <span className="rounded-lg bg-white p-2 text-violet-600 shadow-sm"><Icon size={16} aria-hidden="true" /></span>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
