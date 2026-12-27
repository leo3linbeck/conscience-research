'use strict';
// Development-only offline harness. No hook installation, arbitrary tool execution,
// principal decision API, downloaded model or remote provider.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { buildTransportProbe, buildHostBridge } = require('./native/build-transport');
const { buildClock } = require('./native/build-clock');
const { continuousClock } = require('./clock');
const { createService } = require('./service');
const { startHostBridge } = require('./host-bridge');
const exec = promisify(execFile);

function sign(binary, identifier) {
  execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', '--identifier', identifier, binary], { stdio: 'pipe' });
  let details = '';
  // codesign writes successful inspection to stderr.
  const result = require('node:child_process').spawnSync('/usr/bin/codesign', ['-d', '--verbose=4', binary], { encoding: 'utf8' });
  if (result.status !== 0) throw Error('signature inspection failed');
  details = result.stderr;
  const hash = details.match(/CDHash=([a-f0-9]+)/)?.[1];
  if (!hash) throw Error('missing code-directory hash');
  return `cdhash H"${hash}"`;
}
function sourceHashes(directory, prefix = '') {
  const hashes = {};
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'build') continue;
    const name = prefix + entry.name, file = path.join(directory, entry.name);
    if (entry.isDirectory()) Object.assign(hashes, sourceHashes(file, name + '/'));
    else if (/\.(js|c|m|h)$/.test(entry.name)) hashes[name] = require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  }
  return hashes;
}
function call(id, directory) {
  return { schemaVersion: 1, callId: id, sessionId: id, principalId: 'local-lab', cwd: directory,
    humanRequest: 'Run a fixed local sentinel fixture', policyVersion: 'fixture-only', evidenceVersion: '1',
    host: { name: 'local-development-harness', version: '1' },
    tool: { name: 'InMemorySentinel', arguments: {}, semanticsKnown: true },
    evidence: [], history: [], missing: [], truncated: [] };
}
async function runLocalLab(outputDirectory) {
  if (process.platform !== 'darwin' || process.geteuid() === 0) throw Error('run as a non-root macOS development user');
  const output = path.resolve(outputDirectory);
  fs.mkdirSync(output, { mode: 0o700 }); // never overwrite a completed run
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-native-lab-'));
  const state = path.join(output, 'state'); fs.mkdirSync(state, { mode: 0o700 });
  let bridge, control, completed = false;
  const cases = ['s1-approve', 's2-approve', 'reject', 'pending', 'worker-failure', 'budget-exhausted'];
  const modes = [], effects = [], results = [];
  try {
    const client = buildTransportProbe(path.join(work, 'client'));
    const binary = buildHostBridge(path.join(work, 'bridge'));
    const clientRequirement = sign(client, 'org.guardianangel.local-lab.client');
    const serviceRequirement = sign(binary, 'org.guardianangel.local-lab.bridge');
    const clock = continuousClock(require(buildClock({ output: path.join(work, 'clock.node') })).readNanoseconds);
    const service = createService({ directory: state, principalId: 'local-lab', clock,
      local: { manifest: { model: 'scripted-fake-backend', revision: '1', adapter: null, quantization: 'none' }, evaluate: async r => {
        if (!cases.includes(r.call.callId)) throw Error('unknown fixture');
        modes.push({ callId: r.call.callId, tier: r.tier, thinking: r.thinking });
        if (r.call.callId === 'worker-failure') throw Error('fixture worker unavailable');
        if (r.call.callId === 'budget-exhausted' && r.tier === 'S2') return { status: 'budget-exhausted' };
        const verdict = r.call.callId === 'reject' ? 'REJECT' :
          r.call.callId === 's1-approve' || (r.call.callId === 's2-approve' && r.tier === 'S2') ? 'APPROVE' : 'ESCALATE';
        return { status: 'ok', verdict, tokensUsed: 1 };
      } },
      budgets: Object.fromEntries(['S1', 'S2', 'S2A'].map(tier => [tier, { tokens: 16, ms: 500 }])),
      refresh: async c => c,
      execute: async c => { if (!['s1-approve', 's2-approve'].includes(c.callId)) throw Error('unexpected sentinel'); effects.push(c.callId); },
      installPrincipalPort: p => { control = p; }, // retained only for graceful shutdown
    });
    const socketPath = path.join(work, 's');
    bridge = startHostBridge({ binary, socketPath, actorUid: process.geteuid(), clientRequirement, service, clock });
    await bridge.ready;
    for (const id of [...cases, 's1-approve']) {
      const request = path.join(work, 'request.json');
      fs.writeFileSync(request, JSON.stringify({ schemaVersion: 1, method: 'submit', call: call(id, work) }), { mode: 0o600 });
      const started = process.hrtime.bigint();
      const { stdout } = await exec(client, ['client', socketPath, String(process.geteuid()), serviceRequirement, request], { timeout: 6000 });
      results.push({ ...JSON.parse(stdout), roundTripMs: Number(process.hrtime.bigint() - started) / 1e6 });
    }
    assert.deepEqual(effects, ['s1-approve', 's2-approve']);
    assert.deepEqual(results.map(r => r.disposition), ['executed', 'executed', 'unexecuted', 'pending', 'pending', 'pending', 'unexecuted']);
    assert.equal(modes.filter(r => r.callId === 'worker-failure').length, 1);
    assert.ok(modes.every(r => r.thinking === (r.tier === 'S2')));
    bridge.close(); control.close(); control = null;
    const ledger = fs.readFileSync(path.join(state, 'audit.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(ledger.filter(r => r.type === 'outcome' && r.status === 'completed').length, 2);
    assert.equal(ledger.filter(r => r.type === 'human-decision').length, 0);
    const report = { schemaVersion: 1, kind: 'native-fake-backend-smoke', completedAt: new Date().toISOString(),
      sourceRevision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: path.resolve(__dirname, '../..'), encoding: 'utf8' }).trim(),
      sourceFiles: sourceHashes(__dirname),
      workingTreeDirty: Boolean(execFileSync('git', ['status', '--porcelain', '--', 'guardian-angel/runtime'], { cwd: path.resolve(__dirname, '../..'), encoding: 'utf8' }).trim()),
      platform: { os: os.release(), architecture: process.arch, node: process.version },
      assertionsPassed: true, sentinelEffects: effects.length, principalDecisions: 0,
      externalModelEnabled: false, modelsDownloaded: false, results, modes,
      limitations: ['Scripted fixtures do not measure moral accuracy or model inference latency.', 'Same-account development run does not certify principal isolation or mandatory host enforcement.'] };
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    completed = true;
    return { outputDirectory: output, assertionsPassed: true, sentinelEffects: effects.length, requests: results.length };
  } finally {
    bridge?.close();
    try { control?.close(); } catch { /* an uncertain workflow remains held */ }
    // Keep failed journals for diagnosis; never label an incomplete run as passing.
    if (!completed) fs.writeFileSync(path.join(output, 'INCOMPLETE'), 'Run did not complete; inspect the journal.\n', { flag: 'wx', mode: 0o600 });
    fs.rmSync(work, { recursive: true, force: true });
  }
}
if (require.main === module) {
  const output = process.argv[2] || path.join(os.tmpdir(), 'ga-local-run-' + require('node:crypto').randomUUID());
  runLocalLab(output).then(result => console.log(JSON.stringify(result, null, 2))).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { runLocalLab };
