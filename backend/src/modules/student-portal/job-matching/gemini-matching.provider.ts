import { createHash } from 'node:crypto';
import { geminiConfig, generateGeminiJson } from '../../../shared/gemini';
import { inputError } from '../../../shared/errors';
import { CRITERIA, applicableGroups, MATCHING_RUBRIC_VERSION, MATCHING_INSTRUCTIONS, type Assessment } from './matching-policy';
import type { AssessmentStore, CacheEntry } from './assessment-cache';
export { DEFAULT_WEIGHTS, CRITERIA, validateWeights, rankAssessments } from './matching-policy';
export type { MatchingWeights, Assessment } from './matching-policy';

type Config = ReturnType<typeof geminiConfig>;
const pending = new Map<string, Promise<Assessment[]>>();
const positionCache = new Map<string, { expires: number; assessment: Assessment }>();
const POSITION_CACHE_MS = 30 * 60 * 1000;
const absentReason = 'Doanh nghiệp không khai báo nhóm này; không đưa vào phép tính.';
const keyFor = (query: string, document: string, config: Config, scope: string) => createHash('sha256')
  .update(JSON.stringify([scope, config.model, query, document, MATCHING_RUBRIC_VERSION])).digest('hex');
function remember(entry: CacheEntry) {
  if (positionCache.size >= 5000) positionCache.delete(positionCache.keys().next().value!);
  positionCache.set(entry.key, { expires: Date.now() + POSITION_CACHE_MS, assessment: entry.assessment });
}
function validAssessment(value: Assessment): boolean {
  return !!value && CRITERIA.every(k => typeof value.criteriaScores?.[k] === 'number' &&
    Number.isFinite(value.criteriaScores[k]) && value.criteriaScores[k] >= 0 && value.criteriaScores[k] <= 100 &&
    typeof value.applicableCriteria?.[k] === 'boolean' &&
    (!value.reasonsReady || (typeof value.criteriaReasons?.[k] === 'string' && !!value.criteriaReasons[k].trim())));
}
async function load(keys: string[], store?: AssessmentStore) {
  const now = Date.now();
  for (const [key, entry] of positionCache) if (entry.expires <= now) positionCache.delete(key);
  const missing = [...new Set(keys.filter(key => !positionCache.has(key)))];
  if (store && missing.length) for (const entry of await store.load(missing))
    if (missing.includes(entry.key) && validAssessment(entry.assessment)) remember(entry);
}
async function save(entries: CacheEntry[], store?: AssessmentStore) {
  // Persist first: changing weights can reuse these scores after a restart.
  if (store) await store.save(entries);
  for (const entry of entries) remember(entry);
}
function profileOf(query: string) {
  let profile: unknown;
  try { profile = JSON.parse(query); } catch { /* handled below */ }
  if (!profile || typeof profile !== 'object' || Array.isArray(profile))
    throw inputError('Hồ sơ matching không hợp lệ.', 422, 'MATCHING_INVALID_PROFILE');
  return profile;
}
const scoreSchema = {
  type: 'object', additionalProperties: false, required: CRITERIA,
  properties: Object.fromEntries(CRITERIA.map(k => [k, { type: 'number', minimum: 0, maximum: 100 }])),
};
const reasonsSchema = {
  type: 'object', additionalProperties: false, required: CRITERIA,
  properties: Object.fromEntries(CRITERIA.map(k => [k, { type: 'string', minLength: 1, maxLength: 400 }])),
};
function resultSchema(indexes: number[], field: 'criteriaScores' | 'criteriaReasons') {
  return {
    type: 'object', additionalProperties: false, required: ['results'], properties: {
      results: { type: 'array', minItems: indexes.length, maxItems: indexes.length, items: {
        type: 'object', additionalProperties: false, required: ['index', field], properties: {
          index: { type: 'integer', enum: indexes }, [field]: field === 'criteriaScores' ? scoreSchema : reasonsSchema,
        },
      } },
    },
  };
}
function assertResults(result: any, indexes: number[]) {
  if (!Array.isArray(result?.results) || result.results.length !== indexes.length ||
    new Set(result.results.map((r: any) => r?.index)).size !== indexes.length ||
    result.results.some((r: any) => !Number.isInteger(r?.index) || !indexes.includes(r.index)))
    throw inputError('Gemini trả thiếu hoặc sai vị trí.', 502, 'MATCHING_INVALID_RESPONSE');
}

