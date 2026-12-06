import { inputError } from "../../shared/errors";
export const REQUIREMENT_KEYS = [
  "requiredSkills",
  "preferredSkills",
  "suitableMajors",
  "otherRequirements",
] as const;
export type RequirementGroups = Record<
  (typeof REQUIREMENT_KEYS)[number],
  string
>;
export function requirementGroups(
  input: Record<string, unknown>,
): RequirementGroups {
  const result = {} as RequirementGroups;
  for (const key of REQUIREMENT_KEYS) {
    const raw = input[key] ?? "";
    if (typeof raw !== "string")
      throw inputError(
        "Nhóm yêu cầu phải là văn bản.",
        400,
        "INVALID_REQUIREMENT_GROUP",
      );
    result[key] =
      key === "otherRequirements"
        ? raw.replace(/\r\n?/g, "\n").trim()
        : raw
            .replace(/\r\n?/g, "\n")
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .join("\n");
    if (
      key !== "otherRequirements" &&
      result[key].split("\n").some((line) => line.length > 300)
    )
      throw inputError(
        "Mỗi dòng kỹ năng hoặc chuyên ngành tối đa 300 ký tự.",
        400,
        "REQUIREMENT_LINE_TOO_LONG",
      );
  }
  if (!REQUIREMENT_KEYS.some((key) => result[key]))
    throw inputError(
      "Vui lòng nhập ít nhất một nội dung trong nhóm yêu cầu.",
      400,
      "REQUIREMENTS_REQUIRED",
    );
  if (
    REQUIREMENT_KEYS.reduce((sum, key) => sum + result[key].length, 0) > 20000
  )
    throw inputError(
      "Tổng nội dung yêu cầu tối đa 20.000 ký tự.",
      400,
      "REQUIREMENTS_TOO_LONG",
    );
  return result;
}
