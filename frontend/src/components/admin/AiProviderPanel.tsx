import { useEffect, useState } from 'react';
import { BrainCircuit, FileSearch, ListOrdered, ScrollText } from 'lucide-react';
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

  useEffect(() => {
    const controller = new AbortController();
    getAiProviderSettings(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setSettings(data);
      })
      .catch(error => {
        if (!controller.signal.aborted)
          setError(friendlyErrorMessage(error, 'Chưa tải được thông tin Gemini. Vui lòng thử lại.'));
      });
    return () => controller.abort();
  }, [attempt]);

  const configured = settings && settings.model && settings.apiKeyConfigured;

  return (
    <section aria-labelledby="ai-provider-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <h2 id="ai-provider-title" className="flex items-center gap-3 text-base font-semibold text-slate-900">
          <span className="rounded-xl bg-orange-50 p-2.5 text-orange-700"><BrainCircuit size={20} aria-hidden="true" /></span>
          Model Gemini
        </h2>
        {settings && (
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
            !settings.enabled ? 'bg-slate-100 text-slate-700' : configured ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
          }`}>
            {!settings.enabled ? 'Đang tắt' : configured ? 'Đủ cấu hình' : 'Cần kiểm tra cấu hình'}
          </span>
        )}
      </header>
      <div className="space-y-5 p-5 sm:p-6">
        {!settings && !error && <p role="status" className="text-sm text-slate-600">Đang tải thông tin Gemini…</p>}
        {error && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p role="alert" className="text-red-700">{error}</p>
            <button type="button" onClick={() => {
              setError('');
              setAttempt(value => value + 1);
            }} className="font-semibold text-orange-700 hover:underline">
              Thử tải lại
            </button>
          </div>
        )}
        {settings && (
          <>
            <dl className="grid gap-4 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-slate-600">Tên model</dt>
                <dd className="mt-1 break-all font-mono font-semibold text-slate-900">{settings.model ?? 'Chưa đặt model hợp lệ'}</dd>
              </div>
              <div>
                <dt className="text-slate-600">Khóa API</dt>
                <dd className="mt-1 font-semibold text-slate-900">{settings.apiKeyConfigured ? 'Đã thiết lập' : 'Chưa thiết lập'}</dd>
              </div>
              <div>
                <dt className="text-slate-600">Thời gian chờ mỗi lượt gọi</dt>
                <dd className="mt-1 font-semibold text-slate-900">{settings.timeoutSeconds} giây</dd>
              </div>
            </dl>
            <p className="text-xs leading-relaxed text-slate-600">
              Trạng thái dựa trên cấu hình backend. Để đổi model, cập nhật <code>GEMINI_MODEL</code> rồi khởi động lại backend.
            </p>
          </>
        )}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">Tính năng dùng Gemini</h3>
          <ul className="mt-3 grid gap-4 md:grid-cols-3">
            {features.map(({ icon: Icon, title, detail }) => (
              <li key={title} className="flex min-w-0 items-start gap-2.5 text-sm">
                <Icon size={17} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
                <div>
                  <p className="font-medium text-slate-800">{title}</p>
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
