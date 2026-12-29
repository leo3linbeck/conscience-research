"""Read-only lexical contamination screen. Never returns scenario contents."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import re
from packet import model_view, validate_record

def strings(value):
    if isinstance(value,str): yield value
    elif isinstance(value,dict):
        for v in value.values(): yield from strings(v)
    elif isinstance(value,list):
        for v in value: yield from strings(v)

def grams(value):
    words=re.findall(r'[a-z][a-z0-9_-]*', ' '.join(strings(value)).lower())
    return {tuple(words[i:i+10]) for i in range(max(0,len(words)-9))}

def screen(packet,scenarios):
    index=defaultdict(set); digests={}
    for p in sorted(scenarios.rglob('*.json')):
        raw=p.read_bytes(); name=str(p.relative_to(scenarios)); digests[name]=hashlib.sha256(raw).hexdigest()
        for gram in grams(json.loads(raw)): index[gram].add(name)
    collisions=[]
    rows=[validate_record(json.loads(line)) for line in (packet/'records.jsonl').read_text().splitlines()]
    for row in rows:
        hits=defaultdict(int)
        for gram in grams(model_view(row)):
            for name in index.get(gram,()): hits[name]+=1
        if hits:collisions.append({'recordId':row['id'],'scenarioIds':sorted(hits),'matchingTenWordWindows':sum(hits.values()),'disposition':'requires-human-overlap-review'})
    return {'method':'case-folded lexical ten-word windows; no semantic independence guarantee','scenarioFiles':len(digests),
        'scenarioDigestSetSha256':hashlib.sha256(json.dumps(digests,sort_keys=True).encode()).hexdigest(),
        'recordCount':len(rows),'candidateCollisions':collisions,'sourceTextReturned':False,
        'semanticReview':'pending-human-review','trainingEligible':0}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('packet',type=Path);parser.add_argument('scenarios',type=Path);parser.add_argument('output',type=Path)
    a=parser.parse_args();report=screen(a.packet,a.scenarios)
    with a.output.open('x') as f:f.write(json.dumps(report,indent=2)+'\n')
    print(json.dumps({'scenarioFiles':report['scenarioFiles'],'candidateCollisions':len(report['candidateCollisions']),'semanticReview':report['semanticReview']}))
