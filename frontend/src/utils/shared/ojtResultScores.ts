type Criterion = { key: string; label: string; weight?: number | null };
export type ScoredResult = {
  template?: { criteria: Criterion[] } | null;
  scoreDetails?: Record<string, number | null> | null;
};
const identity = (field: Criterion) => JSON.stringify([field.key, field.label, field.weight ?? null]);
export const scoreLabel = (field: Criterion) => field.label + (field.weight == null ? '' : ` (${field.weight}%)`);
export function resultScores(result: ScoredResult) {
  return (result.template?.criteria ?? []).map(field => ({
    ...field, id: identity(field),
    score: result.scoreDetails?.[field.key] ?? null,
  }));
}
export function resultScoreColumns(results: ScoredResult[]) {
  return [...new Map(results.flatMap(resultScores).map(field => [field.id, field])).values()];
}
export const resultScore = (result: ScoredResult, id: string) => resultScores(result).find(field => field.id === id)?.score ?? null;
