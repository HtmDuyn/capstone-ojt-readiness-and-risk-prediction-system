export const AI_MAINTENANCE_MESSAGE = 'Dịch vụ này tạm dừng cung cấp để bảo trì.';

export function isAiMaintenance(code: unknown): boolean {
  return typeof code === 'string' && /^(?:CV|JOB|RERANK)_(?:BILLING_REQUIRED|AUTH_FAILED|MODEL_NOT_FOUND|SCHEMA_REJECTED|AI_DISABLED|AI_NOT_CONFIGURED|DISABLED|NOT_CONFIGURED|PROVIDER_UNAVAILABLE)$/.test(code);
}
