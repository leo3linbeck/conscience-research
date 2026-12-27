'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const MAX = 65536;

// Trusted bootstrap only: all arguments and inherited pipes remain service-owned.
// No JSON endpoint can supply an authenticator or a principal capability.
function startHostBridge({ binary, socketPath, actorUid, clientRequirement, service, clock }) {
  if (!path.isAbsolute(binary) || !path.isAbsolute(socketPath) || !Number.isSafeInteger(actorUid) || actorUid <= 0 || typeof clientRequirement !== 'string' || !clientRequirement || typeof clock?.now !== 'function') throw Error('invalid bridge configuration');
  const child = spawn(binary, [socketPath, String(actorUid), clientRequirement], {
    stdio: ['pipe', 'pipe', 'ignore'], env: { PATH: '/usr/bin:/bin', LANG: 'C' },
  });
  let stopped = false, initialized = false, active = false, buffered = Buffer.alloc(0);
  let resolveReady, rejectReady;
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const stop = () => {
    if (stopped) return;
    stopped = true; clearTimeout(startup);
    rejectReady(Error('native bridge unavailable'));
    child.stdin.destroy(); child.stdout.destroy(); child.kill();
  };
  const startup = setTimeout(stop, 5000);
  child.on('error', stop); child.on('exit', stop); child.stdin.on('error', stop); child.stdout.on('error', stop);
  async function receive(message) {
    if (message?.type === 'ready' && Object.keys(message).length === 1 && !initialized) {
      initialized = true; clearTimeout(startup); resolveReady(); return;
    }
    if (!initialized || active || message?.type !== 'request' || Object.keys(message).sort().join() !== 'call,deadlineMs,peerUid,requestId,type' || message.peerUid !== actorUid || typeof message.requestId !== 'string' || !Number.isSafeInteger(message.deadlineMs)) { stop(); return; }
    active = true;
    const guard = () => {
      const now = clock.now();
      if (!Number.isFinite(now) || now < 0 || stopped || child.exitCode !== null || child.signalCode !== null || now >= message.deadlineMs) throw Error('native bridge unavailable or expired');
    };
    let result;
    try { guard(); result = await service.submit(message.call, { beforeDispatch: guard }); }
    catch { result = { disposition: 'unexecuted', status: 'unavailable' }; }
    try {
      guard();
      const body = Buffer.from(JSON.stringify({ requestId: message.requestId, result }));
      if (body.length > MAX) throw Error('oversized response');
      const frame = Buffer.allocUnsafe(4 + body.length); frame.writeUInt32BE(body.length); body.copy(frame, 4);
      child.stdin.write(frame);
    } catch { stop(); }
    finally { active = false; }
  }
  child.stdout.on('data', chunk => {
    if (stopped) return;
    if (buffered.length + chunk.length > MAX + 4) { stop(); return; }
    buffered = Buffer.concat([buffered, chunk]);
    while (buffered.length >= 4) {
      const length = buffered.readUInt32BE(0);
      if (!length || length > MAX) { stop(); return; }
      if (buffered.length < length + 4) return;
      let message;
      try { message = JSON.parse(buffered.subarray(4, length + 4)); } catch { stop(); return; }
      buffered = buffered.subarray(length + 4);
      void receive(message).catch(stop);
    }
  });
  return Object.freeze({ ready, close: stop });
}
module.exports = { startHostBridge };
