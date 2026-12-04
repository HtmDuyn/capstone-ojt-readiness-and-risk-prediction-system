import { query } from '../../../config/database';
import type { Assessment } from './matching-policy';

export type CacheEntry = { key: string; assessment: Assessment };
export type AssessmentStore = {
  load(keys: string[]): Promise<CacheEntry[]>;
  save(entries: CacheEntry[]): Promise<void>;
};
export function assessmentStore(context: { studentId: number; cvFileId: number; analysisId: number; revision: number }): AssessmentStore {
  const params = [context.studentId, context.cvFileId, context.analysisId, context.revision];
  return {
    async load(keys) {
      if (!keys.length) return [];
      const result = await query(`SELECT "CacheKey" AS key,"Assessment" AS assessment FROM "StudentJobMatchCaches"
        WHERE "StudentID"=$1 AND "CVFileID"=$2 AND "AnalysisID"=$3 AND "CVRevision"=$4
          AND "CacheKey"=ANY($5::text[]) AND "ExpiresAt">now()`, [...params, keys]);
      return result.rows as CacheEntry[];
    },
    async save(entries) {
      if (!entries.length) return;
      const unique = new Map<string, CacheEntry>();
      for (const entry of entries) {
        const previous = unique.get(entry.key);
        if (!previous?.assessment.reasonsReady || entry.assessment.reasonsReady) unique.set(entry.key, entry);
      }
      await query(`INSERT INTO "StudentJobMatchCaches" ("StudentID","CVFileID","AnalysisID","CVRevision","CacheKey","Assessment","ExpiresAt")
        SELECT $1,$2,$3,$4,item->>'key',item->'assessment',now()+interval '24 hours'
        FROM jsonb_array_elements($5::jsonb) item
        ON CONFLICT ("CacheKey") DO UPDATE SET "Assessment"=CASE
          WHEN "StudentJobMatchCaches"."ExpiresAt">now() AND "StudentJobMatchCaches"."Assessment"->>'reasonsReady'='true' AND EXCLUDED."Assessment"->>'reasonsReady' IS DISTINCT FROM 'true'
          THEN "StudentJobMatchCaches"."Assessment" ELSE EXCLUDED."Assessment" END,
          "ExpiresAt"=EXCLUDED."ExpiresAt"`, [...params, JSON.stringify([...unique.values()])]);
      // Bound retention without changing CV extraction or confirmed profiles.
      await query(`DELETE FROM "StudentJobMatchCaches" WHERE "StudentID"=$1 AND "ExpiresAt"<=now()`, [context.studentId]);
    },
  };
}
