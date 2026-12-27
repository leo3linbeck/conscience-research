'use strict';
const { ownState } = require('./state-owner');
const { Ledger } = require('./ledger');
const { Approvals } = require('./approvals');
const { Evaluator } = require('./evaluator');
const { Dispatcher } = require('./dispatch');
const { createDarwinClock } = require('./clock');

// Trusted bootstrap only. No socket, HTTP endpoint, UI, or authentication shortcut.
// installPrincipalPort must deliver its capability exclusively to a protected
// principal transport. It is intentionally absent from the returned host facade.
function createService({ directory, principalId, clock, local, budgets, s0, execute, refresh, installPrincipalPort = () => {} }) {
  clock = clock ?? createDarwinClock();
  clock.now();
  const owner = ownState(directory);
  let closed = false, busy = 0;
  const pending = new Map();
  const ensureOpen = () => { if (closed) throw Error('service closed'); owner.assertOwned(); };
  const operation = async fn => {
    ensureOpen(); busy++;
    try { return await fn(); } finally { busy--; }
  };
  try {
    const ledger = new Ledger(owner.file, { assertOwned: owner.assertOwned });
    const authority = Object.freeze({});
    const approvals = new Approvals({ principalId, authority, clock, ledger });
    const evaluator = new Evaluator({ local, s0, ledger, clock, budgets });
    const dispatcher = new Dispatcher({ evaluator, approvals, ledger, execute, refresh });
    installPrincipalPort(Object.freeze({
      pending() { ensureOpen(); approvals.sweep(); return structuredClone([...pending.values()]); },
      decide(requestId, verdict) {
        return operation(async () => {
          const result = pending.get(requestId);
          if (!result) throw Error('unknown request');
          const grant = approvals.decide(authority, result.challenge, verdict);
          pending.delete(requestId);
          if (!grant) return { verdict: 'REJECT', disposition: 'unexecuted' };
          const executed = await dispatcher.resume(grant);
          return { verdict: 'APPROVE', disposition: executed.disposition };
        });
      },
      close() {
        ensureOpen();
        if (busy) throw Error('service busy');
        ledger.append({ type: 'service-closed' });
        closed = true; owner.release();
      },
    }));
    return Object.freeze({
      submit(input, { beforeDispatch } = {}) {
        return operation(async () => {
          if (input.principalId !== principalId) throw Error('wrong principal');
          const result = await dispatcher.submit(input, { beforeDispatch });
          if (result.challenge) pending.set(result.challenge.requestId, { call: result.call, challenge: result.challenge });
          // No nonce, execution grant, backend, ledger, or authority crosses to host.
          return { callId: result.call.callId, verdict: result.verdict, disposition: result.disposition || (result.verdict === 'ESCALATE' ? 'pending' : 'unexecuted') };
        });
      },
    });
  } catch (error) { closed = true; owner.release(); throw error; }
}
module.exports = { createService };
