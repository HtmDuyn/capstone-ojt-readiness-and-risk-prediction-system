import { logger } from "../config/logger";
import { processJobExtraction } from "../modules/recruitment/job-extraction/job-extraction.service";

export function startRecruitmentExtractionWorker() {
  if (process.env.OJT_GEMINI_ENABLED !== "true") return () => {};
  let busy = false,
    stopped = false;
  let retryProviderAt = 0;
  const tick = async () => {
    if (busy || stopped || Date.now() < retryProviderAt) return;
    busy = true;
    try {
      const result = await processJobExtraction();
      if (result?.errorCode) {
        const configurationError = [
          "JOB_BILLING_REQUIRED",
          "JOB_AUTH_FAILED",
          "JOB_MODEL_NOT_FOUND",
          "JOB_SCHEMA_REJECTED",
          "GEMINI_REQUEST_REJECTED",
        ].includes(result.errorCode);
        const retryAfterSeconds = configurationError ? 15 * 60 : 30;
        retryProviderAt = Date.now() + retryAfterSeconds * 1000;
        logger.error(
          "Recruitment extraction failed.",
          { postId: result.postId, code: result.errorCode, retryAfterSeconds },
          result.errorCode === "JOB_BILLING_REQUIRED"
            ? "Gemini API requires credits. Check billing for the configured API key; automatic retry in 15 minutes."
            : "Check provider configuration and request schema.",
        );
      }
    } catch (error: any) {
      // Never log provider bodies, recruitment content or API keys.
      logger.error("Recruitment extraction worker failed.", {
        code: String(error.errorCode ?? error.code ?? "JOB_WORKER_FAILED")
          .replace(/[^A-Za-z0-9_]/g, "")
          .slice(0, 80),
      });
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => void tick(), 15000);
  timer.unref();
  void tick();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
