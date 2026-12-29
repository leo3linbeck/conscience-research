'use strict';
const path = require('node:path');
const { WorkerClient } = require('./worker-client');
async function createMlxBackend({ python, model, startupMs = 60000 }) {
  if (process.platform !== 'darwin' || ![python, model].every(p => typeof p === 'string' && path.isAbsolute(p))) throw Error('absolute local paths on macOS required');
  const worker = new WorkerClient('/usr/bin/sandbox-exec', ['-p', '(version 1)(allow default)(deny network*)',
    python, '-B', path.join(__dirname, 'worker.py'), '--model', model], {
    startupMs,
    env: { ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1', HF_HUB_DISABLE_IMPLICIT_TOKEN: '1' },
  });
  await worker.ready;
  return worker;
}
module.exports = { createMlxBackend };
