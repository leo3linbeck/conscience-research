'use strict';
const { randomUUID } = require('node:crypto');
// In-process reference core, NOT an authentication server. Only a protected service
// may hold the principal capability. No actor-facing transport is provided.
class Approvals {
  #authority; #entries = new Map(); #stopped = new Set(); #paused = new Set(); #sequence = 0; #lastTime = -Infinity;
  constructor({ principalId, authority, clock, ledger, ttlMs = 300000, capacity = 32 }) {
    if (!authority || !clock || !ledger || !Number.isFinite(ttlMs) || ttlMs <= 0 || !Number.isSafeInteger(capacity) || capacity < 1) throw Error('invalid approval configuration');
    Object.assign(this, { principalId, clock, ledger, ttlMs, capacity, epoch: randomUUID() });
    this.#authority = authority;
    for (const r of ledger.records) {
      if (r.type === 'workflow-stop') this.#stopped.add(r.sessionId);
      if (r.type === 'issued') this.#paused.add(r.sessionId);
    }
    // Old challenges/grants cannot survive a new service epoch. Never replay tools.
    const old = ledger.records.filter(r => r.type === 'dispatch-start');
    for (const r of old) if (!ledger.records.some(o => o.type === 'outcome' && o.dispatchId === r.dispatchId)) {
      ledger.append({ type: 'outcome', dispatchId: r.dispatchId, callId: r.callId, status: 'unknown' });
    }
    ledger.append({ type: 'approval-epoch', epoch: this.epoch, priorState: 'invalidated' });
  }
  audit(type, e, extra = {}) { this.ledger.append({ type, requestId: e?.requestId, callId: e?.callId, sessionId: e?.sessionId, sequenceInQueue: e?.sequence, epoch: this.epoch, ...extra }); }
  authenticate(authority) { if (authority !== this.#authority) { this.audit('invalid-principal'); throw Error('unauthenticated'); } }
  now() {
    const now = this.clock.now();
    if (!Number.isFinite(now) || now < this.#lastTime) {
      for (const e of this.#entries.values()) if (['pending', 'approved'].includes(e.state)) {
        this.audit('clock-invalidated', e); e.state = 'cancelled'; this.#paused.add(e.sessionId);
      }
      throw Error('uncertain clock');
    }
    this.#lastTime = now;
    return now;
  }
  sweep() {
    const now = this.now();
    for (const e of this.#entries.values()) if (['pending', 'approved'].includes(e.state) && now >= e.expiresAt) {
      this.audit('expired', e); e.state = 'expired'; this.#paused.add(e.sessionId);
    }
  }
  assertWorkflow(sessionId) {
    this.sweep();
    if (this.#stopped.has(sessionId) || this.#paused.has(sessionId)) throw Error('workflow unavailable');
  }
  issue(result) {
    this.sweep();
    const c = result.call;
    if (result.verdict !== 'ESCALATE' || c.principalId !== this.principalId || this.#stopped.has(c.sessionId) || this.#paused.has(c.sessionId)) throw Error('workflow unavailable');
    if ([...this.#entries.values()].some(e => e.callId === c.callId)) throw Error('duplicate call');
    if ([...this.#entries.values()].filter(e => ['pending', 'approved'].includes(e.state)).length >= this.capacity) { this.audit('capacity'); throw Error('capacity'); }
    const e = { requestId: randomUUID(), nonce: randomUUID(), epoch: this.epoch, sequence: ++this.#sequence, principalId: this.principalId, callId: c.callId, sessionId: c.sessionId, binding: result.binding, expiresAt: this.now() + this.ttlMs, state: 'pending' };
    this.audit('issued', e, { binding: e.binding, expiresAt: e.expiresAt, ttlMs: this.ttlMs });
    this.#entries.set(e.requestId, e);
    return { ...e };
  }
  decide(authority, challenge, verdict) {
    this.authenticate(authority); this.sweep();
    const e = this.#entries.get(challenge.requestId);
    const head = [...this.#entries.values()].find(x => x.state === 'pending');
    if (!e || e !== head || e.state !== 'pending' || !['APPROVE', 'REJECT'].includes(verdict) || ['nonce', 'epoch', 'sequence', 'principalId', 'callId', 'sessionId', 'binding', 'expiresAt'].some(k => e[k] !== challenge[k])) {
      this.audit('invalid-submission', e); throw Error('invalid challenge');
    }
    this.audit('human-decision', e, { verdict });
    e.state = verdict === 'APPROVE' ? 'approved' : 'rejected';
    if (verdict === 'REJECT') { this.stop(e.sessionId); return null; }
    e.grant = randomUUID();
    return { requestId: e.requestId, token: e.grant };
  }
  stop(sessionId) {
    this.audit('workflow-stop', { sessionId }); this.#stopped.add(sessionId);
    for (const e of this.#entries.values()) if (e.sessionId === sessionId && ['pending', 'approved'].includes(e.state)) { this.audit('cancelled', e); e.state = 'cancelled'; }
  }
  cancel(authority, requestId) {
    this.authenticate(authority); this.sweep();
    const e = this.#entries.get(requestId);
    if (!e || !['pending', 'approved'].includes(e.state)) throw Error('not actionable');
    this.audit('cancelled', e); e.state = 'cancelled'; this.#paused.add(e.sessionId);
  }
  retry(authority, sessionId) {
    this.authenticate(authority);
    if (this.#stopped.has(sessionId)) throw Error('stopped');
    this.audit('principal-retry', { sessionId }); this.#paused.delete(sessionId);
    // Caller must freshly evaluate evidence and use a new call ID.
  }
  consume(grant, binding, sessionId) {
    this.sweep();
    const e = this.#entries.get(grant?.requestId);
    if (!e || e.state !== 'approved' || e.grant !== grant.token || e.binding !== binding || e.sessionId !== sessionId || this.#stopped.has(sessionId) || this.#paused.has(sessionId)) throw Error('invalid grant');
    this.audit('grant-consumed', e); e.state = 'consumed';
  }
}
module.exports = { Approvals };
