const { test } = require('node:test');
const assert = require('node:assert/strict');
const { geminiFailureReason } = require('../src/shared/gemini-diagnostics.ts');
const { generateGeminiJson } = require('../src/shared/gemini.ts');
const { extractCvWithGemini } = require('../src/modules/student-portal/cv/gemini-cv.provider.ts');
const { logger } = require('../src/config/logger.ts');

test('distinguishes location, billing, schema and PDF rejection', async () => {
  for (const [message, reason] of [
    ['User location is not supported for the API use.', 'LOCATION_UNSUPPORTED'],
    ['Please enable billing on your project.', 'BILLING_REQUIRED'],
    ['Invalid response_json_schema', 'SCHEMA_REJECTED'],
    ['The document has no pages. PDF is invalid.', 'DOCUMENT_REJECTED'],
  ]) {
    assert.equal(await geminiFailureReason(Response.json({ error: { message } })), reason);
  }
});

test('malformed and oversized errors remain bounded and safe', async () => {
  assert.equal(await geminiFailureReason(new Response('<html>bad gateway</html>')), 'UNKNOWN');
  let cancelled = false;
  const response = new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(65537)); },
    cancel() { cancelled = true; },
  }));
  assert.equal(await geminiFailureReason(response), 'UNKNOWN');
  assert.equal(cancelled, true);
});

test('CV failures preserve upstream HTTP status without logging secrets or document text', async () => {
  const logs = [];
  const original = logger.error;
  logger.error = (...args) => logs.push(args);
  try {
    const config = { apiKey: 'secret-test-key', model: 'gemini-test' };
    const request = async () => Response.json({ error: { status: 'INVALID_ARGUMENT', message: 'private CV content secret-test-key' } }, { status: 400 });
    await assert.rejects(extractCvWithGemini(Buffer.from('%PDF-test'), config, request), error => {
      assert.equal(error.code, 'GEMINI_REQUEST_REJECTED');
      assert.equal(error.httpStatus, 400);
      return true;
    });
    assert.equal(logs[0][1].reason, 'INVALID_ARGUMENT');
    assert.doesNotMatch(JSON.stringify(logs), /private CV content|secret-test-key/);
  } finally {
    logger.error = original;
  }
});

test('successful JSON generation remains unchanged', async () => {
  const result = await generateGeminiJson('test', [], {}, { apiKey: 'test', model: 'gemini-test' }, async () => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"ok":true}' }] } }] }));
  assert.deepEqual(result, { ok: true });
});
