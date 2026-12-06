// Provider messages may echo document content. Log only known classifications,
// never the raw body, API key, prompt, or PDF.
export async function geminiFailureReason(response: Response): Promise<string> {
  try {
    const reader = response.body?.getReader();
    if (!reader) return 'UNKNOWN';
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > 65536) return 'UNKNOWN';
        chunks.push(part.value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    const error = JSON.parse(Buffer.concat(chunks).toString('utf8')).error;
    const message = typeof error?.message === 'string' ? error.message : '';
    if (/user location is not supported|location.*not supported|unsupported.*region/i.test(message)) return 'LOCATION_UNSUPPORTED';
    if (/billing|free tier.*(?:not available|unavailable)|paid plan/i.test(message)) return 'BILLING_REQUIRED';
    if (/API key not valid|API_KEY_INVALID|API_KEY_EXPIRED/i.test(message)) return 'INVALID_API_KEY';
    if (/response.?json.?schema|response.?schema|generation_config.*schema/i.test(message)) return 'SCHEMA_REJECTED';
    if (/pdf|document.*(?:invalid|unsupported|page|empty)|no pages/i.test(message)) return 'DOCUMENT_REJECTED';
    if (error?.status === 'INVALID_ARGUMENT') return 'INVALID_ARGUMENT';
    if (error?.status === 'FAILED_PRECONDITION') return 'FAILED_PRECONDITION';
    if (error?.status === 'PERMISSION_DENIED') return 'PERMISSION_DENIED';
    return 'UNKNOWN';
  } catch {
    return 'UNKNOWN';
  }
}
