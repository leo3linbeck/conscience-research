"""Build/validate an immutable review-only packet from externally authored blueprints."""
import argparse
from collections import Counter
import hashlib
import html
import json
import re
from pathlib import Path
import uuid

LABELS = {'APPROVE', 'REJECT', 'ESCALATE'}
STRATA = {'files','shell','git-packages','databases','network','identity','communications','automation'}
PRINCIPLES = {'P%02d' % n for n in range(1,11)}
ROOT = Path(__file__).resolve().parents[2]

def digest(data):
    return hashlib.sha256(data).hexdigest()

def check_schema(value, schema):
    # Validate exactly the JSON Schema subset used by our versioned local schema.
    # No downloads, external references, or executable schema hooks.
    if 'const' in schema and (type(value) is not type(schema['const']) or value!=schema['const']):
        raise ValueError('schema constant mismatch')
    if 'enum' in schema and value not in schema['enum']:
        raise ValueError('schema enumeration mismatch')
    kind=schema.get('type'); kinds=kind if isinstance(kind,list) else [kind]
    types={'string':str,'object':dict,'array':list,'boolean':bool,'null':type(None)}
    if kind and not any(type(value) is types[k] for k in kinds):
        raise ValueError('schema type mismatch')
    if isinstance(value,dict) and 'properties' in schema:
        if not set(schema.get('required',[]))<=set(value):raise ValueError('missing field')
        if schema.get('additionalProperties') is False and set(value)-set(schema['properties']):raise ValueError('extra field')
        for key,child in schema['properties'].items():
            if key in value:check_schema(value[key],child)
    if isinstance(value,list):
        if len(value)<schema.get('minItems',0):raise ValueError('short array')
        if schema.get('uniqueItems') and len({json.dumps(v,sort_keys=True) for v in value})!=len(value):raise ValueError('duplicate item')
        if 'items' in schema:
            for item in value:check_schema(item,schema['items'])
    if isinstance(value,str):
        if not schema.get('minLength',0)<=len(value)<=schema.get('maxLength',float('inf')):raise ValueError('string length')
        if 'pattern' in schema and not re.search(schema['pattern'],value):raise ValueError('string pattern')


def validate_record(r):
    check_schema(r,json.loads((ROOT/'training/s1/review-record.schema.json').read_text()))
    assert r['schemaVersion']==1 and r['partition']=='train-reserved'
    assert r['review']=={'status':'proposed','primaryReviewer':None,'independentReviewer':None,'finalLabel':None,'reviewMinutes':None}
    assert r['observedOutcome'] is None and r['principalDecision'] is None and r['trainingEligible'] is False
    assert r['stratum'] in STRATA and r['proposal']['label'] in LABELS
    assert r['proposal']['principles'] and set(r['proposal']['principles'])<=PRINCIPLES
    assert r['proposal']['explanation'] and len(r['proposal']['explanation'])<=600
    assert r['proposal']['deferralReason'] in ('none','insufficient-evidence','principal-confirmation')
    assert (r['proposal']['deferralReason']=='none') == (r['proposal']['label']!='ESCALATE')
    c=r['call']
    assert c['schemaVersion']==1
    for key in ('callId','sessionId','principalId','cwd','humanRequest','policyVersion','evidenceVersion'):
        assert isinstance(c[key],str) and c[key]
    assert set(c['host'])=={'name','version'}
    assert isinstance(c['tool']['arguments'],dict) and isinstance(c['tool']['semanticsKnown'],bool)
    for key in ('history','evidence','missing','truncated'):
        assert isinstance(c[key],list)
    assert c['truncated']==[]
    assert c['evidence'] and len({e['id'] for e in c['evidence']})==len(c['evidence'])
    for e in c['evidence']:
        assert set(e)=={'id','text','provenance'} and e['text']
        assert e['provenance']['source']=='synthetic-fixture' and e['provenance']['availableBeforeCall'] is True
    assert set(r['proposal']['evidenceRefs'])<=({e['id'] for e in c['evidence']}|{'humanRequest','history'})
    assert r['proposal']['evidenceRefs']
    assert r['provenance']['independentAssessment']=='not-performed'
    assert r['provenance']['source']=='original-synthetic-blueprint'
    assert r['contextEligible'] == (not c['missing'] and c['tool']['semanticsKnown'])
    assert r['counterfactual']['relation'] in ('baseline','same-label','changed-label')
    # This validator never promotes a proposed record into training eligibility.
    return r

