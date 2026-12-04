import { geminiConfig, generateGeminiJson } from "../../../shared/gemini";
import { inputError } from "../../../shared/errors";
import { createHash } from "node:crypto";
import {
  CRITERIA,
  applicableGroups,
  MATCHING_RUBRIC_VERSION,
  MATCHING_INSTRUCTIONS,
  type Assessment,
} from "./matching-policy";
export {
  DEFAULT_WEIGHTS,
  CRITERIA,
  validateWeights,
  rankAssessments,
} from "./matching-policy";
export type { MatchingWeights, Assessment } from "./matching-policy";
const pending = new Map<string, Promise<Assessment[]>>();
const positionCache = new Map<
  string,
  { expires: number; assessment: Assessment }
>();
const POSITION_CACHE_MS = 30 * 60 * 1000;
export async function assessJobs(
  query: string,
  documents: string[],
  config: ReturnType<typeof geminiConfig>,
  scope: string,
  request: typeof fetch = fetch,
): Promise<Assessment[]> {
  if (
    !documents.length ||
    documents.length > 100 ||
    Buffer.byteLength(query) > 32000 ||
    documents.some((d) => Buffer.byteLength(d) > 100000)
  )
    throw inputError(
      "Matching hỗ trợ tối đa 100 vị trí và dữ liệu đã thu gọn.",
      422,
      "MATCHING_INPUT_TOO_LARGE",
    );
  const key = createHash("sha256")
    .update(
      JSON.stringify([
        scope,
        config.model,
        query,
        documents,
        MATCHING_RUBRIC_VERSION,
      ]),
    )
    .digest("hex");
  const documentKeys = documents.map((document) =>
    createHash("sha256")
      .update(
        JSON.stringify([
          scope,
          config.model,
          query,
          document,
          MATCHING_RUBRIC_VERSION,
        ]),
      )
      .digest("hex"),
  );
  const now = Date.now();
  for (const [k, v] of positionCache)
    if (v.expires <= now) positionCache.delete(k);
  const reused: Assessment[] = [];
  const missing = documents.flatMap((document, index) => {
    const saved = positionCache.get(documentKeys[index]);
    if (saved) {
      reused.push({ ...saved.assessment, index });
      return [];
    }
    return [{ index, document: JSON.parse(document) }];
  });
  if (!missing.length) return reused.sort((a, b) => a.index - b.index);
  if (pending.has(key)) return pending.get(key)!;
  const work = async () => {
    const profile = JSON.parse(query);
    if (!profile || typeof profile !== "object" || Array.isArray(profile))
      throw inputError("Hồ sơ matching không hợp lệ.", 422, "MATCHING_INVALID_PROFILE");
    const scoreSchema = {
      type: "object",
      additionalProperties: false,
      required: CRITERIA,
      properties: Object.fromEntries(
        CRITERIA.map((k) => [k, { type: "number", minimum: 0, maximum: 100 }]),
      ),
    };
    const reasonsSchema = {
      type: "object",
      additionalProperties: false,
      required: CRITERIA,
      properties: Object.fromEntries(
        CRITERIA.map((k) => [
          k,
          { type: "string", minLength: 1, maxLength: 400 },
        ]),
      ),
    };
    const schema = {
      type: "object",
      additionalProperties: false,
      required: ["results"],
      properties: {
        results: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["index", "criteriaScores", "criteriaReasons"],
            properties: {
              index: { type: "integer" },
              criteriaScores: scoreSchema,
              criteriaReasons: reasonsSchema,
            },
          },
        },
      },
    };
    const batches = Array.from(
      { length: Math.ceil(missing.length / 10) },
      (_, i) => missing.slice(i * 10, i * 10 + 10),
    );
    const all = await Promise.allSettled(
      batches.map(async (batch) => {
        const batchSchema = structuredClone(schema);
        Object.assign(batchSchema.properties.results, {
          minItems: batch.length,
          maxItems: batch.length,
        });
        Object.assign(batchSchema.properties.results.items.properties.index, {
          enum: batch.map((item) => item.index),
        });
        const result = await generateGeminiJson(
          MATCHING_INSTRUCTIONS,
          [{ text: JSON.stringify({ profile, positions: batch }) }],
          batchSchema,
          config,
          request,
        );
        if (
          !Array.isArray(result.results) ||
          result.results.length !== batch.length
        )
          throw inputError(
            "Gemini trả thiếu vị trí.",
            502,
            "MATCHING_INVALID_RESPONSE",
          );
        const seen = new Set<number>();
        const validated: Assessment[] = result.results.map((r: any) => {
          const source = batch.find((p) => p.index === r?.index);
          const applicableCriteria = applicableGroups(source?.document ?? {});
          if (
            !r ||
            typeof r !== "object" ||
            !Number.isInteger(r.index) ||
            !batch.some((p) => p.index === r.index) ||
            seen.has(r.index) ||
            CRITERIA.some(
              (k) =>
                applicableCriteria[k] &&
                (typeof r.criteriaScores?.[k] !== "number" ||
                  !Number.isFinite(r.criteriaScores[k]) ||
                  r.criteriaScores[k] < 0 ||
                  r.criteriaScores[k] > 100 ||
                  typeof r.criteriaReasons?.[k] !== "string" ||
                  !r.criteriaReasons[k].trim() ||
                  r.criteriaReasons[k].length > 600),
            )
          )
            throw inputError(
              "Gemini trả điểm hoặc căn cứ không hợp lệ.",
              502,
              "MATCHING_INVALID_RESPONSE",
            );
          seen.add(r.index);
          return {
            index: r.index,
            applicableCriteria,
            criteriaScores: Object.fromEntries(
              CRITERIA.map((k) => [
                k,
                applicableCriteria[k] ? r.criteriaScores[k] : 0,
              ]),
            ),
            criteriaReasons: Object.fromEntries(
              CRITERIA.map((k) => [
                k,
                applicableCriteria[k]
                  ? r.criteriaReasons[k].trim()
                  : "Doanh nghiệp không khai báo nhóm này; không đưa vào phép tính.",
              ]),
            ),
          } as Assessment;
        });
        for (const assessment of validated) {
          if (positionCache.size >= 5000)
            positionCache.delete(positionCache.keys().next().value!);
          positionCache.set(documentKeys[assessment.index], {
            expires: Date.now() + POSITION_CACHE_MS,
            assessment,
          });
        }
        return validated;
      }),
    );
    const items = [
      ...reused,
      ...all.flatMap((outcome) =>
        outcome.status === "fulfilled" ? outcome.value : [],
      ),
    ].sort((a, b) => a.index - b.index);
    if (!items.length) {
      const failure = all.find((outcome) => outcome.status === "rejected");
      throw failure?.status === "rejected"
        ? failure.reason
        : inputError(
            "Chưa có kết quả đánh giá.",
            502,
            "MATCHING_INVALID_RESPONSE",
          );
    }
    return items;
  };
  const promise = work();
  pending.set(key, promise);
  try {
    return await promise;
  } finally {
    pending.delete(key);
  }
}
