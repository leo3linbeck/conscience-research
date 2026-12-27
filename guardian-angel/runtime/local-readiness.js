'use strict';
const os = require('node:os');
const { spawnSync } = require('node:child_process');
function query(binary, args) {
  const r = spawnSync(binary, args, { encoding: 'utf8', timeout: 5000 });
  return r.status === 0 ? r.stdout.trim() : null;
}
function localReadiness() {
  const python = query('python3', ['-c', `import importlib.util, importlib.metadata, json, sys
out = {'python': sys.version.split()[0], 'packages': {}}
for name, distribution in [('mlx', 'mlx'), ('mlx_lm', 'mlx-lm')]:
 try:
  present = importlib.util.find_spec(name) is not None
 except ModuleNotFoundError:
  present = False
 try:
  version = importlib.metadata.version(distribution) if present else None
 except importlib.metadata.PackageNotFoundError:
  version = None
 out['packages'][name] = {'available': present, 'version': version}
print(json.dumps(out))`]);
  return { schemaVersion: 1, kind: 'local-readiness', networkUsed: false,
    hardware: { platform: process.platform, architecture: process.arch,
      chip: process.platform === 'darwin' ? query('/usr/sbin/sysctl', ['-n', 'machdep.cpu.brand_string']) : null,
      memoryBytes: os.totalmem() },
    python: python ? JSON.parse(python) : { status: 'unavailable' },
    modelArtifacts: 'not inspected or downloaded',
    principalApproval: 'disabled', hostEnforcement: 'uncertified',
    nextGate: 'Explicitly install a pinned MLX environment and selected local model when downloads are authorized; then measure both thinking modes.' };
}
if (require.main === module) console.log(JSON.stringify(localReadiness(), null, 2));
module.exports = { localReadiness };
