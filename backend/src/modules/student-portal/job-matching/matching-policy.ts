import { inputError } from "../../../shared/errors";
import { inputObject } from "../../../shared/validation/primitives";
export const MATCHING_RUBRIC_VERSION = "RUBRIC_V3_REQUIREMENT_GROUPS";
export const DEFAULT_WEIGHTS = {
  requiredSkills: 45,
  suitableMajors: 30,
  preferredSkills: 15,
  otherRequirements: 10,
};
export type MatchingWeights = typeof DEFAULT_WEIGHTS;
export const CRITERIA = Object.keys(
  DEFAULT_WEIGHTS,
) as (keyof MatchingWeights)[];
export type ApplicableCriteria = Record<keyof MatchingWeights, boolean>;
export type Assessment = {
  index: number;
  criteriaScores: MatchingWeights;
  criteriaReasons: Record<keyof MatchingWeights, string>;
  applicableCriteria: ApplicableCriteria;
};
export function validateWeights(value: unknown): MatchingWeights {
  const b: Record<string, any> =
    value === undefined ? DEFAULT_WEIGHTS : inputObject(value, CRITERIA);
  if (
    CRITERIA.some((k) => !Number.isInteger(b[k]) || b[k] < 0 || b[k] > 100) ||
    CRITERIA.reduce((sum, k) => sum + b[k], 0) !== 100
  )
    throw inputError(
      "Trọng số phải là số nguyên 0–100 và có tổng bằng 100%.",
      400,
      "MATCHING_INVALID_WEIGHTS",
    );
  return Object.fromEntries(CRITERIA.map((k) => [k, b[k]])) as MatchingWeights;
}
export function applicableGroups(
  document: Record<string, unknown>,
): ApplicableCriteria {
  return Object.fromEntries(
    CRITERIA.map((k) => [
      k,
      typeof document[k] === "string" &&
        (document[k] as string).trim().length > 0,
    ]),
  ) as ApplicableCriteria;
}
export function rankAssessments(items: Assessment[], weights: MatchingWeights) {
  return items
    .flatMap((r) => {
      const denominator = CRITERIA.reduce(
        (sum, k) => sum + (r.applicableCriteria[k] ? weights[k] : 0),
        0,
      );
      if (denominator === 0) return [];
      const effectiveWeights = Object.fromEntries(
        CRITERIA.map((k) => [
          k,
          r.applicableCriteria[k] ? (weights[k] / denominator) * 100 : 0,
        ]),
      ) as MatchingWeights;
      const criteriaContributions = Object.fromEntries(
        CRITERIA.map((k) => [
          k,
          (r.criteriaScores[k] * effectiveWeights[k]) / 100,
        ]),
      ) as MatchingWeights;
      const score =
        CRITERIA.reduce((sum, k) => sum + criteriaContributions[k], 0) / 100;
      return [{ ...r, effectiveWeights, criteriaContributions, score }];
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 5);
}
