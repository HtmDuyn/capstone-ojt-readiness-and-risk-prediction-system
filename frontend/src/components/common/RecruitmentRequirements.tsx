import {
  requirementFields,
  type RequirementKey,
} from "@/utils/enterprise/requirementGroups";
export function RecruitmentRequirements({
  value,
}: {
  value: Partial<Record<RequirementKey, string | null>>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {requirementFields
        .filter(({ key }) => value[key]?.trim())
        .map(({ key, label }) => (
          <section key={key} className="min-w-0 rounded-xl bg-slate-50 p-3">
            <h5 className="text-xs font-semibold text-slate-800">{label}</h5>
            <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">
              {value[key]}
            </p>
          </section>
        ))}
    </div>
  );
}
