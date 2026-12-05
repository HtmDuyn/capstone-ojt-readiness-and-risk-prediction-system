export interface EvaluationCriterion { key: string; label: string; weight: number }
export interface EvaluationScores {
  criteria: EvaluationCriterion[];
  scoreDetails: Record<string, string>;
}

interface EvaluationTemplateCriteria {
  templateId: number | null;
  criteria: EvaluationCriterion[];
  status?: 'NEW' | 'DRAFT' | 'SUBMITTED';
}

export interface EvaluationTableColumn {
  key: string;
  label: string;
  weight: number | null;
  criteriaByTemplate: Map<number, EvaluationCriterion>;
}

export function evaluationTableColumns(
  rows: readonly EvaluationTemplateCriteria[],
  { includeSubmittedCriteria = false }: { includeSubmittedCriteria?: boolean } = {},
): EvaluationTableColumn[] {
  const pendingRows = rows.filter(row => row.status !== 'SUBMITTED');
  // Lọc một đợt phải hiện đủ các cột điểm, kể cả hồ sơ đã gửi QHDN.
  // Khi xem tất cả đợt, bộ cũ khác các cột đang chấm được xem trong chi tiết.
  const applicableKeys = !includeSubmittedCriteria && pendingRows.length
    ? new Set(pendingRows.flatMap(row => row.criteria.map(criterion => criterion.key))) : null;
  const columns = new Map<string, { label: string; latestTemplateId: number; criteriaByTemplate: Map<number, EvaluationCriterion> }>();
  for (const row of rows) {
    if (row.templateId === null) continue;
    for (const criterion of row.criteria) {
      if (applicableKeys && !applicableKeys.has(criterion.key)) continue;
      let column = columns.get(criterion.key);
      if (!column) {
        column = { label: criterion.label, latestTemplateId: row.templateId, criteriaByTemplate: new Map() };
        columns.set(criterion.key, column);
      }
      if (row.templateId > column.latestTemplateId) {
        column.label = criterion.label;
        column.latestTemplateId = row.templateId;
      }
      column.criteriaByTemplate.set(row.templateId, criterion);
    }
  }
  // Một mã tiêu chí chỉ có một cột. Trọng số vẫn thuộc phiên bản của từng hồ sơ, kể cả bản đã chốt.
  return [...columns].map(([key, column]) => {
    const weights = new Set([...column.criteriaByTemplate.values()].map(criterion => criterion.weight));
    return { key, label: column.label, weight: weights.size === 1 ? weights.values().next().value! : null, criteriaByTemplate: column.criteriaByTemplate };
  });
}

export function parseEvaluationScore(value: string): number | null {
  if (!value.trim()) return null;
  const score = Number(value);
  return Number.isFinite(score) && score >= 0 && score <= 10
    && Math.abs(score * 100 - Math.round(score * 100)) < 1e-7 ? score : null;
}

export function evaluationAverage(scores: EvaluationScores): number | null {
  if (!scores.criteria.length) return null;
  let weightedTotal = 0;
  for (const field of scores.criteria) {
    const score = parseEvaluationScore(scores.scoreDetails[field.key] ?? '');
    if (score === null) return null;
    // Đổi điểm và trọng số sang số nguyên để giữ cách làm tròn đến hai chữ số.
    weightedTotal += Math.round(score * 100) * Math.round(field.weight * 100);
  }
  return Math.round(weightedTotal / 10000) / 100;
}

export function taskScoreSuggestion(completed: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round(Math.min(1, Math.max(0, completed / total)) * 1000) / 100;
}

export function applyEvaluationScore<T extends EvaluationScores>(row: T, column: string | null, value: string): T {
  const next = { ...row, scoreDetails: { ...row.scoreDetails } };
  for (const field of row.criteria) if (column === null || field.key === column) next.scoreDetails[field.key] = value;
  return next;
}
