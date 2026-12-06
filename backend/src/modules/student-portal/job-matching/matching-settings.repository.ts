import { query } from "../../../config/database";
import { DEFAULT_WEIGHTS, type MatchingWeights } from "./matching-policy";

const weightColumns = `
  "RequiredSkills" AS "requiredSkills",
  "SuitableMajors" AS "suitableMajors",
  "PreferredSkills" AS "preferredSkills",
  "OtherRequirements" AS "otherRequirements"`;

export async function readMatchingWeights(): Promise<MatchingWeights> {
  const { rows } = await query<MatchingWeights>(
    `SELECT ${weightColumns} FROM public."JobMatchingSettings" WHERE "ID" = 1`,
  );
  return rows[0] ?? DEFAULT_WEIGHTS;
}

export async function saveMatchingWeights(weights: MatchingWeights): Promise<MatchingWeights> {
  const { rows } = await query<MatchingWeights>(
    `INSERT INTO public."JobMatchingSettings"
      ("ID", "RequiredSkills", "SuitableMajors", "PreferredSkills", "OtherRequirements")
    VALUES (1, $1, $2, $3, $4)
    ON CONFLICT ("ID") DO UPDATE SET
      "RequiredSkills" = EXCLUDED."RequiredSkills",
      "SuitableMajors" = EXCLUDED."SuitableMajors",
      "PreferredSkills" = EXCLUDED."PreferredSkills",
      "OtherRequirements" = EXCLUDED."OtherRequirements"
    RETURNING ${weightColumns}`,
    [weights.requiredSkills, weights.suitableMajors, weights.preferredSkills, weights.otherRequirements],
  );
  return rows[0];
}
