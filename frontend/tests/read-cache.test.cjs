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
function loadUtility(file, globals={}) {
 const exports={};
 const {outputText}=ts.transpileModule(readFileSync(resolve(__dirname,'../src/utils/shared/'+file),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
 });
 vm.runInNewContext(outputText,{exports,AbortController,DOMException,setTimeout,clearTimeout,...globals});
 return exports;
}

test('stale paginated refreshes use at most two background loaders and foreground reads can bypass the queue',async()=>{
 const {cache,advance}=fixture();
 for(const key of ['a','b','c'])await cache.read(key,async()=>key,undefined,100);
 advance(110);
 const jobs=new Map(),calls=[];
 for(const key of ['a','b','c'])await cache.read(key,()=>{calls.push(key);const job=deferred();jobs.set(key,job);return job.promise;},undefined,100);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,2);
 advance(110);
 const foreground=cache.read('c',async()=>{throw Error('Must reuse queued refresh');},undefined,100);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,3);
 jobs.get('c').resolve('current');assert.equal(await foreground,'current');
 jobs.get('a').resolve('a');jobs.get('b').resolve('b');
});

test('UI refresh callback failures do not turn a successful server read into an error',async()=>{
 const {cache,advance}=fixture();await cache.read('a',async()=>'old',undefined,100);
 advance(110);const job=deferred();
 await cache.read('a',()=>job.promise,undefined,100,()=>{throw Error('UI listener');});
 advance(110);const waiting=cache.read('a',async()=>'unused',undefined,100);
 job.resolve('saved');assert.equal(await waiting,'saved');
});

test('a pre-write shared read failure retries the read after invalidation',async()=>{
 const storage={getItem:()=> 'token'};
 const {sharedRead,clearSharedReads}=loadUtility('sharedRead.ts',{localStorage:storage});
 let reject,calls=0;const old=new Promise((_,fail)=>{reject=fail;});
 const waiting=sharedRead('record',()=>++calls===1?old:Promise.resolve('saved'));
 await Promise.resolve();clearSharedReads();reject(Error('old timeout'));
 assert.equal(await waiting,'saved');assert.equal(calls,2);
});

test('pending summary polling only requests missing IDs and stops within its budget',async()=>{
 const {pollPendingRead}=loadUtility('pollPendingRead.ts');let now=0;const calls=[];
 const result=await pollPendingRead([1,2],async ids=>{
  calls.push([...ids]);return calls.length===1?{items:[{studentId:1}],pendingIds:[2]}:{items:[],pendingIds:[2]};
 },undefined,{budgetMs:3,delayMs:1,now:()=>now,wait:async ms=>{now+=ms;}});
 assert.deepEqual(calls,[[1,2],[2],[2]]);assert.equal(result.items.length,1);assert.deepEqual([...result.pendingIds],[2]);
});

test('pending summary polling stops when the screen cancels',async()=>{
 const {pollPendingRead}=loadUtility('pollPendingRead.ts');const controller=new AbortController();let calls=0;
 await assert.rejects(pollPendingRead([1],async()=>{calls++;return {items:[],pendingIds:[1]};},controller.signal,{
  now:()=>0,wait:async()=>controller.abort(),
 }),{name:'AbortError'});assert.equal(calls,1);
});
test('record writes distinguish previews, stale preconditions and session ownership',()=>{
 let invalidations=0;
 const invalidate=()=>{invalidations++;};
 const require=()=>({invalidateAdminCache:invalidate,invalidateEducationReadCache:invalidate,invalidateEnterpriseReadCache:invalidate,
  invalidateQhdnReadCache:invalidate,invalidateStudentReadCache:invalidate,studentSnapshots:{invalidate},clearSharedReads:invalidate});
 const utility=loadUtility('recordReadCache.ts',{require,localStorage:{getItem:()=> 'new-session'}});
 assert.equal(utility.isRecordWrite('POST','https://example.test/api/admin/dashboard?x=1'),false);
 assert.equal(utility.isRecordWrite('PATCH','/students/1'),true);
 assert.equal(utility.needsReadRefresh(409),true);assert.equal(utility.needsReadRefresh(412),true);assert.equal(utility.needsReadRefresh(400),false);
 utility.invalidateRecordReads('old-session');assert.equal(invalidations,0);
 utility.invalidateRecordReads('new-session');assert.equal(invalidations,7);
});

test('fetch record writes accept 204 without treating a successful delete as a failure',async()=>{
 const exports={};let invalidations=0;
 const source=readFileSync(resolve(__dirname,'../src/services/apiService.ts'),'utf8').replaceAll('import.meta.env','({ DEV: true })');
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=name=>name==='axios'?{default:{create:()=>({interceptors:{request:{use(){}},response:{use(){}}}})}}
  : name.includes('recordReadCache')?{isRecordWrite:()=>true,needsReadRefresh:()=>false,invalidateRecordReads:()=>invalidations++}
  : name.includes('friendlyError')?{friendlyErrorMessage:()=> 'error'}:{expireBearerSession(){},expireSession(){}};
 vm.runInNewContext(output,{exports,require,localStorage:{getItem:()=> 'session'},Headers,FormData,DOMException,AbortSignal,
  fetch:async()=>new Response(null,{status:204})});
 assert.equal(await exports.apiRequest('/records/1',{method:'DELETE'}),undefined);assert.equal(invalidations,1);
});
