'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createService } = require('../../guardian-angel/runtime/service');
const { ownState } = require('../../guardian-angel/runtime/state-owner');
const { Ledger } = require('../../guardian-angel/runtime/ledger');
const { Approvals } = require('../../guardian-angel/runtime/approvals');
const call = (id = 'c', sessionId = 's') => ({ schemaVersion: 1, callId: id, sessionId, principalId: 'p', cwd: '/workspace', humanRequest: 'Test sentinel', policyVersion: 'test', evidenceVersion: '1', host: { name: 'fake', version: '1' }, tool: { name: 'sentinel', arguments: {}, semanticsKnown: true }, history: [], evidence: [], missing: [], truncated: [] });
function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-service-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  let principal, effects = 0, now = 0;
  const config = { directory, principalId: 'p', clock: { now: () => now }, local: { manifest: { model: 'fake' }, evaluate: async () => ({ status: 'ok', verdict: 'ESCALATE', tokensUsed: 1 }) }, budgets: Object.fromEntries(['S1', 'S2', 'S2A'].map(k => [k, { tokens: 10, ms: 100 }])), refresh: async c => c, execute: async () => { effects++; }, installPrincipalPort: port => { principal = port; } };
  return { directory, config, get principal() { return principal; }, get effects() { return effects; }, advance: n => { now = n; } };
}
test('host facade cannot approve; trusted test port consumes once; shutdown revokes both facades', async t => {
  const f = fixture(t), host = createService(f.config);
  assert.deepEqual(Object.keys(host), ['submit']);
  const result = await host.submit(call());
  assert.deepEqual(result, { callId: 'c', verdict: 'ESCALATE', disposition: 'pending' });
  assert.equal(f.effects, 0);
  const request = f.principal.pending()[0].challenge.requestId;
  const decisions = await Promise.allSettled([f.principal.decide(request, 'APPROVE'), f.principal.decide(request, 'APPROVE')]);
  assert.equal(decisions.filter(r => r.status === 'fulfilled').length, 1); assert.equal(f.effects, 1);
  f.principal.close(); await assert.rejects(host.submit(call('new'))); assert.throws(() => f.principal.pending());
});
test('principal identity mismatch and deadline equality never dispatch', async t => {
  const f = fixture(t), host = createService(f.config);
  await assert.rejects(host.submit({ ...call(), principalId: 'other' }));
  await host.submit(call()); const request = f.principal.pending()[0].challenge.requestId;
  f.advance(300000); await assert.rejects(f.principal.decide(request, 'APPROVE')); assert.equal(f.effects, 0); f.principal.close();
});
test('state owner excludes another process, never breaks stale locks, and checks permissions', t => {
  const f = fixture(t), owner = ownState(f.directory);
  const script = `require(${JSON.stringify(require.resolve('../../guardian-angel/runtime/state-owner'))}).ownState(process.argv[1])`;
  assert.notEqual(spawnSync(process.execPath, ['-e', script, f.directory]).status, 0);
  owner.release();
  assert.equal(spawnSync(process.execPath, ['-e', script, f.directory]).status, 0);
  assert.throws(() => ownState(f.directory), /EEXIST/); // dead writer: no automatic takeover
  fs.rmdirSync(path.join(f.directory, 'service.lock')); // test-only operator recovery
  fs.chmodSync(f.directory, 0o755); assert.throws(() => ownState(f.directory), /owner-only/);
});
test('symlink state, symlink journal, and truncated journal refuse startup', t => {
  const f = fixture(t), link = f.directory + '-link'; fs.symlinkSync(f.directory, link); t.after(() => fs.unlinkSync(link));
  assert.throws(() => ownState(link));
  const file = path.join(f.directory, 'audit.jsonl'), target = path.join(f.directory, 'other');
  fs.writeFileSync(target, '', { mode: 0o600 }); fs.symlinkSync(target, file);
  assert.throws(() => createService(f.config), /unsafe ledger/); fs.unlinkSync(file);
  fs.writeFileSync(file, '{"schemaVersion":1,"sequence":1}', { mode: 0o600 });
  assert.throws(() => createService(f.config), /incomplete ledger/);
});
test('restart invalidates pending challenges, holds interrupted workflow, and preserves replay exclusion', async t => {
  const f = fixture(t), first = createService(f.config); await first.submit(call());
  const oldPort = f.principal, request = oldPort.pending()[0].challenge.requestId; oldPort.close();
  const next = createService(f.config);
  await assert.rejects(oldPort.decide(request, 'APPROVE')); assert.deepEqual(f.principal.pending(), []);
  await assert.rejects(next.submit(call())); await assert.rejects(next.submit(call('new')));
  await next.submit(call('independent', 'other')); assert.equal(f.effects, 0); f.principal.close();
});
test('crash prefixes recover rejection and unknown effects without replay', t => {
  for (const prefix of ['decision', 'human-decision', 'dispatch-start', 'call-received']) {
    const f = fixture(t), ledger = new Ledger(path.join(f.directory, 'audit.jsonl'));
    ledger.append({ type: prefix, callId: 'c', sessionId: 's', verdict: 'REJECT', dispatchId: 'd' });
    const authority = {}, approvals = new Approvals({ ledger, authority, principalId: 'p', clock: { now: () => 0 } });
    assert.throws(() => approvals.assertWorkflow('s'));
    if (prefix === 'dispatch-start') {
      assert.equal(ledger.records.filter(r => r.status === 'unknown').length, 1);
      const again = new Approvals({ ledger, authority, principalId: 'p', clock: { now: () => 0 } });
      assert.throws(() => again.assertWorkflow('s')); assert.equal(ledger.records.filter(r => r.status === 'unknown').length, 1);
    }
  }
});
test('close refuses while dispatch is active and successful calls remain non-replayable after restart', async t => {
  const f = fixture(t); let release;
  f.config.local.evaluate = async () => ({ status: 'ok', verdict: 'APPROVE', tokensUsed: 1 });
  f.config.execute = () => new Promise(resolve => { release = resolve; });
  const host = createService(f.config), task = host.submit(call());
  while (!release) await new Promise(resolve => setImmediate(resolve));
  assert.throws(() => f.principal.close(), /busy/); release(); await task; f.principal.close();
  const next = createService(f.config); await assert.rejects(next.submit(call())); f.principal.close();
});
test('journal replacement and permission changes fail closed before appending', t => {
  for (const change of ['replace', 'permissions']) {
    const f = fixture(t), file = path.join(f.directory, 'audit.jsonl'), ledger = new Ledger(file);
    ledger.append({ type: 'fixture' });
    if (change === 'replace') { fs.renameSync(file, file + '.old'); fs.writeFileSync(file, '', { mode: 0o600 }); }
    else fs.chmodSync(file, 0o644);
    assert.throws(() => ledger.append({ type: 'must-not-append' }), /identity changed/);
    assert.throws(() => ledger.append({ type: 'must-not-append' }), /unavailable/);
  }
});
test('admission contract with real service refuses actor approval and consumes principal decision once', async t => {
  const { createAdmission } = require('../../guardian-angel/runtime/admission');
  const f = fixture(t), host = createService(f.config), actor = {}, principal = {}, peers = new WeakMap();
  peers.set(actor, { uid: 501, kernelVerified: true });
  peers.set(principal, { uid: 502, kernelVerified: true, principalClientVerified: true, interactionProtected: true });
  const router = createAdmission({ actorUid: 501, principalUid: 502, serviceUid: 503, authenticate: async c => peers.get(c), host, principal: f.principal });
  await router.receive(actor, { schemaVersion: 1, method: 'submit', call: call() });
  const pending = await router.receive(principal, { schemaVersion: 1, method: 'pending' });
  const decision = { schemaVersion: 1, method: 'decide', requestId: pending[0].challenge.requestId, verdict: 'APPROVE' };
  await assert.rejects(router.receive(actor, decision)); assert.equal(f.effects, 0);
  await router.receive(principal, decision); assert.equal(f.effects, 1);
  await assert.rejects(router.receive(principal, decision)); assert.equal(f.effects, 1);
  f.principal.close();
});
