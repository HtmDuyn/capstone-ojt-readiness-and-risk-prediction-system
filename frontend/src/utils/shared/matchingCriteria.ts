export const matchingCriteria = [
  { key: "requiredSkills", label: "Kỹ năng bắt buộc" },
  { key: "suitableMajors", label: "Chuyên ngành phù hợp" },
  { key: "preferredSkills", label: "Kỹ năng ưu tiên" },
  { key: "otherRequirements", label: "Yêu cầu khác" },
] as const;

export type MatchingWeights = Record<(typeof matchingCriteria)[number]["key"], number>;
