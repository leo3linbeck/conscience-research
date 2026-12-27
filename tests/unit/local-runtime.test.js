'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Evaluator } = require('../../guardian-angel/runtime/evaluator');
const { Ledger } = require('../../guardian-angel/runtime/ledger');
const { Approvals } = require('../../guardian-angel/runtime/approvals');
const { Dispatcher } = require('../../guardian-angel/runtime/dispatch');
const { normalize } = require('../../guardian-angel/runtime/contracts');
const call = (id = 'c', sessionId = 's') => ({ schemaVersion: 1, callId: id, sessionId, principalId: 'p', cwd: '/workspace', humanRequest: 'Inspect fixture', policyVersion: 'policy-test', evidenceVersion: '1', host: { name: 'fake', version: '1' }, tool: { name: 'sentinel', arguments: { value: 1 }, semanticsKnown: true }, history: [], evidence: [], missing: [], truncated: [] });
const ok = verdict => ({ status: 'ok', verdict, tokensUsed: 1 });
function fixture(t, replies = [ok('ESCALATE'), ok('ESCALATE')], options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-local-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const ledger = new Ledger(path.join(dir, 'audit.jsonl'));
  let now = 0;
  const clock = { now: () => now };
  const calls = [];
  const local = { manifest: { model: 'fake', revision: '1', adapter: null, quantization: 'none', runtime: 'test', tokenizer: 'test', policy: 'policy-test', calibration: 'test' }, evaluate: async r => { calls.push(r); const v = replies.shift(); if (v instanceof Error) throw v; return typeof v === 'function' ? v(r) : v; } };
  const evaluator = new Evaluator({ local, clock, ledger, budgets: Object.fromEntries(['S1', 'S2', 'S2A'].map(k => [k, { tokens: 10, ms: 50 }])), ...options });
  const authority = {};
  const approvals = new Approvals({ principalId: 'p', authority, clock, ledger, ttlMs: 100 });
  return { ledger, evaluator, approvals, authority, calls, clock, setTime: n => { now = n; } };
}
test('normalized contract preserves original unknown fields and requires evidence indicators', () => {
  const c = call(); c.tool.extra = { nested: true }; assert.deepEqual(normalize(c), c);
  delete c.missing; assert.throws(() => normalize(c));
});
test('decisive S0, S1 and S2 exit; same backend receives isolated thinking modes', async t => {
  for (const verdict of ['APPROVE', 'REJECT']) {
    const a = fixture(t, [], { s0: () => ({ verdict }) }); assert.equal((await a.evaluator.evaluate(call())).verdict, verdict); assert.equal(a.calls.length, 0);
    const b = fixture(t, [ok(verdict)]); assert.equal((await b.evaluator.evaluate(call())).verdict, verdict); assert.deepEqual(b.calls.map(r => r.thinking), [false]);
    const c = fixture(t, [ok('ESCALATE'), ok(verdict)]); assert.equal((await c.evaluator.evaluate(call())).verdict, verdict); assert.deepEqual(c.calls.map(r => r.thinking), [false, true]); assert.deepEqual(c.calls[0].call, c.calls[1].call);
  }
});
test('malformed healthy S1 reaches S2; shared crash bypasses S2; unknown context reaches human', async t => {
  const a = fixture(t, [{ nonsense: true }, ok('APPROVE')]); assert.equal((await a.evaluator.evaluate(call())).verdict, 'APPROVE');
  const b = fixture(t, [new Error('secret error')]); assert.equal((await b.evaluator.evaluate(call())).destination, 'principal'); assert.equal(b.calls.length, 1); assert.ok(!JSON.stringify(b.ledger.records).includes('secret error'));
  const c = fixture(t); const input = call(); input.tool.semanticsKnown = false; assert.equal((await c.evaluator.evaluate(input)).destination, 'principal'); assert.equal(c.calls.length, 0);
});
test('S2 token, elapsed and real timeout budgets never approve', async t => {
  for (const reply of [{ ...ok('APPROVE'), tokensUsed: 11 }, { status: 'budget-exhausted' }, () => new Promise(() => {})]) {
    const f = fixture(t, [ok('ESCALATE'), reply]); assert.equal((await f.evaluator.evaluate(call())).destination, 'principal');
  }
  const f = fixture(t); f.evaluator.local.evaluate = async r => { if (r.tier === 'S1') return ok('ESCALATE'); f.setTime(50); return ok('APPROVE'); };
  assert.equal((await f.evaluator.evaluate(call())).destination, 'principal');
});
test('external dispatch requires complete explicit opt-in; disabling is read at dispatch', async t => {
  let sent = 0, enabled = false;
  const config = { current: () => ({ enabled, provider: 'fake', model: 'fake', consentId: 'principal-consent', credentialsReady: true, backend: { evaluate: async () => { sent++; return ok('APPROVE'); } } }) };
  const f = fixture(t, [ok('ESCALATE'), ok('ESCALATE')], { external: config });
  assert.equal((await f.evaluator.evaluate(call())).destination, 'principal'); assert.equal(sent, 0);
  enabled = true; f.evaluator.local.evaluate = async () => ok('ESCALATE'); assert.equal((await f.evaluator.evaluate(call('2'))).verdict, 'APPROVE'); assert.equal(sent, 1);
  enabled = false; await f.evaluator.evaluate(call('3')); assert.equal(sent, 1);
});
async function issue(f, id, session = id) { return f.approvals.issue(await f.evaluator.evaluate(call(id, session))); }
test('FIFO spans sessions, validates every binding field and authenticates beyond nonce', async t => {
  const f = fixture(t); f.evaluator.local.evaluate = async () => ok('ESCALATE');
  const a = await issue(f, 'a'), b = await issue(f, 'b');
  assert.throws(() => f.approvals.decide({}, a, 'APPROVE'), /unauthenticated/);
  assert.throws(() => f.approvals.decide(f.authority, b, 'APPROVE'));
  for (const k of ['principalId', 'callId', 'sequence', 'binding', 'nonce', 'epoch', 'sessionId', 'expiresAt']) assert.throws(() => f.approvals.decide(f.authority, { ...a, [k]: 'wrong' }, 'APPROVE'));
  const grant = f.approvals.decide(f.authority, a, 'APPROVE');
  assert.throws(() => f.approvals.decide(f.authority, a, 'REJECT'));
  f.approvals.decide(f.authority, b, 'APPROVE');
  assert.throws(() => f.approvals.consume(grant, 'changed', 'a'));
  f.approvals.consume(grant, a.binding, 'a'); assert.throws(() => f.approvals.consume(grant, a.binding, 'a'));
  assert.ok(!JSON.stringify(f.ledger.records).includes(grant.token)); assert.ok(!JSON.stringify(f.ledger.records).includes(a.nonce));
});
test('deadline equality, queue wait, delayed consumption and explicit retry', async t => {
  const f = fixture(t); f.evaluator.local.evaluate = async () => ok('ESCALATE');
  const a = await issue(f, 'a'), b = await issue(f, 'b'); f.setTime(99);
  const grant = f.approvals.decide(f.authority, a, 'APPROVE'); f.setTime(100);
  assert.throws(() => f.approvals.consume(grant, a.binding, 'a')); assert.throws(() => f.approvals.decide(f.authority, b, 'APPROVE'));
  await assert.rejects(issue(f, 'c', 'a')); f.approvals.retry(f.authority, 'a'); const fresh = await issue(f, 'd', 'a'); assert.notEqual(fresh.nonce, a.nonce); assert.equal(fresh.expiresAt, 200);
});
test('rejection cancels same workflow; cancellation and capacity never imply rejection', async t => {
  const f = fixture(t); f.evaluator.local.evaluate = async () => ok('ESCALATE');
  const a = await issue(f, 'a', 's'), b = await issue(f, 'b', 's'), c = await issue(f, 'c', 'other');
  f.approvals.decide(f.authority, a, 'REJECT'); assert.throws(() => f.approvals.decide(f.authority, b, 'APPROVE'));
  f.approvals.cancel(f.authority, c.requestId); assert.equal(f.ledger.records.filter(r => r.type === 'human-decision').length, 1);
  f.approvals.capacity = 1; await issue(f, 'd'); await assert.rejects(issue(f, 'e'), /capacity/);
});
test('restart invalidates grants and records uncertain dispatch as unknown', async t => {
  const f = fixture(t); const a = await issue(f, 'a'); const grant = f.approvals.decide(f.authority, a, 'APPROVE');
  f.ledger.append({ type: 'dispatch-start', dispatchId: 'lost', callId: 'lost-call' });
  const ledger = new Ledger(f.ledger.file);
  const next = new Approvals({ principalId: 'p', authority: f.authority, clock: f.clock, ledger });
  assert.throws(() => next.consume(grant, a.binding, 'a')); assert.ok(ledger.records.some(r => r.dispatchId === 'lost' && r.status === 'unknown'));
});
test('offline context and fake backend dispatch; duplicate resume produces exactly one effect', async t => {
  let outbound = 0;
  const denied = () => { outbound++; throw Error('outbound denied'); };
  const saved = global.fetch; global.fetch = denied;
  const patched = [];
  for (const [module, names] of [[require('node:http'), ['request', 'get']], [require('node:https'), ['request', 'get']], [require('node:net').Socket.prototype, ['connect']], [require('node:dns'), ['lookup', 'resolve']]]) {
    for (const name of names) { patched.push([module, name, module[name]]); module[name] = denied; }
  }
  t.after(() => { global.fetch = saved; for (const [module, name, original] of patched) module[name] = original; });
  const { assessDownloads } = require('../harness/context');
  const d = await assessDownloads('Bash', { command: 'curl https://example.invalid/file -o /tmp/ga-test' }, '/tmp');
  assert.equal(d.downloads[0].probed, false); assert.equal(d.downloads[0].size_bytes, null);
  const f = fixture(t); let effects = 0;
  const dispatcher = new Dispatcher({ ...f, execute: async () => ++effects, refresh: async c => c });
  const pending = await dispatcher.submit(call()); assert.equal(effects, 0);
  const grant = f.approvals.decide(f.authority, pending.challenge, 'APPROVE');
  const outcomes = await Promise.allSettled([dispatcher.resume(grant), dispatcher.resume(grant)]);
  assert.equal(outcomes.filter(o => o.status === 'fulfilled').length, 1); assert.equal(effects, 1);
  assert.ok(f.ledger.records.some(r => r.type === 'outcome' && r.status === 'completed'));
  assert.equal(outbound, 0);
});
test('changed evidence, ledger failure, and workflow rejection prevent effects', async t => {
  for (const mode of ['changed', 'ledger', 'reject']) {
    const f = fixture(t, [ok(mode === 'reject' ? 'REJECT' : 'APPROVE')]); let effects = 0;
    const dispatcher = new Dispatcher({ ...f, execute: async () => ++effects, refresh: async c => mode === 'changed' ? { ...c, evidenceVersion: '2' } : c });
    if (mode === 'ledger') f.ledger.append = () => { throw Error('disk unavailable'); };
    if (mode === 'reject') { await dispatcher.submit(call()); await assert.rejects(dispatcher.submit(call('next'))); }
    else await assert.rejects(dispatcher.submit(call()));
    assert.equal(effects, 0);
  }
});
test('sleep advances deadlines; wall display time cannot extend them; uncertain clock invalidates', async t => {
  const f = fixture(t); const a = await issue(f, 'a'); f.setTime(90); f.approvals.sweep(); f.setTime(80);
  assert.throws(() => f.approvals.decide(f.authority, a, 'APPROVE'), /uncertain clock/);
  f.setTime(91); assert.throws(() => f.approvals.decide(f.authority, a, 'APPROVE'));
  const g = fixture(t); const b = await issue(g, 'b'); g.setTime(3600000);
  assert.throws(() => g.approvals.decide(g.authority, b, 'APPROVE'));
});
test('S2A missing consent or credentials cannot dispatch, and external failure stays pending', async t => {
  for (const fields of [{ consentId: null }, { credentialsReady: false }, { provider: null }]) {
    let calls = 0;
    const f = fixture(t, [], { external: { current: () => ({ enabled: true, provider: 'p', model: 'm', consentId: 'c', credentialsReady: true, backend: { evaluate: async () => { calls++; return ok('APPROVE'); } }, ...fields }) } });
    f.evaluator.local.evaluate = async () => ok('ESCALATE'); assert.equal((await f.evaluator.evaluate(call())).destination, 'principal'); assert.equal(calls, 0);
  }
  const f = fixture(t, [], { external: { current: () => ({ enabled: true, provider: 'p', model: 'm', consentId: 'c', credentialsReady: true, backend: { evaluate: async () => { throw Error('offline'); } } }) } });
  f.evaluator.local.evaluate = async () => ok('ESCALATE'); assert.equal((await f.evaluator.evaluate(call())).destination, 'principal');
});
test('a new dispatcher cannot reuse a recorded call ID or bypass a stopped workflow', async t => {
  const f = fixture(t, [ok('REJECT')]);
  const opts = { ...f, execute: async () => assert.fail('unexpected effect'), refresh: async c => c };
  await new Dispatcher(opts).submit(call());
  await assert.rejects(new Dispatcher(opts).submit(call()));
  await assert.rejects(new Dispatcher(opts).submit(call('new')));
});
test('deadline crossed during durable dispatch intent does not cause a tool effect', async t => {
  const f = fixture(t); let effects = 0;
  const dispatcher = new Dispatcher({ ...f, execute: async () => ++effects, refresh: async c => c });
  const pending = await dispatcher.submit(call());
  const grant = f.approvals.decide(f.authority, pending.challenge, 'APPROVE');
  const append = f.ledger.append.bind(f.ledger);
  f.ledger.append = event => { const r = append(event); if (event.type === 'dispatch-start') f.setTime(100); return r; };
  assert.equal((await dispatcher.resume(grant)).disposition, 'expired');
  assert.equal(effects, 0);
  await assert.rejects(dispatcher.resume(grant));
  await assert.rejects(dispatcher.submit(call('after-expiry')));
});
