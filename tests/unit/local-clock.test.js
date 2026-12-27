'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { continuousClock } = require('../../guardian-angel/runtime/clock');
const { buildClock } = require('../../guardian-angel/runtime/native/build-clock');
const { Approvals } = require('../../guardian-angel/runtime/approvals');
const { Ledger } = require('../../guardian-angel/runtime/ledger');
function temporary(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-clock-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function queue(t, clock, ttlMs = 100) {
  const ledger = new Ledger(path.join(temporary(t), 'audit.jsonl')), authority = {};
  const approvals = new Approvals({ principalId: 'p', authority, ledger, clock, ttlMs });
  const issue = id => approvals.issue({ verdict: 'ESCALATE', binding: id, call: { principalId: 'p', callId: id, sessionId: id } });
  return { ledger, authority, approvals, issue };
}
test('native clock compiles offline, advances, and missing artifact has no fallback', { skip: process.platform !== 'darwin' }, async t => {
  const dir = temporary(t), loader = path.join(dir, 'clock.js');
  fs.copyFileSync(require.resolve('../../guardian-angel/runtime/clock'), loader);
  const { createDarwinClock } = require(loader);
  assert.throws(() => createDarwinClock(), /Cannot find module/);
  buildClock({ output: path.join(dir, 'native/build/continuous-clock.node') });
  const clock = createDarwinClock(), before = clock.now();
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.ok(clock.now() > before);
  const f = queue(t, clock, 5000), challenge = f.issue('native');
  const grant = f.approvals.decide(f.authority, challenge, 'APPROVE');
  f.approvals.consume(grant, 'native', 'native');
  assert.throws(() => f.approvals.consume(grant, 'native', 'native'));
});
test('wall clock changes cannot change continuous deadlines; equality expires', t => {
  let ns = 0n;
  const clock = continuousClock(() => ns), f = queue(t, clock), challenge = f.issue('a');
  const saved = Date.now;
  try {
    Date.now = () => -1e12; ns = 99000000n; assert.equal(clock.now(), 99);
    const grant = f.approvals.decide(f.authority, challenge, 'APPROVE');
    Date.now = () => 1e15; ns = 100000000n;
    assert.throws(() => f.approvals.consume(grant, 'a', 'a'));
  } finally { Date.now = saved; }
});
test('suspend-sized jump expires both waiting challenges and unused grants', t => {
  let ns = 0n;
  const f = queue(t, continuousClock(() => ns)), first = f.issue('a'), second = f.issue('b');
  const grant = f.approvals.decide(f.authority, first, 'APPROVE');
  ns = 3600000000000n;
  assert.throws(() => f.approvals.consume(grant, 'a', 'a'));
  assert.throws(() => f.approvals.decide(f.authority, second, 'APPROVE'));
  assert.equal(f.ledger.records.filter(r => r.type === 'expired').length, 2);
});
test('negative, backwards, malformed, overflow and throwing sources latch failure', () => {
  for (const bad of [-1n, 999999n, NaN, 1, (BigInt(Number.MAX_SAFE_INTEGER) + 1n) * 1000000n, new Error('native failure')]) {
    let sample = 1000000n;
    const clock = continuousClock(() => { if (sample instanceof Error) throw sample; return sample; });
    assert.equal(clock.now(), 1); sample = bad; assert.throws(() => clock.now(), /unavailable/);
    sample = 2000000n; assert.throws(() => clock.now(), /restart/);
  }
});
test('raw clock exceptions invalidate outstanding approvals permanently in this epoch', t => {
  let broken = false;
  const f = queue(t, { now() { if (broken) throw Error('native failure'); return 0; } });
  const challenge = f.issue('a'); broken = true;
  assert.throws(() => f.approvals.decide(f.authority, challenge, 'APPROVE'), /uncertain clock/);
  assert.equal(f.ledger.records.filter(r => r.type === 'clock-invalidated').length, 1);
  broken = false;
  assert.throws(() => f.issue('b'), /uncertain clock/);
  assert.throws(() => f.approvals.decide(f.authority, challenge, 'APPROVE'), /uncertain clock/);
});
