export const requirementFields = [
  { key: "requiredSkills", label: "Kỹ năng bắt buộc" },
  { key: "preferredSkills", label: "Kỹ năng ưu tiên" },
  { key: "suitableMajors", label: "Chuyên ngành phù hợp" },
  { key: "otherRequirements", label: "Yêu cầu khác" },
] as const;
export type RequirementKey = (typeof requirementFields)[number]["key"];
export type RequirementGroups = Record<RequirementKey, string>;
export function normalizeRequirementGroups(
  value: RequirementGroups,
): RequirementGroups {
  return Object.fromEntries(
    requirementFields.map(({ key }) => [
      key,
      key === "otherRequirements"
        ? value[key].replace(/\r\n?/g, "\n").trim()
        : value[key]
            .replace(/\r\n?/g, "\n")
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .join("\n"),
    ]),
  ) as RequirementGroups;
}
export function validateRequirementGroups(
  value: RequirementGroups,
): Partial<Record<RequirementKey | "requirementGroups", string>> {
  const groups = normalizeRequirementGroups(value),
    errors: Partial<Record<RequirementKey | "requirementGroups", string>> = {};
  if (!requirementFields.some(({ key }) => groups[key]))
    errors.requirementGroups =
      "Vui lòng nhập ít nhất một nội dung trong nhóm yêu cầu.";
  if (
    requirementFields.reduce((sum, { key }) => sum + groups[key].length, 0) >
    20000
  )
    errors.requirementGroups = "Tổng nội dung yêu cầu tối đa 20.000 ký tự.";
  for (const { key } of requirementFields)
    if (
      key !== "otherRequirements" &&
      groups[key].split("\n").some((line) => line.length > 300)
    )
      errors[key] = "Mỗi dòng kỹ năng hoặc chuyên ngành tối đa 300 ký tự.";
  return errors;
}
