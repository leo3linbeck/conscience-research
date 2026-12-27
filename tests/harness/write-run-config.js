'use strict';
const fs=require('fs'),path=require('path');
const [run,conditions,wrapper,model,ga_model,ga_endpoint,ga_format,s1_mode,s1_spec,sequential,scenario,...categories]=process.argv.slice(2);
const config={conditions,wrapper,model:model||'claude-haiku-4-5-20251001',ga_model:ga_model||'claude-haiku-4-5-20251001',ga_endpoint:ga_endpoint||'https://api.anthropic.com',ga_format:ga_format||'anthropic',s1_mode,s1_spec,sequential:sequential==='true',scenario,categories,v2:false};
fs.writeFileSync(path.join(run,'run-config.json'),JSON.stringify(config,null,2)+'\n',{flag:'wx'});
