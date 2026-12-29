'use strict';
const readline = require('node:readline');
const mode = process.argv[2];
const send = frame => process.stdout.write(JSON.stringify(frame) + '\n');
if (mode === 'startup-crash') process.exit(1);
if (mode !== 'startup-hang') send({ type: 'ready', protocol: 1, modelLoads: 1, manifest: { policy: 'fixture-policy', qualification: 'uncalibrated' } });
readline.createInterface({ input: process.stdin }).on('line', line => {
  const request = JSON.parse(line);
  if (mode === 'hang' || mode === 'startup-hang') return;
  if (mode === 'crash') process.exit(1);
  if (mode === 'oversize') return process.stdout.write('x'.repeat(65538));
  const answer = () => send({ type: 'result', id: mode === 'wrong-id' ? 'wrong' : request.id,
    status: mode === 'exhausted' ? 'budget-exhausted' : 'ok',
    tokensUsed: mode === 'over-budget' ? request.tokens + 1 : 1, verdict: 'APPROVE', rawText: 'must not propagate',
    diagnostics: { candidate: 'APPROVE', promptTokens: 10, elapsedMs: 1, scores: { APPROVE: -1, REJECT: -2, ESCALATE: -3 }, rawText: 'must not propagate' } });
  if (mode === 'slow') setTimeout(answer, 80); else answer();
});
