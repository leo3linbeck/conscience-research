'use strict';

// Trusted adapter contract, not a network server or human authentication method.
// authenticate must obtain peer evidence from the OS transport, never the payload.
function createAdmission({ actorUid, principalUid, serviceUid, authenticate, host, principal }) {
  if (![actorUid, principalUid, serviceUid].every(uid => Number.isSafeInteger(uid) && uid > 0) || new Set([actorUid, principalUid, serviceUid]).size !== 3 || typeof authenticate !== 'function') throw Error('separate trusted identities required');
  return Object.freeze({
    async receive(connection, request) {
      request = structuredClone(request);
      // Authenticate each message; a prior connection check is not enough after
      // peer replacement, revocation, or an invalidated signature requirement.
      const peer = await authenticate(connection);
      if (!peer || peer.kernelVerified !== true || peer.revoked === true) throw Error('unverified peer');
      if (!request || request.schemaVersion !== 1) throw Error('invalid request');
      if (peer.uid === actorUid) {
        if (request.method !== 'submit' || Object.keys(request).some(k => !['schemaVersion', 'method', 'call'].includes(k))) throw Error('host operation denied');
        return host.submit(request.call);
      }
      if (peer.uid === principalUid && peer.principalClientVerified === true && peer.interactionProtected === true) {
        if (request.method === 'pending' && Object.keys(request).every(k => ['schemaVersion', 'method'].includes(k))) return principal.pending();
        if (request.method === 'decide' && Object.keys(request).every(k => ['schemaVersion', 'method', 'requestId', 'verdict'].includes(k)) && typeof request.requestId === 'string' && ['APPROVE', 'REJECT'].includes(request.verdict)) return principal.decide(request.requestId, request.verdict);
      }
      throw Error('principal operation denied');
    },
  });
}
module.exports = { createAdmission };
