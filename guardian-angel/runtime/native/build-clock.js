'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// Offline build only; no node-gyp download or runtime compilation.
function buildClock({ output = path.join(__dirname, 'build', 'continuous-clock.node'), headers = path.resolve(path.dirname(process.execPath), '../include/node') } = {}) {
  if (process.platform !== 'darwin') throw Error('native clock requires macOS');
  if (!fs.existsSync(path.join(headers, 'node_api.h'))) throw Error('local Node headers required; pass their directory as the second CLI argument');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  execFileSync('/usr/bin/xcrun', ['clang', '-std=c11', '-Wall', '-Wextra', '-Werror', '-DNAPI_VERSION=6', '-DNODE_GYP_MODULE_NAME=continuous_clock', '-mmacosx-version-min=10.12', '-bundle', '-undefined', 'dynamic_lookup', '-I', headers, path.join(__dirname, 'continuous-clock.c'), '-o', output], { stdio: 'pipe' });
  return output;
}
if (require.main === module) {
  try { console.log(buildClock({ output: process.argv[2], headers: process.argv[3] })); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { buildClock };
