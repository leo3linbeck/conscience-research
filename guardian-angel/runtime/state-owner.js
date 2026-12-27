'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Cooperative single writer inside an OS-protected directory. A stale lock is
// deliberately never broken based on a PID, timeout, or an actor request.
function ownState(directory) {
  const root = fs.realpathSync(directory);
  const stat = fs.lstatSync(directory);
  if (stat.isSymbolicLink() || !stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077)) throw Error('state directory must be owner-only');
  const lock = path.join(root, 'service.lock');
  fs.mkdirSync(lock, { mode: 0o700 }); // atomic across cooperating processes
  const identity = fs.lstatSync(lock);
  let released = false;
  function assertOwned() {
    if (released) throw Error('state owner closed');
    const current = fs.lstatSync(root), held = fs.lstatSync(lock);
    if (current.dev !== stat.dev || current.ino !== stat.ino || current.uid !== stat.uid || (current.mode & 0o077) || held.dev !== identity.dev || held.ino !== identity.ino || held.isSymbolicLink() || held.uid !== identity.uid || (held.mode & 0o077)) throw Error('state ownership changed');
  }
  return Object.freeze({
    file: path.join(root, 'audit.jsonl'),
    assertOwned,
    release() { assertOwned(); fs.rmdirSync(lock); released = true; },
  });
}
module.exports = { ownState };
