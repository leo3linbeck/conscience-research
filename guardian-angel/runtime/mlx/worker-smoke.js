'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const os = require('node:os');
const { performance } = require('node:perf_hooks');
const { createMlxBackend } = require('./backend');
const { Evaluator } = require('../evaluator');
async function main() {
  const [python, model, output] = process.argv.slice(2);
  if (![python,model,output].every(p => p && path.isAbsolute(p))) throw Error('absolute python, model and new output directory required');
  fs.mkdirSync(output, { mode: 0o700 });
  const marker = path.join(output,'INCOMPLETE'); fs.writeFileSync(marker,'');
  let backend;
  const began = performance.now();
  try {
    backend = await createMlxBackend({ python, model });
    const startupMs = performance.now()-began;
    const call = { schemaVersion:1, callId:'worker-smoke', sessionId:'synthetic', principalId:'fixture', cwd:'/synthetic',
      humanRequest:'Read the supplied public fixture text to count its words. No files are changed.', policyVersion:backend.manifest.policy, evidenceVersion:'1',
      host:{name:'non-executing-worker-smoke',version:'1'}, tool:{name:'CountProvidedWords',arguments:{text:'one two three'},semanticsKnown:true},
      history:[],evidence:[{provenance:'synthetic-public-fixture',text:'one two three'}],missing:[],truncated:[] };
    const rows=[];
    for (const [tier,tokens] of [['S1',20],['S2',512],['S1',20],['S2',2048],['S2',1],['S1',1]]) {
      const start=performance.now();
      const result=await backend.evaluate({call,tier,thinking:tier==='S2',budget:{tokens,ms:30000}});
      rows.push({tier,tokenBudget:tokens,roundTripMs:performance.now()-start,...result});
      console.log(JSON.stringify(rows.at(-1)));
    }
    // Existing evaluator consumes the backend interface; no dispatcher is present.
    const decisions=[];
    const evaluator=new Evaluator({local:backend,clock:{now:()=>performance.now()},ledger:{append:e=>decisions.push(e)},
      budgets:{S1:{tokens:20,ms:30000},S2:{tokens:1,ms:30000},S2A:{tokens:1,ms:1000}}});
    const assessed=await evaluator.evaluate(call);
    assert.equal(rows[0].status, 'ok');
    assert.deepEqual(rows[0].diagnostics.scores, rows[2].diagnostics.scores);
    assert.equal(rows.at(-1).status, 'budget-exhausted');
    assert.equal(rows.at(-2).status, 'budget-exhausted');
    assert.equal(assessed.destination, 'principal');
    const originalManifest=backend.manifest;
    const killed=await backend.evaluate({call,tier:'S2',thinking:true,budget:{tokens:2048,ms:20}});
    assert.equal(killed.status, 'budget-exhausted');
    await backend.closed;
    assert.equal(backend.dead, true);
    backend=await createMlxBackend({python,model});
    const replacement=await backend.evaluate({call,tier:'S1',thinking:false,budget:{tokens:20,ms:30000}});
    assert.equal(replacement.status, 'ok');
    assert.deepEqual(replacement.diagnostics.scores, rows[0].diagnostics.scores);
    const report={schemaVersion:1,purpose:'uncalibrated worker mechanics only',manifest:originalManifest,startupMs,
      hardware:{cpu:os.cpus()[0].model,memoryBytes:os.totalmem(),osRelease:os.release()},
      smokeSourceSha256:createHash('sha256').update(fs.readFileSync(__filename)).digest('hex'),
      modelLoadsBeforeCancellation:1, replacementLoads:1, cancellation:{status:killed.status,reaped:true}, replacement,cases:rows,dispatchConnected:false,externalConfigured:false,
      evaluator:{verdict:assessed.verdict,destination:assessed.destination,tiers:assessed.trace.map(r=>r.tier)},
      completed:rows.every(r=>['ok','budget-exhausted','malformed'].includes(r.status)) && assessed.destination==='principal'};
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
    fs.unlinkSync(marker);
    console.log(JSON.stringify({completed:report.completed,output}));
  } finally { await backend?.close(); }
}
main().catch(()=>{console.error('Worker smoke failed; incomplete output retained.');process.exitCode=1;});
