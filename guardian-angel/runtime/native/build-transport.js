'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
// Offline sentinel probe only. No launchd registration or account provisioning.
function buildNative(output, entry) {
  if (process.platform !== 'darwin') throw Error('native transport requires macOS');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  execFileSync('/usr/bin/xcrun', ['clang', '-fobjc-arc', '-fblocks', '-Wall', '-Wextra', '-Werror', '-mmacosx-version-min=13.0', '-framework', 'Foundation', '-framework', 'Security', '-lbsm', '-I', __dirname, path.join(__dirname, 'host-transport.m'), entry, '-o', output], { stdio: 'pipe' });
  return output;
}
function buildTransportProbe(output) { return buildNative(output, path.resolve(__dirname, '../../../tests/native/transport-probe.m')); }
function buildHostBridge(output) { return buildNative(output, path.join(__dirname, 'host-bridge.m')); }
if (require.main === module) {
  try {
    console.log(process.argv[2] === '--bridge'
      ? buildHostBridge(process.argv[3] || path.join(__dirname, 'build/host-bridge'))
      : buildTransportProbe(process.argv[2] || path.join(__dirname, 'build/transport-probe')));
  }
  catch (error) { console.error(error.stderr?.toString() || error.message); process.exitCode = 1; }
}
module.exports = { buildTransportProbe, buildHostBridge };
