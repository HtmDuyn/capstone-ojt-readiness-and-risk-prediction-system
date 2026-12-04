import {
  defaultMatchingWeights,
  matchingCriteria,
} from "@/utils/student/matchingCriteria";
import { useEffect, useRef, useState } from "react";
import { Sparkles, LoaderCircle, RefreshCw } from "lucide-react";
import {
  matchStudentJobs,
  ApiError,
  type MatchingWeights,
  type JobMatchingResult,
} from "@/services/studentService";
import { buttonClass, dateText } from "./PortalUI";
import { explainOjtBlockers, workModeText, type Opportunity } from "./ojt";
import {
  AI_MAINTENANCE_MESSAGE,
  friendlyErrorMessage,
} from "@/utils/shared/friendlyError";

import { JobMatchCard } from "./JobMatchCard";
import { useAuth } from "@/hooks/shared/useAuth";
const defaults = defaultMatchingWeights;
const criteriaLabels = Object.fromEntries(
  matchingCriteria.map((c) => [c.key, c.label]),
) as Record<keyof MatchingWeights, string>;
const criteriaKeys = Object.keys(defaults) as (keyof MatchingWeights)[];
function MatchingWeightInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(
    () =>
      setDraft((previous) =>
        Number(previous) === value ? previous : String(value),
      ),
    [value],
  );
  return (
    <label className="space-y-2 text-sm text-slate-700">
      <span className="block font-medium">{label}</span>
      <div className="relative">
        <input
          aria-label={label}
          type="number"
          inputMode="numeric"
          min="0"
          max="100"
          step="1"
          value={draft}
          onChange={(e) => {
            const next = e.target.value;
            if (!/^\d{0,3}$/.test(next) || Number(next) > 100) return;
            setDraft(next);
            onChange(Number(next));
          }}
          onBlur={() => setDraft(String(value))}
          className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3 pr-10 text-base font-semibold tabular-nums text-slate-900 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate-400"
        >
          %
        </span>
      </div>
    </label>
  );
}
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
  const { user } = useAuth();
  const storageKey = "ojt-matching-weights-v2-groups:" + user?.id;
  const [weights, setWeights] = useState<MatchingWeights>(defaults);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      setWeights(
        saved &&
          criteriaKeys.every(
            (k) =>
              Number.isInteger(saved[k]) && saved[k] >= 0 && saved[k] <= 100,
          )
          ? (Object.fromEntries(
              criteriaKeys.map((k) => [k, saved[k]]),
            ) as MatchingWeights)
          : defaults,
      );
    } catch {
      setWeights(defaults);
    }
    setConsent(false);
    setResult(null);
  }, [storageKey]);
  const total = criteriaKeys.reduce((sum, k) => sum + weights[k], 0);
  function changeWeights(next: MatchingWeights) {
    explanationPending.current?.abort();
    explanationPending.current = null;
    setExplaining(false);
    setExplanationError('');
    setWeights(next);
    setResult(null);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* Preferences remain usable without storage. */
    }
  }
  const [consent, setConsent] = useState(false);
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
    setConsent(false);
    return () => { pending.current?.abort(); explanationPending.current?.abort(); };
  }, [windowId, cvFileId, storageKey]);
  async function loadExplanations(data: JobMatchingResult, selectedWeights: MatchingWeights) {
    const controller = new AbortController();
    explanationPending.current = controller;
    setExplaining(true);
    try {
      const completed = await matchStudentJobs(windowId, controller.signal, selectedWeights, true);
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
    if (!consent || !cvFileId || pending.current || total !== 100) return;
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
      const data = await matchStudentJobs(windowId, controller.signal, weights, false);
      if (!controller.signal.aborted) {
        setResult(data);
        if (data.matches.length && data.explanationsReady === false) void loadExplanations(data, weights);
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
      <fieldset
        disabled={busy}
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
      >
        <legend className="px-1 text-sm font-semibold">
          Tỉ trọng tiêu chí matching
        </legend>
        <p className="text-xs text-slate-500">
          Lưu riêng cho tài khoản trên trình duyệt này. Chỉ thay đổi thứ tự gợi
          ý; điều kiện OJT vẫn áp dụng. Nếu doanh nghiệp chưa nhập chuyên ngành
          phù hợp, AI đối chiếu ngành học với tên vị trí và mô tả công việc.
          Các nhóm yêu cầu khác không điền sẽ được bỏ khỏi phép tính; tỉ trọng
          còn lại được chuẩn hóa riêng cho từng vị trí.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {criteriaKeys.map((key) => (
            <MatchingWeightInput
              key={key}
              label={criteriaLabels[key]}
              value={weights[key]}
              onChange={(value) => changeWeights({ ...weights, [key]: value })}
            />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <p
            aria-live="polite"
            className={
              total === 100
                ? "text-sm text-emerald-700"
                : "text-sm text-red-700"
            }
          >
            Tổng: {total}%{total !== 100 ? " — cần bằng 100% để matching." : ""}
          </p>
          <button
            type="button"
            onClick={() => changeWeights({ ...defaults })}
            className="text-sm font-medium text-orange-700"
          >
            Khôi phục mặc định
          </button>
        </div>
      </fieldset>
      {!cvFileId && (
        <p className="text-sm text-amber-800">
          Bạn cần tải CV, đọc và xác nhận hồ sơ CV trước khi tìm gợi ý.
        </p>
      )}
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          className="mt-1 accent-orange-600"
          checked={consent}
          disabled={busy || !cvFileId}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>
          Tôi đồng ý gửi thông tin nghề nghiệp đã xác nhận (kỹ năng, công nghệ
          dự án/kinh nghiệm, ngoại ngữ và ngành học chính thức) đến Gemini để
          xếp hạng vị trí tuyển dụng.
        </span>
      </label>
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy || !consent || !cvFileId || total !== 100}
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
            : "Tìm vị trí phù hợp"}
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
              Các vị trí chỉ có những nhóm đang được bạn đặt 0%. Hãy tăng tỉ
              trọng ít nhất một nhóm doanh nghiệp có khai báo để xếp hạng.
            </p>
          )}
          {!!result.zeroWeightedCandidateCount && result.matches.length > 0 && (
            <p className="text-xs text-amber-800">
              Có {result.zeroWeightedCandidateCount} vị trí không được xếp hạng
              vì các nhóm áp dụng đều có tỉ trọng 0%.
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
                  weights={result.weights ?? weights}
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
