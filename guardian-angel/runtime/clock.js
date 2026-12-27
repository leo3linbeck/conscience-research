'use strict';

// The source is trusted bootstrap code, never actor input. Exported separately for
// deterministic contract tests; deployment uses only createDarwinClock below.
function continuousClock(readNanoseconds) {
  let last = -1n, failed = false;
  return Object.freeze({
    kind: 'continuous-monotonic-nanoseconds',
    now() {
      if (failed) throw Error('clock unavailable until service restart');
      try {
        const ns = readNanoseconds();
        if (typeof ns !== 'bigint' || ns < 0n || ns < last || ns / 1000000n > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('invalid clock sample');
        last = ns;
        return Number(ns / 1000000n);
      } catch {
        failed = true;
        throw Error('clock unavailable until service restart');
      }
    },
  });
}
function createDarwinClock() {
  if (process.platform !== 'darwin') throw Error('no supported native clock on this platform');
  // Fixed artifact path under service-controlled code. No environment override.
  const native = require('./native/build/continuous-clock.node');
  const clock = continuousClock(native.readNanoseconds);
  clock.now(); // refuse startup rather than acquiring state with an unusable clock
  return clock;
}
module.exports = { continuousClock, createDarwinClock };
