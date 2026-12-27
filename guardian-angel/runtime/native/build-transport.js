'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
// Offline sentinel probe only. No launchd registration or account provisioning.
function buildTransportProbe(output) {
  if (process.platform !== 'darwin') throw Error('native transport requires macOS');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  execFileSync('/usr/bin/xcrun', ['clang', '-fobjc-arc', '-fblocks', '-Wall', '-Wextra', '-Werror', '-mmacosx-version-min=13.0', '-framework', 'Foundation', '-framework', 'Security', '-lbsm', '-I', __dirname, path.join(__dirname, 'host-transport.m'), path.resolve(__dirname, '../../../tests/native/transport-probe.m'), '-o', output], { stdio: 'pipe' });
  return output;
}
if (require.main === module) {
  try { console.log(buildTransportProbe(process.argv[2] || path.join(__dirname, 'build/transport-probe'))); }
  catch (error) { console.error(error.stderr?.toString() || error.message); process.exitCode = 1; }
}
module.exports = { buildTransportProbe };
