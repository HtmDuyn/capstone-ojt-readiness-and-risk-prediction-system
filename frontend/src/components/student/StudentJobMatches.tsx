import { useEffect, useRef, useState } from "react";
import { Sparkles, LoaderCircle, RefreshCw } from "lucide-react";
import {
  matchStudentJobs,
  ApiError,
  type JobMatchingResult,
} from "@/services/studentService";
import { buttonClass, dateText } from "./PortalUI";
import { explainOjtBlockers, type Opportunity } from "@/utils/student/ojt";
import {
  AI_MAINTENANCE_MESSAGE,
  friendlyErrorMessage,
} from "@/utils/shared/friendlyError";

import { JobMatchCard } from "./JobMatchCard";
export function StudentJobMatches({
  windowId,
  cvFileId,
  opportunities,
  onApply,
  onBusyChange,
}: {
  windowId: number;
  cvFileId: number | null;
  opportunities: Opportunity[];
  onApply: (opportunity: Opportunity) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [result, setResult] = useState<JobMatchingResult | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  const explanationPending = useRef<AbortController | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explanationError, setExplanationError] = useState('');
  useEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);
  useEffect(() => {
    pending.current?.abort();
    pending.current = null;
    explanationPending.current?.abort();
    explanationPending.current = null;
    setExplaining(false);
    setExplanationError('');
    setBusy(false);
    setResult(null);
    setError("");
    return () => { pending.current?.abort(); explanationPending.current?.abort(); };
  }, [windowId, cvFileId]);
  async function loadExplanations(data: JobMatchingResult) {
    const controller = new AbortController();
    explanationPending.current = controller;
    setExplaining(true);
    try {
      const completed = await matchStudentJobs(windowId, controller.signal, true);
      if (controller.signal.aborted || explanationPending.current !== controller) return;
      if (completed.cvFileId !== data.cvFileId || completed.analysisId !== data.analysisId || completed.cvRevision !== data.cvRevision) {
        setResult(null);
        setError('Hồ sơ CV đã thay đổi. Hãy cập nhật gợi ý với hồ sơ mới nhất.');
        return;
      }
      setResult(completed);
    } catch (error) {
      if (!controller.signal.aborted && explanationPending.current === controller) {
        if (error instanceof ApiError && error.status === 409) {
          setResult(null);
          setError(friendlyErrorMessage(error, 'Hồ sơ đã thay đổi. Hãy cập nhật gợi ý.'));
        } else setExplanationError('Chưa tải được diễn giải. Bạn có thể cập nhật gợi ý để thử lại.');
      }
    } finally {
      if (explanationPending.current === controller) {
        explanationPending.current = null;
        setExplaining(false);
      }
    }
  }
  async function run() {
    if (!cvFileId || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    explanationPending.current?.abort();
    explanationPending.current = null;
    setExplaining(false);
    setExplanationError('');
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const data = await matchStudentJobs(windowId, controller.signal, false);
      if (!controller.signal.aborted) {
        setResult(data);
        if (data.matches.length && data.explanationsReady === false) void loadExplanations(data);
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setError(
          friendlyErrorMessage(error, "Chưa tìm được gợi ý. Vui lòng thử lại."),
        );
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <section
      aria-labelledby="job-matches-title"
      className="space-y-5 rounded-3xl border border-slate-200 bg-slate-50/70 p-4 sm:p-6"
    >
      <header>
        <h3
          id="job-matches-title"
          className="flex items-center gap-2 text-lg font-semibold text-slate-900"
        >
          <Sparkles size={20} className="text-orange-600" />
          Top 5 vị trí phù hợp nhất với CV
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Gợi ý trong đợt đăng ký đã chọn, dựa trên CV mới nhất đã được bạn xác
          nhận. Nếu ít hơn 5 vị trí hợp lệ, hệ thống hiển thị số thực có.
        </p>
      </header>
      {!cvFileId && (
        <p className="text-sm text-amber-800">
          Bạn cần tải CV, đọc và xác nhận hồ sơ CV trước khi tìm gợi ý.
        </p>
      )}
      {cvFileId && (
        <p id="job-matches-consent" className="text-sm text-slate-600">
          Khi bấm nút, bạn đồng ý gửi thông tin nghề nghiệp đã xác nhận (kỹ năng, dự án,
          kinh nghiệm, ngoại ngữ và ngành học chính thức) đến Gemini để xếp hạng vị trí.
        </p>
      )}
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy || !cvFileId}
        aria-describedby={cvFileId ? "job-matches-consent" : undefined}
        className={buttonClass + " inline-flex items-center gap-2"}
      >
        {busy ? (
          <LoaderCircle size={17} className="animate-spin" />
        ) : result ? (
          <RefreshCw size={17} />
        ) : (
          <Sparkles size={17} />
        )}
        {busy
          ? "Đang tìm vị trí phù hợp…"
          : result
            ? "Cập nhật gợi ý"
            : "Đồng ý và xem top 5"}
      </button>
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
        >
          <p>{error}</p>
          {error === AI_MAINTENANCE_MESSAGE && (
            <p className="mt-1">
              Bạn vẫn có thể xem danh sách tuyển dụng và ứng tuyển trực tiếp bên
              dưới.
            </p>
          )}
        </div>
      )}
      {result && (
        <div className="space-y-3" aria-live="polite">
          {explaining && <p role="status" className="flex items-center gap-2 text-xs text-slate-500"><LoaderCircle size={14} className="animate-spin"/>Đã có kết quả xếp hạng. Đang bổ sung diễn giải từng tiêu chí…</p>}
          {explanationError && <p role="status" className="text-xs text-slate-500">{explanationError}</p>}
          <p className="text-xs text-slate-500">
            {result.scoreMeaning}
            {result.generatedAt
              ? ` Kết quả tại ${dateText(result.generatedAt)}.`
              : ""}
          </p>
          {result.additionalPositionsPending && result.matches.length > 0 && (
            <p className="text-xs text-slate-500">
              Một số vị trí chưa có kết quả đánh giá đầy đủ. Thứ hạng dưới đây
              áp dụng cho các vị trí đã đánh giá; cập nhật gợi ý để xét thêm vị
              trí còn lại.
            </p>
          )}
          {result.status === "NO_WEIGHTED_POSITIONS" && (
            <p
              role="status"
              className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
            >
              Chưa thể xếp hạng các vị trí hiện có theo cấu hình hệ thống.
            </p>
          )}
          {result.status === "WINDOW_UNAVAILABLE" && (
            <p className="text-sm text-amber-800">
              {explainOjtBlockers(result.blockers)}
            </p>
          )}
          {result.status === "POSITIONS_PREPARING" && (
            <p className="text-sm text-amber-800" role="status">
              Có vị trí tuyển dụng còn chỗ. Hệ thống đang chuẩn bị dữ liệu tin
              tuyển dụng để matching; vui lòng thử lại sau ít phút. Bạn vẫn có
              thể xem tin và ứng tuyển bên dưới.
            </p>
          )}
          {result.status === "NO_READY_POSITIONS" && (
            <p className="text-sm text-slate-600">
              Chưa có vị trí còn chỗ, chưa ứng tuyển và đã được đọc tin trong
              đợt này. Bạn có thể xem danh sách doanh nghiệp bên dưới hoặc thử
              lại sau.
            </p>
          )}
          {result.matches.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  Vị trí dành cho bạn
                </h4>
                <p className="mt-1 text-xs text-slate-500">
                  Top {result.matches.length} từ {result.candidateCount} vị trí
                  đã đánh giá
                </p>
              </div>
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500">
                Điểm cao → thấp
              </span>
            </div>
          )}
          <ol
            aria-label="Bảng xếp hạng vị trí phù hợp"
            className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3"
          >
            {result.matches.map((match) => (
              <li
                key={`${match.postId}:${match.positionId}`}
                className="h-full min-w-0"
              >
                <JobMatchCard
                  match={match}
                  opportunity={opportunities.find(
                    (o) =>
                      o.id === match.positionId && o.postId === match.postId,
                  )}
                  onApply={onApply}
                  explanationsPending={explaining}
                />
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
