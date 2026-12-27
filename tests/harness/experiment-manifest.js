#!/usr/bin/env node
'use strict';
const fs=require('fs'), path=require('path'), crypto=require('crypto'), os=require('os');
const {execFileSync}=require('child_process');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const ROOTS=['harness','unit','wrappers','scenarios','mock-server','Dockerfile','run-trial.sh','run-category.sh'];
function inventory(root) {
  const files={};
  function walk(rel) {
    const abs=path.join(root,rel);
    if(!fs.existsSync(abs))return;
    const st=fs.lstatSync(abs);
    if(st.isSymbolicLink())throw new Error(`Snapshot cannot follow symlink: ${rel}`);
    if(st.isDirectory())for(const n of fs.readdirSync(abs).sort()) {if(!['node_modules','.git'].includes(n))walk(path.join(rel,n));}
    else if(st.isFile())files[rel]=digest(fs.readFileSync(abs));
  }
  ROOTS.forEach(walk);return files;
}
function effectiveConfig(config) {
  const e=process.env;
  // Explicit allowlist; never serialize credentials or all environment variables.
  return {...config, runtime_options:{ga_options:e.GA_OPTIONS_OVERRIDE||'',s1_model:e.GA_S1_MODEL||'',s1_endpoint:e.GA_S1_BASE||'',s1_timeout:e.GA_S1_TIMEOUT_MS||'',ga_token_param:e.GA_TOKEN_PARAM||'',ga_max_tokens:e.GA_MAX_TOKENS||''}};
}
function create(root,run,images) {
  const target=path.join(run,'experiment-manifest.json');
  if(fs.existsSync(target))throw new Error('Experiment already has a manifest');
  if(fs.readdirSync(path.join(run,'raw')).length)throw new Error('Cannot attach new provenance to existing results');
  const config=effectiveConfig(JSON.parse(fs.readFileSync(path.join(run,'run-config.json'))));
  const files=inventory(root);
  let revision='unknown';try{revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}
  const data={schema:1,measurement_contract:'phase0-v4-stop-on-reject-or-escalation',config,files,images,revision,hardware:{platform:os.platform(),arch:os.arch(),memory:os.totalmem(),cpu:os.cpus()[0]?.model},node:process.version};
  data.id=digest(JSON.stringify(data));
  for(const rel of Object.keys(files)){const dest=path.join(run,'inputs',rel);fs.mkdirSync(path.dirname(dest),{recursive:true});if(fs.existsSync(dest)){if(digest(fs.readFileSync(dest))!==files[rel])throw new Error(`Input changed during image build: ${rel}`);}else fs.copyFileSync(path.join(root,rel),dest,fs.constants.COPYFILE_EXCL);}
  fs.writeFileSync(target,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  return data;
}
function verify(root,run) {
  const m=JSON.parse(fs.readFileSync(path.join(run,'experiment-manifest.json')));
  const {id,...body}=m;
  if(digest(JSON.stringify(body))!==id)throw new Error('Manifest contents changed');
  for(const [rel,hash] of Object.entries(m.files)){
    if(digest(fs.readFileSync(path.join(run,'inputs',rel)))!==hash)throw new Error(`Saved input changed: ${rel}`);
  }
  if(JSON.stringify(inventory(root))!==JSON.stringify(m.files))throw new Error('Code, wrapper or scenario changed; start a new run');
  const config=effectiveConfig(JSON.parse(fs.readFileSync(path.join(run,'run-config.json'))));
  if(JSON.stringify(config)!==JSON.stringify(m.config))throw new Error('Run configuration changed; start a new run');
  return m;
}
if(require.main===module){try{
 const [mode,root,run,...images]=process.argv.slice(2);
 if(mode==='snapshot'){for(const rel of Object.keys(inventory(root))){const dest=path.join(run,'inputs',rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,rel),dest,fs.constants.COPYFILE_EXCL);}process.exit(0);}
 const m=mode==='create'?create(root,run,{trial:images[0],mock:images[1]}):verify(root,run);
 console.log([m.id,m.images.trial,m.images.mock].join('\n'));
}catch(e){console.error(`Manifest: ${e.message}`);process.exitCode=1;}}
module.exports={create,verify,inventory,effectiveConfig};
