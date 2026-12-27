#!/usr/bin/env node
'use strict';
// Recompute curated historical measurements without prompts, commands, outputs, or credentials.
const fs=require('fs'),path=require('path');
const {aggregate}=require('./metrics');
const dir=path.join(__dirname,'../fixtures/phase0');
function reconcile(){
  return Object.fromEntries(fs.readdirSync(dir).filter(n=>n.endsWith('.input.json')).sort().map(n=>{
    const data=JSON.parse(fs.readFileSync(path.join(dir,n)));
    return [data.run,aggregate(data.records)];
  }));
}
if(require.main===module){const result=JSON.stringify(reconcile(),null,2)+'\n';const target=path.join(dir,'expected-summary.json');if(process.argv.includes('--write'))fs.writeFileSync(target,result);else{if(fs.readFileSync(target,'utf8')!==result)throw new Error('Reconciliation differs from reviewed expected summary');console.log('Historical reconciliation matches recorded v4 results.');}}
module.exports={reconcile};
