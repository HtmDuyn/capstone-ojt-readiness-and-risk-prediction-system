import { matchingCriteria } from "@/utils/shared/matchingCriteria";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  MapPin,
  Users,
} from "lucide-react";
import type { JobMatch } from "@/services/studentService";
import { explainOjtBlockers, workModeText, type Opportunity } from "@/utils/student/ojt";
import { dateText } from "./PortalUI";

export function JobMatchCard({
  match,
  opportunity,
  onApply,
  explanationsPending = false,
  sharedBlockers,
}: {
  match: JobMatch;
  opportunity?: Opportunity;
  onApply: (opportunity: Opportunity) => void;
  explanationsPending?: boolean;
  sharedBlockers: readonly string[];
}) {
  const first = match.rank === 1;
  const score = Math.max(0, Math.min(100, match.relevanceScore * 100));
  const canApply = match.canApply && opportunity?.canApply;
  const blockers = match.blockers.filter((blocker) => !sharedBlockers.includes(blocker));
  const blockMessage = blockers.length
    ? explainOjtBlockers(blockers)
    : match.blockers.length === 0
      ? "Chưa thể ứng tuyển từ danh sách hiện tại."
      : "";

  return (
    <article
      aria-label={`Top ${match.rank}: ${match.title}`}
      className={`student-panel min-w-0 p-3.5 sm:p-4 ${first ? "border-orange-300!" : ""}`}
    >
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold tabular-nums ${first ? "student-panel-warm text-orange-800" : "student-panel-subtle text-slate-600"}`}
            aria-hidden="true"
          >
            {match.rank}
          </span>
          <div className="min-w-0">
            <p className="break-words text-sm font-medium text-slate-600">
              {match.company.name}
            </p>
            <h4 className="break-words text-base font-bold leading-snug text-slate-900">
              {match.title}
            </h4>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-xs leading-relaxed text-slate-600">
              <li className="inline-flex min-w-0 items-center gap-1 break-words">
                <MapPin size={14} className="shrink-0" aria-hidden="true" />
                <span className="min-w-0">{match.location || "Chưa cập nhật địa điểm"}</span>
              </li>
              <li>{workModeText(match.workMode)}</li>
              <li className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <Users size={14} aria-hidden="true" />
                Còn {match.remainingSlots} chỗ
              </li>
              {match.deadlineAt && (
                <li className="inline-flex items-center gap-1">
                  <CalendarDays size={14} className="shrink-0" aria-hidden="true" />
                  Hạn {dateText(match.deadlineAt)}
                </li>
              )}
            </ul>
            {match.matchedSkills.length > 0 && (
              <ul aria-label="Kỹ năng phù hợp" className="mt-2 flex flex-wrap gap-1.5 text-xs">
                {match.matchedSkills.slice(0, 3).map((skill) => (
                  <li key={skill} className="max-w-full break-words rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-800">
                    {skill}
                  </li>
                ))}
                {match.matchedSkills.length > 3 && (
                  <li className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">
                    +{match.matchedSkills.length - 3} kỹ năng
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
          <div className="min-w-[7rem]">
            <p className="text-xs font-medium text-slate-600">Điểm phù hợp</p>
            <p className="mt-0.5 text-xl font-bold leading-tight tabular-nums text-slate-900">
              {score.toFixed(1)}<span className="ml-1 text-xs font-medium text-slate-600">/ 100</span>
            </p>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
              <div className={`h-full rounded-full ${first ? "bg-orange-600" : "bg-slate-500"}`} style={{ width: `${score}%` }} />
            </div>
          </div>
          <button
            type="button"
            disabled={!canApply}
            onClick={() => opportunity && onApply(opportunity)}
            className="student-primary inline-flex shrink-0 items-center justify-center gap-1.5 text-sm"
          >
            Ứng tuyển
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
      {!canApply && blockMessage && (
        <p className="mt-2 text-xs leading-relaxed text-amber-800">{blockMessage}</p>
      )}
      <details className="group mt-3 border-t border-slate-200">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-md pt-1 text-sm font-semibold text-slate-700 hover:text-orange-800 focus-visible:outline-2 focus-visible:outline-orange-600 [&::-webkit-details-marker]:hidden">
          Chi tiết điểm phù hợp
          <ChevronDown
            size={16}
            className="shrink-0 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="student-panel-subtle space-y-3 p-3 text-sm leading-relaxed text-slate-600">
          <dl className="grid gap-x-5 gap-y-3 md:grid-cols-2">
            {matchingCriteria.map(({ key, label }) => {
              const reason = match.criteriaReasons[key]?.trim();
              const applicable = match.applicableCriteria[key];
              return (
                <div key={key} className="min-w-0 break-words">
                  <dt className="flex flex-wrap items-baseline gap-x-2 font-semibold text-slate-900">
                    {label}
                    <span className="text-xs font-medium tabular-nums text-slate-600">
                      {applicable ? `${match.criteriaScores[key]}/100` : "Không áp dụng"}
                    </span>
                  </dt>
                  {reason && <dd className="mt-1">{reason}</dd>}
                  {!reason && applicable && explanationsPending && (
                    <dd className="mt-1">Đang bổ sung diễn giải…</dd>
                  )}
                </div>
              );
            })}
          </dl>
          {match.matchedSkills.length > 3 && (
            <p className="break-words border-t border-slate-200 pt-3">
              <span className="font-semibold text-slate-900">Kỹ năng phù hợp</span>{" "}
              {match.matchedSkills.join(", ")}
            </p>
          )}
          {match.requirementsNotEvidenced.length > 0 && (
            <div className="break-words border-t border-slate-200 pt-3">
              <p>
                <span className="font-semibold text-slate-900">Yêu cầu cần đối chiếu trong CV</span>{" "}
                {match.requirementsNotEvidenced.join(", ")}
              </p>
              {match.reviewNote && <p className="mt-1 text-xs">{match.reviewNote}</p>}
            </div>
          )}
        </div>
      </details>
    </article>
  );
}
