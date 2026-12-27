'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { inspectIsolation, validateProfile } = require('../../guardian-angel/runtime/isolation');
const { createAdmission } = require('../../guardian-angel/runtime/admission');
const { buildIsolation } = require('../../guardian-angel/runtime/native/build-isolation');
const profile = () => ({ schemaVersion: 1, actorUid: 501, principalUid: 502, serviceUid: 503, stateDirectory: '/protected/state', codeDirectory: '/protected/code', configFile: '/protected/config', nodeExecutable: '/protected/node', clockArtifact: '/protected/clock.node' });
function metadata(target) {
  const directory = ['/', '/protected', '/protected/code', '/protected/state'].includes(target);
  return { uid: target === '/protected/state' ? 503 : 0, mode: target === '/protected/state' ? 0o700 : 0o755, nlink: 1, isSymbolicLink: () => false, isDirectory: () => directory, isFile: () => !directory };
}
test('same-account or root actor/principal configurations cannot claim isolation', () => {
  for (const change of [{ actorUid: 503 }, { principalUid: 501 }, { principalUid: 503 }, { actorUid: 0 }, { serviceUid: -1 }]) assert.throws(() => validateProfile({ ...profile(), ...change }), /identities/);
  assert.throws(() => validateProfile({ ...profile(), configFile: '/protected/../config' }), /invalid/);
});
test('filesystem preflight never claims deployment readiness, even for protected metadata', () => {
  const r = inspectIsolation(profile(), { stat: metadata, aclStatus: () => 'none', euid: 503 });
  assert.equal(r.filesystemChecksPassed, true); assert.equal(r.deploymentReady, false);
  assert.ok(r.remainingGates.includes('kernel-authenticated-transport'));
});
test('actor-owned parents, permissive state, symlinks, hardlinks, ACLs and unknown metadata block preflight', () => {
  for (const mutate of [s => ({ ...s, uid: 501 }), s => ({ ...s, mode: 0o777 }), s => ({ ...s, isSymbolicLink: () => true })]) {
    const r = inspectIsolation(profile(), { euid: 503, aclStatus: () => 'none', stat: p => p === '/protected' ? mutate(metadata(p)) : metadata(p) });
    assert.equal(r.filesystemChecksPassed, false);
  }
  for (const acl of ['present', 'unknown', undefined]) assert.equal(inspectIsolation(profile(), { euid: 503, stat: metadata, aclStatus: () => acl }).filesystemChecksPassed, false);
  assert.equal(inspectIsolation(profile(), { euid: 503, aclStatus: () => 'none', stat: p => ({ ...metadata(p), nlink: 2 }) }).filesystemChecksPassed, false);
  assert.equal(inspectIsolation(profile(), { euid: 503, aclStatus: () => 'none', stat: () => { throw Error('denied'); } }).filesystemChecksPassed, false);
  assert.equal(inspectIsolation(profile(), { euid: 501, aclStatus: () => 'none', stat: metadata }).filesystemChecksPassed, false);
});
test('native ACL inspector detects explicit grants and never treats lookup failure as no ACL', { skip: process.platform !== 'darwin' }, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-isolation-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const addon = buildIsolation({ output: path.join(dir, 'isolation.node') });
  const { aclStatus } = require(addon), file = path.join(dir, 'sentinel');
  fs.writeFileSync(file, '', { mode: 0o600 });
  assert.ok(['none', 'unknown'].includes(aclStatus(file)));
  execFileSync('/bin/chmod', ['+a', 'everyone allow read', file]);
  assert.equal(aclStatus(file), 'present');
  assert.equal(aclStatus(path.join(dir, 'absent')), 'unknown');
});
function admissionFixture() {
  const peers = new WeakMap(), actor = {}, principal = {}, stranger = {};
  peers.set(actor, { uid: 501, kernelVerified: true });
  peers.set(principal, { uid: 502, kernelVerified: true, principalClientVerified: true, interactionProtected: true });
  let submissions = 0, decisions = 0;
  const admission = createAdmission({ actorUid: 501, principalUid: 502, serviceUid: 503,
    authenticate: async connection => peers.get(connection),
    host: { submit: () => { submissions++; return { disposition: 'pending' }; } },
    principal: { pending: () => [], decide: () => { decisions++; return { disposition: 'executed' }; } },
  });
  return { peers, actor, principal, stranger, admission, counts: () => ({ submissions, decisions }) };
}
test('actor cannot forge principal identity in payload or invoke approval operations', async () => {
  const f = admissionFixture();
  for (const method of ['decide', 'pending', 'retry', 'close', 'consume', 'configure']) await assert.rejects(f.admission.receive(f.actor, { schemaVersion: 1, method, uid: 502, kernelVerified: true, principalClientVerified: true, interactionProtected: true }));
  await assert.rejects(f.admission.receive(f.stranger, { schemaVersion: 1, method: 'decide' }));
  assert.deepEqual(f.counts(), { submissions: 0, decisions: 0 });
  await f.admission.receive(f.actor, { schemaVersion: 1, method: 'submit', call: {} });
  assert.deepEqual(f.counts(), { submissions: 1, decisions: 0 });
});
test('principal UID alone, unsigned clients and accessible UI never authorize decisions', async () => {
  const f = admissionFixture();
  for (const peer of [{ uid: 502, kernelVerified: true }, { uid: 502, kernelVerified: true, principalClientVerified: true }, { uid: 502, principalClientVerified: true, interactionProtected: true }, { uid: 503, kernelVerified: true, principalClientVerified: true, interactionProtected: true }]) {
    f.peers.set(f.principal, peer);
    await assert.rejects(f.admission.receive(f.principal, { schemaVersion: 1, method: 'decide', requestId: 'r', verdict: 'APPROVE' }));
  }
  assert.equal(f.counts().decisions, 0);
});
test('each message revalidates identity; revocation takes effect before routing', async () => {
  const f = admissionFixture(), request = { schemaVersion: 1, method: 'decide', requestId: 'r', verdict: 'APPROVE' };
  await f.admission.receive(f.principal, request); assert.equal(f.counts().decisions, 1);
  f.peers.get(f.principal).revoked = true;
  await assert.rejects(f.admission.receive(f.principal, request)); assert.equal(f.counts().decisions, 1);
});
