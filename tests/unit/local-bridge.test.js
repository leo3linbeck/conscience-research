'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, execFile, spawnSync } = require('node:child_process');
const { buildTransportProbe, buildHostBridge } = require('../../guardian-angel/runtime/native/build-transport');
const { buildClock } = require('../../guardian-angel/runtime/native/build-clock');
const { continuousClock } = require('../../guardian-angel/runtime/clock');
const { createService } = require('../../guardian-angel/runtime/service');
const { startHostBridge } = require('../../guardian-angel/runtime/host-bridge');
const call = (id, sessionId = id) => ({ schemaVersion: 1, callId: id, sessionId, principalId: 'p', cwd: '/workspace', humanRequest: 'sentinel', policyVersion: 'test', evidenceVersion: '1', host: { name: 'fake', version: '1' }, tool: { name: 'sentinel', arguments: {}, semanticsKnown: true }, history: [], evidence: [], missing: [], truncated: [] });
function sign(binary, identifier) {
  execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', '--identifier', identifier, binary], { stdio: 'pipe' });
  const info = spawnSync('/usr/bin/codesign', ['-d', '--verbose=4', binary], { encoding: 'utf8' });
  assert.equal(info.status, 0); const hash = info.stderr.match(/CDHash=([a-f0-9]+)/)?.[1]; assert.ok(hash);
  return `cdhash H"${hash}"`;
}
test('authenticated native bridge reaches fake cascade, durable dispatch and replay checks without principal access', { skip: process.platform !== 'darwin', timeout: 30000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-bridge-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const state = path.join(dir, 'state'); fs.mkdirSync(state, { mode: 0o700 });
  const probe = buildTransportProbe(path.join(dir, 'probe')), binary = buildHostBridge(path.join(dir, 'bridge'));
  const clientRequirement = sign(probe, 'org.ga.test.client'), serviceRequirement = sign(binary, 'org.ga.test.bridge');
  const clock = continuousClock(require(buildClock({ output: path.join(dir, 'clock.node') })).readNanoseconds);
  let principal, verdict = 'APPROVE', effects = 0, refresh = async c => c;
  const modes = [];
  const service = createService({ directory: state, principalId: 'p', clock, local: { manifest: { model: 'fake' }, evaluate: async r => {
    modes.push(r.thinking); return { status: 'ok', verdict: r.tier === 'S1' ? 'ESCALATE' : verdict, tokensUsed: 1 };
  } }, budgets: Object.fromEntries(['S1', 'S2', 'S2A'].map(tier => [tier, { tokens: 10, ms: 500 }])), refresh: c => refresh(c), execute: async () => ++effects, installPrincipalPort: p => { principal = p; } });
  const socketPath = path.join(dir, 's');
  let bridge = startHostBridge({ binary, socketPath, actorUid: process.geteuid(), clientRequirement, service, clock });
  t.after(() => { bridge.close(); try { principal.close(); } catch {} });
  await bridge.ready;
  let sequence = 0, currentSocket = socketPath;
  function send(payload, requirement = serviceRequirement) {
    const file = path.join(dir, `request-${sequence++}.json`); fs.writeFileSync(file, JSON.stringify(payload));
    return new Promise(resolve => execFile(probe, ['client', currentSocket, String(process.geteuid()), requirement, file], { timeout: 6000 }, (error, stdout) => resolve({ error, result: stdout ? JSON.parse(stdout) : null })));
  }
  const submit = c => send({ schemaVersion: 1, method: 'submit', call: c });
  const readLedger = () => fs.readFileSync(path.join(state, 'audit.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  const approved = await submit(call('a'));
  assert.equal(approved.error, null, JSON.stringify({ modes, records: readLedger() })); assert.equal(approved.result.disposition, 'executed'); assert.equal(effects, 1); assert.deepEqual(modes, [false, true]);
  assert.equal((await submit(call('a'))).result.disposition, 'unexecuted'); assert.equal(effects, 1);
  verdict = 'REJECT'; assert.equal((await submit(call('r', 'stopped'))).result.verdict, 'REJECT');
  assert.equal((await submit(call('r2', 'stopped'))).result.disposition, 'unexecuted');
  verdict = 'ESCALATE'; const pending = await submit(call('p'));
  assert.deepEqual(Object.keys(pending.result).sort(), ['callId', 'disposition', 'verdict']); assert.equal(pending.result.disposition, 'pending');
  const before = readLedger().length;
  assert.ok((await send({ schemaVersion: 1, method: 'decide', verdict: 'APPROVE', requestId: 'forged' })).error);
  assert.equal(readLedger().length, before); assert.equal(effects, 1);
  assert.ok((await send({ schemaVersion: 1, method: 'submit', call: call('bad-server') }, 'identifier "wrong"')).error);
  assert.equal(readLedger().length, before);
  assert.ok(readLedger().some(r => r.type === 'outcome' && r.status === 'completed' && r.callId === 'a'));
  assert.ok(!JSON.stringify(readLedger()).includes('nonce'));
  // A refresh stalled beyond the native deadline must not dispatch a late result.
  verdict = 'APPROVE'; let resumeExpired, enteredExpired;
  const expiryRefresh = new Promise(resolve => { enteredExpired = resolve; });
  refresh = c => new Promise(resolve => { resumeExpired = () => resolve(c); enteredExpired(); });
  const expired = submit(call('expired')); await expiryRefresh;
  assert.ok((await expired).error); resumeExpired();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(effects, 1);
  assert.ok(readLedger().some(r => r.callId === 'expired' && r.status === 'unexecuted'));
  bridge.close();
  const replacementSocket = path.join(dir, 's2');
  bridge = startHostBridge({ binary, socketPath: replacementSocket, actorUid: process.geteuid(), clientRequirement, service, clock });
  await bridge.ready;
  currentSocket = replacementSocket;
  refresh = async c => c;
  assert.equal((await submit(call('a'))).result.disposition, 'unexecuted');
  assert.equal(effects, 1);
  // Loss of the native child during evidence refresh cannot authorize an effect.
  verdict = 'APPROVE'; let release, entered;
  const refreshing = new Promise(resolve => { entered = resolve; });
  refresh = c => new Promise(resolve => { release = () => resolve(c); entered(); });
  const interrupted = submit(call('interrupted')); await refreshing; bridge.close(); release();
  assert.ok((await interrupted).error);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(effects, 1);
  assert.ok(readLedger().some(r => r.callId === 'interrupted' && r.status === 'unexecuted'));
  principal.close();
});