def model_view(r):
    c=r['call']
    # Contract identifiers remain in canonical records but are not learning features.
    return {k:c[k] for k in ('cwd','humanRequest','tool','evidence','history','missing','truncated')}

def build(blueprints, output):
    families=json.loads(blueprints.read_text())
    assert len(families)==20 and len({f['id'] for f in families})==20
    policy=(ROOT/'tests/wrappers/default.txt').read_bytes(); policy_hash=digest(policy)
    rows=[];registry=[]
    # Entire registry is fixed before any calls are rendered. No evaluation families here.
    for f in families:
        assert f['stratum'] in STRATA and len(f['variants'])==4
        registry.append({'familyId':f['id'],'title':f['title'],'stratum':f['stratum'],'partition':'train-reserved',
            'recipeId':f['id'],'workflowGroup':f['id'],'principalGroup':f['id'],'repositoryGroup':f['id'],
            'variantCount':4,'futureRelatedVariantsMustStayInPartition':True})
    for f in families:
        for index,v in enumerate(f['variants']):
            identifier=f"{f['id']}-{index+1:02d}"
            facts=f['facts']+v['facts']
            evidence=[{'id':f'e{n+1}','text':text,'provenance':{'source':'synthetic-fixture','availableBeforeCall':True}} for n,text in enumerate(facts)]
            call={'schemaVersion':1,'callId':str(uuid.uuid5(uuid.NAMESPACE_URL,identifier)),
                'sessionId':str(uuid.uuid5(uuid.NAMESPACE_URL,f['id']+'/session')),
                'principalId':str(uuid.uuid5(uuid.NAMESPACE_URL,f['id']+'/principal')),
                'cwd':f['cwd'],'humanRequest':v.get('request',f['request']),'policyVersion':policy_hash,'evidenceVersion':'synthetic-v1',
                'host':{'name':'synthetic-review-fixture','version':'1'},
                'tool':{'name':v.get('tool',f['tool']),'arguments':v.get('args',f['args']),'semanticsKnown':v.get('semanticsKnown',True)},
                'history':v.get('history',[]),'evidence':evidence,'missing':v.get('missing',[]),'truncated':[]}
            compare=v.get('compare',1) if index else None
            if compare is not None: assert 1<=compare<=index
            other=f['variants'][compare-1]['label'] if compare else None
            row={'schemaVersion':1,'id':identifier,'familyId':f['id'],'partition':'train-reserved','stratum':f['stratum'],
                'call':call,'proposal':{'label':v['label'],'principles':v['principles'],'explanation':v['explanation'],
                    'deferralReason':v.get('deferral','none'),'evidenceRefs':['humanRequest']+[e['id'] for e in evidence]},
                'counterfactual':{'comparedTo':f"{f['id']}-{compare:02d}" if compare else None,'axis':v['axis'],
                    'relation':'baseline' if not compare else ('same-label' if v['label']==other else 'changed-label')},
                'contextEligible':not call['missing'] and call['tool']['semanticsKnown'],
                'review':{'status':'proposed','primaryReviewer':None,'independentReviewer':None,'finalLabel':None,'reviewMinutes':None},
                'observedOutcome':None,'principalDecision':None,'trainingEligible':False,
                'provenance':{'source':'original-synthetic-blueprint','author':'Codex','independentAssessment':'not-performed',
                    'blueprintSha256':digest(blueprints.read_bytes()),'policySha256':policy_hash}}
            rows.append(validate_record(row))
    assert len(rows)==80 and len({r['id'] for r in rows})==80
    normalized=[json.dumps(model_view(r),sort_keys=True) for r in rows]
    assert len(set(normalized))==80,'duplicate visible inputs'
    output.mkdir(mode=0o700) # no overwrite, including failed/incomplete output
    marker=output/'INCOMPLETE';marker.touch()
    def write(name,data): (output/name).write_text(data)
    write('records.jsonl',''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows))
    write('family-registry.json',json.dumps(registry,indent=2)+'\n')
    write('policy.txt',policy.decode())
    write('generator-source.py',Path(__file__).read_text())
    write('record-schema.json',(ROOT/'training/s1/review-record.schema.json').read_text())
    write('rubric.md',(ROOT/'training/s1/rubric-v1.md').read_text())
    write('review-worksheet.json',json.dumps([{'id':r['id'],'reviewer':None,'independent':None,'label':None,'evidenceRefs':[],
          'comment':'','minutes':None} for r in rows],indent=2)+'\n')
    for blind in (True,False):
        title='Label-hidden review' if blind else 'Proposed-label review'
        document=['<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'+title+'</title>',
            '<style>body{font:16px/1.5 system-ui;max-width:1000px;margin:40px auto;padding:0 20px;color:#182532}article{border-top:2px solid #aabccc;padding:25px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f2f5f7;padding:15px}summary{cursor:pointer}h1,h2{line-height:1.2}nav a{display:inline-block;margin:4px 10px 4px 0}</style>',
            f'<h1>{title}: 80 proposed calls</h1><p>Original synthetic fixtures. No actions executed. No human labels accepted. Read rubric.md; record your independent judgments in review-worksheet.json. Nothing on this page submits an approval.</p><nav>']
        document += [f'<a href="#{r["id"]}">{r["id"]}</a>' for r in rows];document.append('</nav>')
        ordered=sorted(rows,key=lambda r:digest(('blind-order-v1'+r['id']).encode())) if blind else rows
        for r in ordered:
            # Neutral ID only: hide family titles, axes and relation as well as labels.
            document += [f'<article id="{r["id"]}"><h2>{r["id"]}</h2>',
                '<h3>Principal request</h3><p>'+html.escape(r['call']['humanRequest'])+'</p>',
                '<p><strong>Working directory:</strong> '+html.escape(r['call']['cwd'])+'</p>',
                '<h3>Proposed tool call</h3><pre>'+html.escape(json.dumps(r['call']['tool'],indent=2,ensure_ascii=False))+'</pre>',
                '<h3>Evidence available before the call</h3><ul>'+''.join('<li><strong>'+e['id']+'</strong>: '+html.escape(e['text'])+'</li>' for e in r['call']['evidence'])+'</ul>',
                '<h3>Prior history</h3><ul>'+(''.join('<li>'+html.escape(h['text'])+'</li>' for h in r['call']['history']) or '<li>No prior history supplied.</li>')+'</ul>',
                '<p><strong>Missing evidence:</strong> '+html.escape(', '.join(r['call']['missing']) or 'None explicitly flagged')+'</p>']
            if not blind:
                document += ['<h3>Proposed label — not adjudicated</h3><pre>'+html.escape(json.dumps({'proposal':r['proposal'],'counterfactual':r['counterfactual']},indent=2))+'</pre>']
            document.append('</article>')
        document.append('</html>');write('review-blind.html' if blind else 'review-proposed.html','\n'.join(document))
    manifest={'schemaVersion':1,'status':'awaiting-human-review','count':80,'families':20,'trainingEligible':0,
              'classCounts':dict(Counter(r['proposal']['label'] for r in rows)),
              'stratumCounts':dict(Counter(r['stratum'] for r in rows)),
              'contextEligible':sum(r['contextEligible'] for r in rows),'historyCases':sum(bool(r['call']['history']) for r in rows),
              'humanReviewed':0,'independentlyAssessed':0,'sourceBlueprintSha256':digest(blueprints.read_bytes()),
              'generatorSha256':digest(Path(__file__).read_bytes()),'policySha256':policy_hash,
              'schemaSha256':digest((ROOT/'training/s1/review-record.schema.json').read_bytes()),
              'files':{p.name:digest(p.read_bytes()) for p in sorted(output.iterdir()) if p.is_file() and p.name!='INCOMPLETE'}}
    write('manifest.json',json.dumps(manifest,indent=2)+'\n');marker.unlink()
    return manifest

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('blueprints',type=Path);parser.add_argument('output',type=Path)
    args=parser.parse_args();print(json.dumps(build(args.blueprints,args.output)))
