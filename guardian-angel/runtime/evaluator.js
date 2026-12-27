'use strict';
const { normalize, binding } = require('./contracts');
const unresolved = reason => ({ verdict: 'ESCALATE', reason });
class Evaluator {
  constructor({ local, s0 = () => unresolved('unresolved'), ledger, clock, budgets, external = null }) {
    this.local = local; this.s0 = s0; this.ledger = ledger; this.clock = clock; this.external = external;
    this.budgets = structuredClone(budgets);
    for (const tier of ['S1', 'S2', 'S2A']) {
      const b = this.budgets[tier];
      if (!Number.isSafeInteger(b?.tokens) || b.tokens <= 0 || !Number.isFinite(b?.ms) || b.ms <= 0) throw Error('explicit positive budgets required');
    }
  }
  async assess(backend, tier, call) {
    const budget = this.budgets[tier], start = this.clock.now();
    const controller = new AbortController();
    let timer;
    try {
      const r = await Promise.race([
        Promise.resolve().then(() => backend.evaluate({ call: structuredClone(call), tier, thinking: tier !== 'S1', budget: { ...budget }, signal: controller.signal })),
        new Promise(resolve => { timer = setTimeout(() => { controller.abort(); resolve({ status: 'runtime-unavailable' }); }, budget.ms); }),
      ]);
      if (r?.status === 'runtime-unavailable') return { ...unresolved('runtime-unavailable'), unavailable: true };
      if (this.clock.now() - start >= budget.ms || r?.status === 'budget-exhausted' || r?.tokensUsed > budget.tokens) return unresolved('budget-exhausted');
      if (r?.status !== 'ok' || !['APPROVE', 'REJECT', 'ESCALATE'].includes(r.verdict) || !Number.isSafeInteger(r.tokensUsed) || r.tokensUsed < 0) return unresolved('malformed');
      return { verdict: r.verdict, reason: 'backend-result' };
    } catch { return { ...unresolved('runtime-unavailable'), unavailable: true }; }
    finally { clearTimeout(timer); }
  }
  async evaluate(input) {
    const call = normalize(input);
    const provenance = structuredClone(this.local.manifest);
    const callBinding = binding({ call, manifest: provenance });
    const trace = [];
    const record = (tier, r) => {
      trace.push({ tier, ...r });
      this.ledger.append({ type: 'decision', callId: call.callId, sessionId: call.sessionId, binding: callBinding, tier, ...r, budget: this.budgets[tier] || null, manifest: provenance });
      return r;
    };
    let r;
    if (call.missing.length || call.truncated.length || call.tool.semanticsKnown !== true) r = record('context', unresolved('insufficient-context'));
    else {
      try { r = this.s0(structuredClone(call)); } catch { r = unresolved('s0-failure'); }
      if (!['APPROVE', 'REJECT', 'ESCALATE'].includes(r?.verdict)) r = unresolved('s0-malformed');
      r = record('S0', { verdict: r.verdict, reason: 's0-result' });
      if (r.verdict === 'ESCALATE') {
        r = record('S1', await this.assess(this.local, 'S1', call));
        if (r.verdict === 'ESCALATE' && !r.unavailable) r = record('S2', await this.assess(this.local, 'S2', call));
        // Trusted service capability, never loaded from actor input or environment keys.
        const ext = this.external?.current(call.principalId);
        if (r.verdict === 'ESCALATE' && ext?.enabled === true && ext.provider && ext.model && ext.consentId && ext.credentialsReady === true) {
          this.ledger.append({ type: 'external-dispatch', callId: call.callId, provider: ext.provider, model: ext.model, consentId: ext.consentId });
          r = record('S2A', await this.assess(ext.backend, 'S2A', call));
        }
      }
    }
    return { ...r, call, binding: callBinding, trace, destination: r.verdict === 'ESCALATE' ? 'principal' : 'host' };
  }
}
module.exports = { Evaluator };
