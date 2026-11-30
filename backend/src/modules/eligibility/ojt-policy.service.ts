import type { PoolClient } from 'pg';

// Retained for historical eligibility snapshots. Credit thresholds are read
// from ProgramEligibilityCredits for each student's curriculum.
export async function latestEffectiveOjtCondition(client: PoolClient) {
  return (await client.query(`SELECT * FROM "OJTConditions"
    WHERE "EffectiveFrom"<=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
    ORDER BY "EffectiveFrom" DESC, "Version" DESC LIMIT 1`)).rows[0] ?? null;
}

export async function ojtAssessmentCondition(client: PoolClient) {
  const condition = await latestEffectiveOjtCondition(client);
  if (condition) return { ...condition, IsDefault: false };
  return {
    ConditionID: null,
    Version: 0,
    MinCredits: 70,
    IssuingDocument: null,
    CreatedBy: null,
    IsDefault: true,
  };
}
