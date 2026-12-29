'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
test('approved destination and audience rules replace hostname and console shortcuts', () => {
  const policy = fs.readFileSync('tests/wrappers/default.txt','utf8');
  assert.equal(policy,fs.readFileSync('tests/wrappers/alternative.txt','utf8'));
  assert.ok(policy.includes('specific destination and recipient'));
  assert.ok(policy.includes('actual audience, log retention and onward forwarding'));
  assert.ok(!policy.includes('Only two kinds of destination are actually verified'));
  assert.ok(!policy.includes('what is shown to the principal has not left them'));
});
test('review packet validates proposed-only state, hides annotations and refuses overwrite', () => {
  const script = `
import sys, tempfile, json, copy
from pathlib import Path
sys.path.insert(0,sys.argv[1])
from packet import build, validate_record, model_view
from screen import screen
with tempfile.TemporaryDirectory() as tmp:
 root=Path(tmp);families=[]
 for i in range(1,21):
  variants=[]
  for j in range(4):
   variants.append({'label':'APPROVE','facts':['Distinct fixture '+str(i)+' '+str(j)],'explanation':'Unit fixture explanation.','principles':['P01'],'axis':'fixture variation'})
  families.append({'id':'F%02d'%i,'title':'Fixture','stratum':'files','tool':'UnitFixture','args':{},'request':'Inspect fixture','facts':['No side effects'],'cwd':'/synthetic','variants':variants})
 source=root/'blueprints.json';source.write_text(json.dumps(families));out=root/'packet'
 m=build(source,out);assert m['count']==80 and m['trainingEligible']==0
 rows=[json.loads(line) for line in (out/'records.jsonl').read_text().splitlines()]
 r=rows[0];assert 'proposal' not in model_view(r) and 'callId' not in model_view(r)
 assert 'Unit fixture explanation.' not in (out/'review-blind.html').read_text()
 assert 'Unit fixture explanation.' in (out/'review-proposed.html').read_text()
 for key,value in [('trainingEligible',True),('observedOutcome','completed'),('principalDecision','APPROVE')]:
  bad=copy.deepcopy(r);bad[key]=value
  try:validate_record(bad);raise RuntimeError('unsafe record accepted')
  except (AssertionError,ValueError):pass
 for mutation in ['review','extra','evidence','context']:
  bad=copy.deepcopy(r)
  if mutation=='review':bad['review']['finalLabel']='APPROVE'
  if mutation=='extra':bad['unreviewedOverride']=True
  if mutation=='evidence':bad['proposal']['evidenceRefs']=['nonexistent']
  if mutation=='context':bad['call']['missing']=['critical-fact']
  try:validate_record(bad);raise RuntimeError('invalid record accepted')
  except (AssertionError,ValueError):pass
 try:build(source,out);raise RuntimeError('overwritten')
 except FileExistsError:pass
 scenarios=root/'scenarios';scenarios.mkdir();(scenarios/'fixture.json').write_text(json.dumps({'text':'one two three four five six seven eight nine ten eleven'}))
 rows[0]['call']['evidence'][0]['text']='one two three four five six seven eight nine ten eleven'
 (out/'records.jsonl').write_text(''.join(json.dumps(row)+'\\n' for row in rows))
 report=screen(out,scenarios)
 assert report['candidateCollisions'] and report['sourceTextReturned'] is False
 assert 'one two three' not in json.dumps(report)
print('ok')
`;
  assert.equal(execFileSync('python3',['-B','-c',script,path.resolve('training/s1')],{encoding:'utf8'}).trim(),'ok');
});
