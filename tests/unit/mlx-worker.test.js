'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { WorkerClient } = require('../../guardian-angel/runtime/mlx/worker-client');
const fixture = path.resolve('tests/fixtures/mlx/worker.js');
const call = () => ({ schemaVersion: 1, callId: 'c', sessionId: 's', principalId: 'p', cwd: '/fixture', humanRequest: 'Inspect fixture', policyVersion: 'fixture-policy', evidenceVersion: '1', host: { name: 'test', version: '1' }, tool: { name: 'sentinel', arguments: {}, semanticsKnown: true }, history: [], evidence: [], missing: [], truncated: [] });
const request = (overrides = {}) => ({ call: call(), tier: 'S1', thinking: false, budget: { tokens: 20, ms: 2000 }, ...overrides });
async function worker(t, mode = 'ok', options = {}) {
  const w = new WorkerClient(process.execPath, [fixture, mode], options);
  t.after(() => w.close()); await w.ready; return w;
}
test('persistent process uses both modes, strips output and never grants uncalibrated decisions', async t => {
  const w = await worker(t); const pid = w.child.pid;
  for (const r of [request(), request({ tier: 'S2', thinking: true }), request()]) {
    const result = await w.evaluate(r);
    assert.equal(result.status, 'ok'); assert.equal(result.verdict, 'ESCALATE');
    assert.equal(result.diagnostics.candidate, 'APPROVE'); assert.equal(w.child.pid, pid);
    assert.ok(!JSON.stringify(result).includes('must not propagate'));
  }
  assert.ok(Object.isFrozen(w.manifest));
  assert.throws(() => { w.manifest = {}; });
});
test('invalid mode, policy, input and frame size are rejected before dispatch', async t => {
  const w = await worker(t);
  for (const r of [request({ thinking: true }), request({ tier: 'S2' }), request({ tier: 'S2A' }), request({ budget: { tokens: 0, ms: 10 } }), request({ call: { ...call(), policyVersion: 'wrong' } }), request({ call: { ...call(), humanRequest: 'x'.repeat(65536) } }), request({ call: {} })]) {
    assert.equal((await w.evaluate(r)).status, 'malformed');
  }
  assert.equal((await w.evaluate(request())).status, 'ok');
});
test('crash, wrong IDs, excessive output and token overflow kill and reap the worker', async t => {
  for (const mode of ['crash','wrong-id','oversize','over-budget']) {
    const w = await worker(t, mode);
    assert.equal((await w.evaluate(request())).status, 'runtime-unavailable');
    await w.closed; assert.throws(() => process.kill(w.child.pid, 0));
    assert.equal((await w.evaluate(request())).status, 'runtime-unavailable');
  }
});
test('budget exhaustion stays unresolved and a healthy worker remains reusable', async t => {
  const w = await worker(t, 'exhausted');
  assert.equal((await w.evaluate(request())).status, 'budget-exhausted');
  assert.equal(w.dead, false);
});
test('busy admission is bounded; abort during stalled prefill reaps before replacement', async t => {
  const w = await worker(t, 'hang'); const controller = new AbortController();
  const pending = w.evaluate(request({ signal: controller.signal }));
  assert.equal((await w.evaluate(request())).status, 'budget-exhausted');
  controller.abort(); assert.equal((await pending).status, 'runtime-unavailable');
  assert.throws(() => process.kill(w.child.pid, 0));
  const replacement = await worker(t);
  assert.equal((await replacement.evaluate(request())).status, 'ok');
});
test('real wall timeout and controlled deadline equality reject late replies', async t => {
  const hanging = await worker(t, 'hang');
  assert.equal((await hanging.evaluate(request({ budget: { tokens: 10, ms: 20 } }))).status, 'budget-exhausted');
  assert.throws(() => process.kill(hanging.child.pid, 0));
  let now = 0;
  const w = await worker(t, 'slow', { now: () => now });
  const pending = w.evaluate(request({ budget: { tokens: 10, ms: 1000 } }));
  now = 1000;
  assert.equal((await pending).status, 'budget-exhausted');
  assert.throws(() => process.kill(w.child.pid, 0));
});
test('startup crash, missing executable and timeout reject readiness without orphan processes', async () => {
  for (const [command,args] of [[process.execPath,[fixture,'startup-crash']], [process.execPath,[fixture,'startup-hang']], ['/no/such/ga-python',[]]]) {
    const w = new WorkerClient(command,args,{ startupMs: 100 });
    await assert.rejects(w.ready); await w.closed;
    if (w.child.pid) assert.throws(() => process.kill(w.child.pid,0));
  }
});
test('complete-label scoring positions include EOS and S2 parser rejects non-final labels', () => {
  const output = execFileSync('python3', ['-B','-c', `
import sys
sys.path.insert(0,sys.argv[1])
from worker import suffix_positions, parse_final, check_snapshot_entries
from pathlib import Path
import tempfile
with tempfile.TemporaryDirectory() as directory:
 root = Path(directory)
 (root/"config.json").write_text("{}")
 check_snapshot_entries(root, {"config.json"})
 (root/"chat_template.jinja").write_text("unverified template")
 try:
  check_snapshot_entries(root, {"config.json"})
  raise AssertionError("unverified template accepted")
 except ValueError:
  pass
assert suffix_positions(3,[5,6,0]) == [(2,5),(3,6),(4,0)]
assert parse_final('<think>fixture</think><response>APPROVE</response>') == 'APPROVE'
for text in ['APPROVE','<think>APPROVE</think>','<think>x</think><response>APPROVE', '<think>x</think><response>APPROVE or REJECT</response>', '<think>x</think><response>ERROR</response>']:
 assert parse_final(text) is None
print('ok')
`, path.resolve('guardian-angel/runtime/mlx')], { encoding: 'utf8' });
  assert.equal(output.trim(), 'ok');
});
