import { inputError } from "./errors";
import { logger } from "../config/logger";
import { geminiFailureReason } from "./gemini-diagnostics";
export function geminiConfig() {
  const { enabled, apiKey, model } = readGeminiSettings();
  if (!enabled || !apiKey || !model)
    throw inputError(
      "Chưa cấu hình Gemini ở backend.",
      503,
      "GEMINI_NOT_CONFIGURED",
    );
  return { apiKey, model };
}

const GEMINI_TIMEOUT_MS = 60_000;

function readGeminiSettings() {
  const enabled = process.env.OJT_GEMINI_ENABLED === "true";
  const apiKey = process.env.GEMINI_API_KEY?.trim() || null;
  const model = process.env.GEMINI_MODEL?.trim() || "";
  return { enabled, apiKey, model: /^gemini-[a-zA-Z0-9._-]+$/.test(model) ? model : null };
}

export function geminiConfigurationSummary() {
  const { enabled, apiKey, model } = readGeminiSettings();
  return {
    enabled,
    model,
    apiKeyConfigured: apiKey !== null,
    timeoutSeconds: GEMINI_TIMEOUT_MS / 1000,
  };
}

export async function generateGeminiJson(
  system: string,
  parts: unknown[],
  schema: unknown,
  config = geminiConfig(),
  request: typeof fetch = fetch,
): Promise<any> {
  try {
    const deadline = AbortSignal.timeout(GEMINI_TIMEOUT_MS);
    let response!: Response;
    for (let attempt = 0; attempt < 2; attempt++) {
      response = await request(
        "https://generativelanguage.googleapis.com/v1beta/models/" +
          config.model +
          ":generateContent",
        {
          method: "POST",
          redirect: "error",
          signal: deadline,
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature: 0,
              responseMimeType: "application/json",
              responseJsonSchema: schema,
              maxOutputTokens: 16384,
            },
          }),
        },
      );
      if (![502, 503, 504].includes(response.status) || attempt === 1) break;
      await response.body?.cancel();
    }
    if (!response.ok) {
      const reason = await geminiFailureReason(response);
      logger.error('[gemini.request.failed]', {
        model: config.model,
        httpStatus: response.status,
        reason,
      });
      throw Object.assign(inputError(
        "Gemini từ chối yêu cầu (HTTP " + response.status + ").",
        502,
        response.status === 429
          ? "GEMINI_RATE_LIMITED"
          : [400, 401, 403].includes(response.status)
            ? "GEMINI_REQUEST_REJECTED"
            : "GEMINI_PROVIDER_FAILED",
      ), { httpStatus: response.status });
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 1024 * 1024) {
        await reader.cancel();
        throw new Error();
      }
      chunks.push(part.value);
    }
    const candidate = JSON.parse(Buffer.concat(chunks).toString("utf8"))
      .candidates?.[0];
    if (candidate?.finishReason !== "STOP")
      throw inputError(
        "Gemini chưa hoàn thành phản hồi.",
        502,
        "GEMINI_INCOMPLETE_RESPONSE",
      );
    return JSON.parse(
      candidate.content.parts
        .filter((p: any) => !p.thought)
        .map((p: any) => p.text ?? "")
        .join(""),
    );
  } catch (error: any) {
    if (error.statusCode) throw error;
    throw inputError(
      "Không nhận được dữ liệu JSON hợp lệ từ Gemini.",
      502,
      ["TimeoutError", "AbortError"].includes(error?.name)
        ? "GEMINI_TIMEOUT"
        : "GEMINI_INVALID_RESPONSE",
    );
  }
}
