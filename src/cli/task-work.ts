#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {loadConfig} from '../config/loader.js';
import {saveProgress} from '../handoff/outcome.js';
import {checkpoint, listCards} from '../handoff/task-cards.js';
import {recoverKnowledge,recoverTasks} from '../search/recovery.js';
import {activePolicy} from '../search/component.js';
import {findTask} from '../handoff/task-context.js';
const [operation,configPath,client,...args]=process.argv.slice(2);
try{
  const config=loadConfig(configPath);
  const state=config.stateDir;
  let result: unknown;
  if(operation==='resume'){
    const query=args.join(' ').trim();
    if(!query)throw new Error('A task query is required');
    const details:import('../search/retrieval-policy.js').RecallDetails={};
    result=await findTask(config,query,client,configPath,details,{cwd:process.cwd()});
    if(!result&&details.review)result={task:null,review:details.review};
  }else if(operation==='recover'){
    const {query,scope,variants=[]}=JSON.parse(readFileSync(0,'utf8'));
    if(typeof query!=='string'||!query.trim()||query.length>1600||
      !Array.isArray(variants)||variants.length>3||variants.some(v=>typeof v!=='string'||v.length>200))
      throw new Error('Expected original query and up to three short variants');
    if(scope==='task')result={candidates:recoverTasks(config,query,variants,[],activePolicy(config).review)};
    else if(scope==='knowledge')result=await recoverKnowledge(config,query,variants);
    else throw new Error('Expected scope task or knowledge');
  }else if(operation==='checkpoint'){
    const input=JSON.parse(readFileSync(0,'utf8'));
    result=checkpoint(state,client,process.cwd(),input.title,input.evidence,input.pending);
  }else if(operation==='record'){
    const input=JSON.parse(readFileSync(0,'utf8'));
    result=await saveProgress(config,client,process.cwd(),Number(input.source),Number(input.revision),input.evidence,input.pending);
  }else if(operation==='list'){result=listCards(state);}
  else throw new Error('Expected checkpoint, resume, recover, record or list');
  console.log(JSON.stringify(result));
}catch(error){console.error(error instanceof Error?error.message:'Task operation failed');process.exitCode=1;}
