import { useEffect, useRef, useState } from "react";
import { Info, Sparkles, LoaderCircle, RefreshCw } from "lucide-react";
import {
  matchStudentJobs,
  ApiError,
  type JobMatchingResult,
} from "@/services/studentService";
import { dateText } from "./PortalUI";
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
  const matches = result?.matches ?? [];
  const sharedBlockers =
    matches.length > 1 && matches.every((match) => !match.canApply)
      ? [...new Set(matches[0].blockers)].filter((blocker) =>
          matches.every((match) => match.blockers.includes(blocker)),
        )
      : [];

  return (
    <section
      aria-labelledby="job-matches-title"
      className="space-y-4 rounded-[var(--student-panel-radius)] border border-slate-200 bg-slate-50/70 p-4 sm:p-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h3
            id="job-matches-title"
            className="flex items-center gap-2 text-lg font-semibold text-slate-900"
          >
            <Sparkles size={20} className="shrink-0 text-orange-700" aria-hidden="true" />
            Top 5 vị trí phù hợp nhất với CV
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            So sánh các vị trí trong đợt đăng ký đã chọn theo CV mới nhất bạn đã xác nhận.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void run()}
          disabled={busy || !cvFileId}
          aria-describedby={cvFileId ? "job-matches-consent" : undefined}
          className="student-primary inline-flex items-center gap-2 text-sm"
        >
          {busy ? (
            <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />
          ) : result ? (
            <RefreshCw size={17} aria-hidden="true" />
          ) : (
            <Sparkles size={17} aria-hidden="true" />
          )}
          {busy
            ? "Đang tìm vị trí phù hợp…"
            : result
              ? "Cập nhật gợi ý"
              : "Đồng ý và xem top 5"}
        </button>
      </header>
      {cvFileId ? (
        <p id="job-matches-consent" className="text-xs leading-relaxed text-slate-600">
          Khi bấm nút, bạn đồng ý gửi thông tin nghề nghiệp đã xác nhận (kỹ năng, dự án,
          kinh nghiệm, ngoại ngữ và ngành học chính thức) đến Gemini để xếp hạng vị trí.
        </p>
      ) : (
        <p className="text-sm text-amber-800">
          Bạn cần tải CV, đọc và xác nhận hồ sơ CV trước khi tìm gợi ý.
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
        >
          <p>{error}</p>
          {error === AI_MAINTENANCE_MESSAGE && (
            <p className="mt-1">
              Bạn vẫn có thể xem danh sách tuyển dụng và ứng tuyển trực tiếp.
            </p>
          )}
        </div>
      )}
      {result && (
        <div className="space-y-3 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1" aria-live="polite">
            {matches.length > 0 && (
              <p className="text-sm font-semibold text-slate-900">
                {matches.length} gợi ý tốt nhất trong {result.candidateCount} vị trí đã đánh giá
              </p>
            )}
            {result.generatedAt && (
              <p className="text-xs text-slate-600">Cập nhật {dateText(result.generatedAt)}</p>
            )}
          </div>
          {explaining && <p role="status" className="flex items-center gap-2 text-xs text-slate-500"><LoaderCircle size={14} className="animate-spin"/>Đã có kết quả xếp hạng. Đang bổ sung diễn giải từng tiêu chí…</p>}
          {explanationError && <p role="status" className="text-xs text-slate-500">{explanationError}</p>}
          {result.additionalPositionsPending && matches.length > 0 && (
            <p className="text-xs text-slate-600">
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
            <p className="text-sm text-amber-800" role="status">
              {explainOjtBlockers(result.blockers)}
            </p>
          )}
          {result.status === "POSITIONS_PREPARING" && (
            <p className="text-sm text-amber-800" role="status">
              Có vị trí tuyển dụng còn chỗ. Hệ thống đang chuẩn bị dữ liệu tin
              tuyển dụng để matching; vui lòng thử lại sau ít phút. Bạn vẫn có
              thể xem tin và ứng tuyển từ danh sách tuyển dụng.
            </p>
          )}
          {result.status === "NO_READY_POSITIONS" && (
            <p className="text-sm text-slate-600" role="status">
              Chưa có vị trí còn chỗ, chưa ứng tuyển và đã được đọc tin trong
              đợt này. Bạn có thể xem danh sách doanh nghiệp hoặc thử
              lại sau.
            </p>
          )}
          {sharedBlockers.length > 0 && (
            <p role="status" className="student-panel-warm flex items-start gap-2 px-3 py-2.5 text-sm leading-relaxed text-amber-900">
              <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              {explainOjtBlockers(sharedBlockers)}
            </p>
          )}
          {matches.length > 0 && (
            <ol aria-label="Bảng xếp hạng vị trí phù hợp" className="space-y-2.5">
              {matches.map((match) => (
                <li key={`${match.postId}:${match.positionId}`}>
                  <JobMatchCard
                    match={match}
                    opportunity={opportunities.find(
                      (o) => o.id === match.positionId && o.postId === match.postId,
                    )}
                    onApply={onApply}
                    explanationsPending={explaining}
                    sharedBlockers={sharedBlockers}
                  />
                </li>
              ))}
            </ol>
          )}
          {result.scoreMeaning && (
            <p className="text-xs leading-relaxed text-slate-600">
              {result.scoreMeaning.replace("(0–1)", "(0–100)")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
