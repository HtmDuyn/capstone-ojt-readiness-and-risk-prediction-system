import { matchingCriteria } from "@/utils/student/matchingCriteria";
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  MapPin,
  Trophy,
  Users,
} from "lucide-react";
import type { JobMatch, MatchingWeights } from "@/services/studentService";
import { explainOjtBlockers, workModeText, type Opportunity } from "./ojt";

const criteria = matchingCriteria;
export function JobMatchCard({
  match,
  weights,
  opportunity,
  onApply,
  explanationsPending = false,
}: {
  match: JobMatch;
  weights: MatchingWeights;
  opportunity?: Opportunity;
  onApply: (opportunity: Opportunity) => void;
  explanationsPending?: boolean;
}) {
  const first = match.rank === 1;
  const score = Math.max(0, Math.min(100, match.relevanceScore * 100));
  const canApply = match.canApply && opportunity?.canApply;
  return (
    <article
      aria-label={`Hạng ${match.rank}: ${match.title}`}
      className={`flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-shadow hover:shadow-md ${first ? "border-orange-300 ring-1 ring-orange-100" : "border-slate-200"}`}
    >
      <div
        className={`flex items-center justify-between gap-2 border-b px-5 py-3 ${first ? "border-orange-100 bg-orange-50" : "border-slate-100 bg-slate-50/80"}`}
      >
        <span
          className={`inline-flex items-center gap-2 text-sm font-bold ${first ? "text-orange-700" : "text-slate-600"}`}
        >
          {first && <Trophy size={16} aria-hidden="true" />}Hạng #{match.rank}
        </span>
        <span
          className={`text-xs font-medium ${first ? "text-orange-700" : "text-slate-500"}`}
        >
          {first ? "Gợi ý hàng đầu" : "Gợi ý theo CV"}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-5 p-5">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-slate-50 text-slate-500">
            <Building2 size={20} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="break-words text-xs font-medium text-slate-500">
              {match.company.name}
            </p>
            <h4 className="mt-1 break-words text-base font-bold leading-snug text-slate-900">
              {match.title}
            </h4>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-3">
          <div
            role="meter"
            aria-label="Tổng điểm matching"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={score}
            className="flex size-20 shrink-0 items-center justify-center rounded-full p-1.5"
            style={{
              background: `conic-gradient(${first ? "#f97316" : "#64748b"} ${score}%, #e2e8f0 0)`,
            }}
          >
            <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-white">
              <span className="text-xl font-extrabold tracking-tight text-slate-900">
                {score.toFixed(1)}
              </span>
              <span className="text-[10px] font-medium text-slate-500">
                / 100 điểm
              </span>
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-800">Điểm phù hợp</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Theo các nhóm yêu cầu có khai báo
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs text-slate-500">
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPin size={13} className="shrink-0" aria-hidden="true" />
            {match.location || "Chưa cập nhật địa điểm"}
          </span>
          <span>{workModeText(match.workMode)}</span>
          <span className="inline-flex items-center gap-1 text-emerald-700">
            <Users size={13} aria-hidden="true" />
            Còn {match.remainingSlots} chỗ
          </span>
        </div>
        <div className="space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Đóng góp vào tổng điểm
          </p>
          {criteria.map(({ key, label, bar }) => {
            const contribution = match.criteriaContributions[key];
            if (!match.applicableCriteria[key])
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 text-xs text-slate-400"
                >
                  <span>{label}</span>
                  <span>Không áp dụng</span>
                </div>
              );
            return (
              <div key={key}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    {label}
                    <span className="ml-1 text-slate-400">
                      ({match.effectiveWeights[key].toFixed(1)}%)
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-slate-800">
                    {contribution.toFixed(1)}
                    <span className="font-normal text-slate-400">
                      {" "}
                      / {match.effectiveWeights[key].toFixed(1)}
                    </span>
                  </span>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-slate-100"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full rounded-full ${bar}`}
                    style={{
                      width: `${match.effectiveWeights[key] === 0 ? 0 : match.criteriaScores[key]}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        {match.matchedSkills.length > 0 && (
          <div
            className="flex flex-wrap gap-1.5"
            aria-label="Kỹ năng trùng với yêu cầu"
          >
            {match.matchedSkills.slice(0, 3).map((skill) => (
              <span
                key={skill}
                className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700"
              >
                {skill}
              </span>
            ))}
            {match.matchedSkills.length > 3 && (
              <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-500">
                +{match.matchedSkills.length - 3} kỹ năng
              </span>
            )}
          </div>
        )}
        <details className="group rounded-xl border border-slate-100">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-600 outline-none focus-visible:ring-2 focus-visible:ring-orange-500 [&::-webkit-details-marker]:hidden">
            Chi tiết điểm phù hợp
            <ChevronDown
              size={14}
              className="shrink-0 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="space-y-3 border-t border-slate-100 px-3 py-3 text-xs leading-relaxed text-slate-600">
            {criteria.map(({ key, label }) => (
              <div key={key}>
                <p className="font-semibold text-slate-800">
                  {label} ·{" "}
                  {match.applicableCriteria[key]
                    ? `${match.criteriaScores[key]}/100`
                    : "Không áp dụng"}
                </p>
                {match.criteriaReasons[key]?.trim() && (
                  <p className="mt-1">{match.criteriaReasons[key]}</p>
                )}
                {match.applicableCriteria[key] && !match.criteriaReasons[key]?.trim() && explanationsPending && (
                  <p className="mt-1 text-slate-400">Đang bổ sung diễn giải…</p>
                )}
                <p className="mt-1 text-slate-400">
                  Tỉ trọng bạn chọn: {weights[key]}% → áp dụng:{" "}
                  {match.effectiveWeights[key].toFixed(1)}%
                </p>
              </div>
            ))}
            {match.blockers.length > 0 && (
              <p className="text-amber-800">
                {explainOjtBlockers(match.blockers)}
              </p>
            )}
          </div>
        </details>
        <p className="text-xs leading-relaxed text-slate-500">
          Đây là đề xuất tham khảo dựa trên CV và yêu cầu vị trí, không phải kết
          quả tuyển dụng.
        </p>
        <div className="mt-auto border-t border-slate-100 pt-4">
          {!canApply && (
            <p className="mb-2 text-xs text-amber-800">
              {match.blockers.length
                ? explainOjtBlockers(match.blockers)
                : "Chưa thể ứng tuyển từ danh sách hiện tại."}
            </p>
          )}
          <button
            type="button"
            disabled={!canApply}
            onClick={() => opportunity && onApply(opportunity)}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 ${first ? "bg-orange-600 text-white hover:bg-orange-700" : "bg-slate-900 text-white hover:bg-slate-800"}`}
          >
            Ứng tuyển
            <ArrowUpRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
