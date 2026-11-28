const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('../../backend/node_modules/typescript');

function fixture() {
  let now = 1_000;
  const entries = { ojt_auth_token: 'current-session' };
  const localStorage = Object.assign(Object.create({
    getItem: key => entries[key] ?? null,
    setItem(key, value) { entries[key] = value; Object.defineProperty(this, key, { enumerable: true, configurable: true }); },
    removeItem(key) { delete entries[key]; delete this[key]; },
  }), {});
  const exports = {};
  const path = resolve(__dirname, '../src/utils/shared/readCache.ts');
  const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, { exports, localStorage, AbortController, DOMException, Date: { now: () => now } });
  return {
    cache: exports.createReadCache('test:'),
    advance: delta => { now += delta; },
    changeSession: () => { entries.ojt_auth_token = 'next-session'; },
  };
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('a read started before a write cannot repopulate or display the old record', async () => {
  const { cache } = fixture();
  const old = deferred();
  let calls = 0;
  const load = async () => ++calls === 1 ? old.promise : 'saved';
  const waiting = cache.read('record', load);
  await Promise.resolve();
  cache.invalidate();
  assert.equal(await cache.read('record', load), 'saved');
  old.resolve('old');
  assert.equal(await waiting, 'saved');
  assert.equal(await cache.read('record', load), 'saved');
  assert.equal(calls, 2);
});

test('a stale refresh is shared and stops publishing after a session change', async () => {
  const { cache, advance, changeSession } = fixture();
  const refresh = deferred();
  const previous = [];
  let calls = 0;
  const load = async () => ++calls === 1 ? 'cached' : refresh.promise;
  const read = () => cache.read('record', load, undefined, 100, value => previous.push(value));
  assert.equal(await read(), 'cached');
  advance(110);
  assert.deepEqual(await Promise.all([read(), read()]), ['cached', 'cached']);
  changeSession();
  refresh.resolve('old session');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(previous, []);
  assert.equal(await cache.read('record', async () => 'new session'), 'new session');
  assert.equal(calls, 2);
});

test('cancelling one consumer keeps the other reader and the shared request active', async () => {
  const { cache } = fixture();
  const consumer = new AbortController();
  const result = deferred();
  let requestSignal;
  const load = signal => { requestSignal = signal; return result.promise; };
  const discarded = cache.read('record', load, consumer.signal);
  const retained = cache.read('record', load);
  await Promise.resolve();
  consumer.abort();
  await assert.rejects(discarded, { name: 'AbortError' });
  assert.equal(requestSignal.aborted, false);
  result.resolve('record');
  assert.equal(await retained, 'record');
});

test('cache expiry waits for the server and a failed refresh remains retryable', async () => {
  const { cache, advance } = fixture();
  const ttl = 100;
  assert.equal(await cache.read('record', async () => 'cached', undefined, ttl), 'cached');
  advance(210);
  await assert.rejects(cache.read('record', async () => { throw new Error('timeout'); }, undefined, ttl), /timeout/);
  assert.equal(await cache.read('record', async () => 'updated', undefined, ttl), 'updated');
});
