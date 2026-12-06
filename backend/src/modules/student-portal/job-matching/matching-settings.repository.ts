import { query } from "../../../config/database";
import { transaction } from "../../../database/transaction";
import { audit } from "../../system/audit.repository";
import { CRITERIA, DEFAULT_WEIGHTS, type MatchingWeights } from "./matching-policy";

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

export async function saveMatchingWeights(weights: MatchingWeights, actorId: number): Promise<MatchingWeights> {
  return transaction(async client => {
    const current = await client.query<MatchingWeights>(
      `SELECT ${weightColumns} FROM public."JobMatchingSettings" WHERE "ID" = 1 FOR UPDATE`,
    );
    const before = current.rows[0] ?? DEFAULT_WEIGHTS;
    const { rows } = await client.query<MatchingWeights>(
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
    const after = rows[0];
    if (CRITERIA.some(key => before[key] !== after[key])) {
      await audit(client, actorId, 'JobMatchingSettings', 1, 'UPDATE_AI_MATCHING_SETTINGS', before, after);
    }
    return after;
  }, undefined, { advisoryLock: 'ai-job-matching-settings' });
}
