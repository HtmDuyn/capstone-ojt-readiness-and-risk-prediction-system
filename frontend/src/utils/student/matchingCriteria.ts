import type { MatchingWeights } from "@/services/studentService";
export const defaultMatchingWeights: MatchingWeights = {
  requiredSkills: 45,
  suitableMajors: 30,
  preferredSkills: 15,
  otherRequirements: 10,
};
export const matchingCriteria = [
  { key: "requiredSkills", label: "Kỹ năng bắt buộc", bar: "bg-orange-500" },
  { key: "suitableMajors", label: "Chuyên ngành phù hợp", bar: "bg-sky-500" },
  { key: "preferredSkills", label: "Kỹ năng ưu tiên", bar: "bg-violet-500" },
  { key: "otherRequirements", label: "Yêu cầu khác", bar: "bg-emerald-500" },
] as const;
