'use strict';
// Explicit opt-in development command. Never called by npm test or GA dispatch.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const [python, model, output] = process.argv.slice(2);
if (process.platform !== 'darwin' || ![python, model, output].every(p => p && path.isAbsolute(p))) {
  console.error('Usage: node mode-probe.js /absolute/python /absolute/model /absolute/new-output');
  process.exit(2);
}
const result = spawnSync('/usr/bin/sandbox-exec', ['-p', '(version 1)(allow default)(deny network*)', python,
  path.join(__dirname, 'mode_probe.py'), '--model', model, '--output', output], {
  encoding: 'utf8', timeout: 240_000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
  env: { ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1', PYTHONDONTWRITEBYTECODE: '1' },
});
process.stdout.write(result.stdout || '');
process.stderr.write(result.stderr || '');
if (result.error) console.error('Probe failed or exceeded the total wall budget:', result.error.code);
process.exit(result.status === 0 ? 0 : 1);
