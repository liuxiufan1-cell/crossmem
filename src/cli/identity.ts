#!/usr/bin/env node
import {readFileSync,writeFileSync} from 'node:fs';
import {loadConfig} from '../config/loader.js';
import {refreshCatalog} from '../storage/identity-scan.js';
import {exportIdentities,importIdentities} from '../storage/identity.js';

const [operation,file]=process.argv.slice(2);
const cfg=loadConfig();
if(operation==='scan')console.log(await refreshCatalog(cfg));
else if(operation==='export'&&file){
  const data=exportIdentities(cfg);
  writeFileSync(file,JSON.stringify(data),{flag:'wx',mode:0o600});
  console.log({records:data.records.length});
}else if(operation==='compare'&&file){
  const data=JSON.parse(readFileSync(file,'utf8'));
  console.log(importIdentities(cfg,data));
}else throw Error('Use scan, export <new manifest.json> or compare <manifest.json>.');
