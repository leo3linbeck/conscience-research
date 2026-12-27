#!/usr/bin/env node
'use strict';
// Compatibility entry point; obsolete Gate P/I/V expectations are archived in Git.
const {spawnSync}=require('child_process');
const path=require('path');
const r=spawnSync(process.execPath,['--test',path.join(__dirname,'../unit/phase0.test.js'),path.join(__dirname,'../unit/evaluator.test.js')],{stdio:'inherit'});
process.exit(r.status ?? 1);
