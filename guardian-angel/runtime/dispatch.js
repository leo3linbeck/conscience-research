'use strict';
const { randomUUID } = require('node:crypto');
const { normalize, binding } = require('./contracts');
// Controlled reference host. The execution callback is supplied by the host, never
// by normalized input. A real adapter must refresh evidence immediately at dispatch.
class Dispatcher {
  #used = new Set(); #active = new Set(); #stopped = new Set(); #pending = new Map();
  constructor({ evaluator, approvals, ledger, execute, refresh }) {
    Object.assign(this, { evaluator, approvals, ledger, execute, refresh });
    for (const r of ledger.records) if (r.type === 'decision') this.#used.add(r.callId);
  }
  async submit(input) {
    const call = normalize(input);
    this.approvals.assertWorkflow(call.sessionId);
    if (this.#used.has(call.callId) || this.#active.has(call.sessionId) || this.#stopped.has(call.sessionId)) throw Error('workflow unavailable');
    this.#used.add(call.callId); this.#active.add(call.sessionId);
    try {
      const result = await this.evaluator.evaluate(call);
      if (result.verdict === 'REJECT') {
        this.#stopped.add(call.sessionId); this.approvals.stop(call.sessionId);
        this.ledger.append({ type: 'outcome', callId: call.callId, status: 'unexecuted', disposition: 'rejected' });
        return result;
      }
      if (result.verdict === 'ESCALATE') {
        const challenge = this.approvals.issue(result);
        this.#pending.set(challenge.requestId, result);
        this.ledger.append({ type: 'outcome', callId: call.callId, status: 'unexecuted', disposition: 'pending', principalDecision: null });
        return { ...result, challenge };
      }
      return await this.run(result);
    } finally {
      if (![...this.#pending.values()].some(r => r.call.sessionId === call.sessionId)) this.#active.delete(call.sessionId);
    }
  }
  async resume(grant) {
    const r = this.#pending.get(grant?.requestId);
    if (!r) throw Error('unknown request');
    // Remove before any await: concurrent deliveries cannot dispatch twice.
    this.#pending.delete(grant.requestId);
    try { return await this.run(r, grant); }
    finally { this.#active.delete(r.call.sessionId); }
  }
  async run(result, grant) {
    const call = normalize(await this.refresh(structuredClone(result.call)));
    if (binding({ call, manifest: this.evaluator.local.manifest }) !== result.binding) throw Error('changed evidence or model');
    this.approvals.assertWorkflow(call.sessionId);
    if (grant) this.approvals.consume(grant, result.binding, call.sessionId);
    const dispatchId = randomUUID();
    this.ledger.append({ type: 'dispatch-start', dispatchId, callId: call.callId, binding: result.binding });
    try {
      const output = await this.execute(call);
      this.ledger.append({ type: 'outcome', dispatchId, callId: call.callId, status: 'completed' });
      return { ...result, disposition: 'executed', output };
    } catch (error) {
      this.#stopped.add(call.sessionId);
      this.ledger.append({ type: 'outcome', dispatchId, callId: call.callId, status: 'unknown' });
      throw error;
    }
  }
}
module.exports = { Dispatcher };
