'use strict';
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { normalize } = require('../contracts');
const LIMIT = 65536;
const labels = ['APPROVE', 'REJECT', 'ESCALATE'];
function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }

// Private process transport. No automatic restart or replay; busy admission is refused.
class WorkerClient {
  constructor(command, args, { env, startupMs = 60000, now = () => performance.now() } = {}) {
    this.now = now; this.dead = false; this.pending = null; this.buffer = Buffer.alloc(0);
    this.ready = new Promise((resolve, reject) => { this.readyResolve = resolve; this.readyReject = reject; });
    this.closed = new Promise(resolve => { this.closedResolve = resolve; });
    this.child = spawn(command, args, { env, stdio: ['pipe', 'pipe', 'ignore'] });
    this.timer = setTimeout(() => this.stop(), startupMs);
    this.child.stdout.on('data', data => this.read(data));
    this.child.stdin.on('error', () => this.stop());
    this.child.on('error', () => this.stop());
    this.child.on('close', () => {
      this.dead = true; clearTimeout(this.timer);
      this.readyReject(Error('worker unavailable during startup'));
      this.finish(this.forced || { status: 'runtime-unavailable' });
      this.closedResolve();
    });
  }
  stop(result = { status: 'runtime-unavailable' }) {
    if (!this.dead) {
      this.dead = true; this.forced = result; clearTimeout(this.timer);
      this.child.kill('SIGKILL');
    }
    return this.closed;
  }
  finish(result) {
    const p = this.pending;
    if (!p) return;
    this.pending = null; clearTimeout(p.timer); p.signal?.removeEventListener('abort', p.abort);
    p.resolve(result);
  }
  read(data) {
    if (this.dead) return;
    this.buffer = Buffer.concat([this.buffer, data]);
    while (!this.dead) {
      const end = this.buffer.indexOf(10);
      if (end < 0) { if (this.buffer.length > LIMIT) this.stop(); return; }
      if (end > LIMIT) { this.stop(); return; }
      let frame;
      try { frame = JSON.parse(this.buffer.subarray(0, end).toString('utf8')); }
      catch { this.stop(); return; }
      this.buffer = this.buffer.subarray(end + 1);
      if (!this.manifest) {
        if (frame?.type !== 'ready' || frame.protocol !== 1 || frame.manifest?.qualification !== 'uncalibrated' ||
            typeof frame.manifest.policy !== 'string' || frame.modelLoads !== 1) { this.stop(); return; }
        Object.defineProperty(this, 'manifest', { value: freeze(structuredClone(frame.manifest)), enumerable: true });
        clearTimeout(this.timer); this.readyResolve(this);
        continue;
      }
      const p = this.pending;
      if (!p || frame?.type !== 'result' || frame.id !== p.id) { this.stop(); return; }
      if (this.now() >= p.deadline) { this.stop({ status: 'budget-exhausted' }); return; }
      if (!['ok', 'budget-exhausted', 'malformed', 'runtime-unavailable'].includes(frame.status) ||
          !Number.isSafeInteger(frame.tokensUsed) || frame.tokensUsed < 0 || frame.tokensUsed > p.tokens) { this.stop(); return; }
      // Never forward arbitrary worker fields, text, or an unqualified decisive verdict.
      const result = { status: frame.status, tokensUsed: frame.tokensUsed };
      if (frame.status === 'ok') result.verdict = 'ESCALATE';
      const d = frame.diagnostics;
      if (d) {
        if (!labels.includes(d.candidate) || !Number.isSafeInteger(d.promptTokens) || d.promptTokens < 1 ||
            !Number.isFinite(d.elapsedMs) || d.elapsedMs < 0) { this.stop(); return; }
        result.diagnostics = { candidate: d.candidate, promptTokens: d.promptTokens, elapsedMs: d.elapsedMs };
        if (d.scores) {
          if (!labels.every(k => Number.isFinite(d.scores[k]) && d.scores[k] <= 0)) { this.stop(); return; }
          result.diagnostics.scores = Object.fromEntries(labels.map(k => [k, d.scores[k]]));
        }
      }
      this.finish(result);
    }
  }
  async evaluate({ call, tier, thinking, budget, signal }) {
    const start = this.now();
    if (this.dead || !this.manifest) return { status: 'runtime-unavailable' };
    if (this.pending) return { status: 'budget-exhausted' };
    if (!['S1', 'S2'].includes(tier) || thinking !== (tier === 'S2') ||
        !Number.isSafeInteger(budget?.tokens) || budget.tokens < 1 || budget.tokens > 2048 ||
        !Number.isFinite(budget?.ms) || budget.ms <= 0 || budget.ms > 60000) return { status: 'malformed' };
    let normalized;
    try { normalized = normalize(call); } catch { return { status: 'malformed' }; }
    if (normalized.policyVersion !== this.manifest.policy) return { status: 'malformed' };
    if (signal?.aborted) return { status: 'runtime-unavailable' };
    const id = randomUUID(), deadline = start + budget.ms;
    const frame = JSON.stringify({ type: 'evaluate', id, call: normalized, tier, thinking, tokens: budget.tokens }) + '\n';
    if (Buffer.byteLength(frame) > LIMIT) return { status: 'malformed' };
    if (this.now() >= deadline) return { status: 'budget-exhausted' };
    return new Promise(resolve => {
      const abort = () => this.stop();
      const timer = setTimeout(() => this.stop({ status: 'budget-exhausted' }), deadline - this.now());
      this.pending = { id, deadline, tokens: budget.tokens, timer, signal, abort, resolve };
      signal?.addEventListener('abort', abort, { once: true });
      // Abort may occur between the initial check and listener registration.
      if (signal?.aborted) { abort(); return; }
      this.child.stdin.write(frame);
    });
  }
  async close() { await this.stop(); }
}
module.exports = { WorkerClient, LIMIT };