export async function assessJobs(query: string, documents: string[], config: Config, scope: string,
  request: typeof fetch = fetch, store?: AssessmentStore, onUncached?: () => void): Promise<Assessment[]> {
  if (!documents.length || documents.length > 100 || Buffer.byteLength(query) > 32000 || documents.some(d => Buffer.byteLength(d) > 100000))
    throw inputError('Matching hỗ trợ tối đa 100 vị trí và dữ liệu đã thu gọn.', 422, 'MATCHING_INPUT_TOO_LARGE');
  const profile = profileOf(query);
  const keys = documents.map(d => keyFor(query, d, config, scope));
  await load(keys, store);
  const reused: Assessment[] = [];
  const missing = documents.flatMap((document, index) => {
    const cached = positionCache.get(keys[index]);
    if (cached) { reused.push({ ...cached.assessment, index }); return []; }
    return [{ index, document: JSON.parse(document) }];
  });
  if (!missing.length) return reused.sort((a, b) => a.index - b.index);
  onUncached?.();
  const pendingKey = 'score:' + createHash('sha256').update(JSON.stringify(keys)).digest('hex');
  if (pending.has(pendingKey)) return pending.get(pendingKey)!;
  const work = async () => {
    const batches = Array.from({ length: Math.ceil(missing.length / 10) }, (_, i) => missing.slice(i * 10, i * 10 + 10));
    const results = await Promise.allSettled(batches.map(async batch => {
      const indexes = batch.map(p => p.index);
      const result = await generateGeminiJson(MATCHING_INSTRUCTIONS +
        '\nSCORING STAGE: Return ONLY index and criteriaScores for every supplied position. Do not generate written explanations, criteriaReasons or a summary. Evidence and reasoning rules above guide the scores internally.',
      [{ text: JSON.stringify({ profile, positions: batch }) }], resultSchema(indexes, 'criteriaScores'), config, request);
      assertResults(result, indexes);
      const assessments: Assessment[] = result.results.map((r: any) => {
        const applicableCriteria = applicableGroups(batch.find(p => p.index === r.index)!.document);
        if (CRITERIA.some(k => applicableCriteria[k] && (typeof r.criteriaScores?.[k] !== 'number' ||
          !Number.isFinite(r.criteriaScores[k]) || r.criteriaScores[k] < 0 || r.criteriaScores[k] > 100)))
          throw inputError('Gemini trả điểm không hợp lệ.', 502, 'MATCHING_INVALID_RESPONSE');
        return { index: r.index, applicableCriteria, reasonsReady: false,
          criteriaScores: Object.fromEntries(CRITERIA.map(k => [k, applicableCriteria[k] ? r.criteriaScores[k] : 0])),
          criteriaReasons: Object.fromEntries(CRITERIA.map(k => [k, applicableCriteria[k] ? '' : absentReason])),
        } as Assessment;
      });
      await save(assessments.map(assessment => ({ key: keys[assessment.index], assessment })), store);
      return assessments;
    }));
    const items = [...reused, ...results.flatMap(r => r.status === 'fulfilled' ? r.value : [])].sort((a, b) => a.index - b.index);
    if (!items.length) {
      const failed = results.find(r => r.status === 'rejected');
      throw failed?.status === 'rejected' ? failed.reason : inputError('Chưa có kết quả đánh giá.', 502, 'MATCHING_INVALID_RESPONSE');
    }
    return items;
  };
  const promise = work(); pending.set(pendingKey, promise);
  try { return await promise; } finally { pending.delete(pendingKey); }
}

/** Explain at most five already-ranked positions. Explanations never change scores. */
export async function explainJobs(query: string, documents: string[], top: Assessment[], config: Config, scope: string,
  request: typeof fetch = fetch, store?: AssessmentStore, onUncached?: () => void): Promise<Assessment[]> {
  if (top.length > 5) throw inputError('Chỉ diễn giải tối đa 5 vị trí.', 422, 'MATCHING_EXPLANATION_LIMIT');
  if (!top.length) return [];
  const profile = profileOf(query);
  const keys = top.map(item => keyFor(query, documents[item.index], config, scope));
  await load(keys, store);
  const reused: Assessment[] = [], missing: Assessment[] = [];
  top.forEach((item, i) => {
    const cached = positionCache.get(keys[i])?.assessment;
    if (cached?.reasonsReady && CRITERIA.every(k => cached.criteriaScores[k] === item.criteriaScores[k]))
      reused.push({ ...item, criteriaReasons: cached.criteriaReasons, reasonsReady: true });
    else missing.push(item);
  });
  if (!missing.length) return top.map(item => reused.find(r => r.index === item.index)!);
  onUncached?.();
  const pendingKey = 'explain:' + createHash('sha256').update(JSON.stringify(missing.map(item => [keyFor(query, documents[item.index], config, scope), item.criteriaScores, item.index]))).digest('hex');
  const work = async () => {
    const indexes = missing.map(item => item.index);
    const result = await generateGeminiJson(MATCHING_INSTRUCTIONS +
      '\nEXPLANATION STAGE: The backend already selected these top positions and fixed criteriaScores. Return ONLY index and criteriaReasons for the supplied positions. Explain the GIVEN scores using profile facts and requirements; never rescore, alter weights or rank. Keep each explanation to one concise Vietnamese sentence (maximum 400 characters).',
    [{ text: JSON.stringify({ profile, positions: missing.map(item => ({ index: item.index,
      document: JSON.parse(documents[item.index]), criteriaScores: item.criteriaScores })) }) }],
    resultSchema(indexes, 'criteriaReasons'), config, request);
    assertResults(result, indexes);
    const explained = missing.map(item => {
      const r = result.results.find((r: any) => r.index === item.index);
      if (CRITERIA.some(k => item.applicableCriteria[k] && (typeof r.criteriaReasons?.[k] !== 'string' ||
        !r.criteriaReasons[k].trim() || r.criteriaReasons[k].length > 600)))
        throw inputError('Gemini trả diễn giải không hợp lệ.', 502, 'MATCHING_INVALID_RESPONSE');
      return { ...item, reasonsReady: true, criteriaReasons: Object.fromEntries(CRITERIA.map(k =>
        [k, item.applicableCriteria[k] ? r.criteriaReasons[k].trim() : absentReason])) } as Assessment;
    });
    await save(explained.map(assessment => ({ key: keyFor(query, documents[assessment.index], config, scope), assessment })), store);
    return explained;
  };
  let promise = pending.get(pendingKey);
  if (!promise) { promise = work(); pending.set(pendingKey, promise); }
  try {
    const explained = await promise;
    return top.map(item => reused.find(r => r.index === item.index) ?? { ...item,
      criteriaReasons: explained.find(r => r.index === item.index)!.criteriaReasons, reasonsReady: true });
  } finally { if (pending.get(pendingKey) === promise) pending.delete(pendingKey); }
}
