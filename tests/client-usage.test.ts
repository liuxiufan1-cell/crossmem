import {describe,expect,it,afterEach,vi} from 'vitest';
import {mkdtempSync,readFileSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {runHook} from '../src/hooks/runner.js';
import {clientUsage,captureUsage,localDate} from '../src/handoff/client-usage.js';
import {recordHookUsage,recordToolUsage} from '../src/handoff/usage.js';
import {buildConfig} from '../src/config/loader.js';
import {dashboard} from '../src/ui/dashboard.js';

const roots:string[]=[];
afterEach(()=>{vi.unstubAllEnvs();for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'cm-usage-local-'));
  roots.push(root);
  const stateDir=join(root,'state'),vaultDir=join(root,'vault'),cwd=join(root,'workspace');
  for(const dir of [stateDir,vaultDir,cwd])mkdirSync(dir);
  const config=buildConfig({vaultDir,stateDir,cloud:{enabled:false},update:{enabled:false}});
  const id=randomUUID(),folder=join(root,'sessions','2026','12','18');
  mkdirSync(folder,{recursive:true});
  vi.stubEnv('CODEX_HOME',root);
  const file=join(folder,'rollout-2026-12-18T09-00-00-'+id+'.jsonl');
  const payload={session_id:id,transcript_path:file,turn_id:'test',cwd};
  function log(){
    const marker='private_content_not_for_telemetry';
    const lines=[{type:'event_msg',payload:{type:'task_started',turn_id:'test'}},
      {type:'response_item',payload:{role:'user',content:marker}},
      ...[120,280,280].map(n=>({type:'event_msg',timestamp:new Date().toISOString(),payload:{type:'token_count',info:{
        last_token_usage:{input_tokens:n===120?100:140,output_tokens:20,cached_input_tokens:70},
        total_token_usage:{total_tokens:n}}}}))];
    writeFileSync(file,lines.map(x=>JSON.stringify(x)).join('\n')+'\n');
    return marker;
  }
  return {config,stateDir,payload,cwd,id,log,db:join(stateDir,'token-usage.db')};
}
describe('Local session billing boundaries',()=>{
  it.each([true,false])('counts only the observed turn once, including folders without projects (%s)',async project=>{
    const {config,stateDir,payload,cwd,id,log,db}=fixture();
    if(project)writeFileSync(join(cwd,'package.json'),'{}');
    log();
    await runHook('codex','stop',payload,config);
    expect(clientUsage(stateDir,'2000-01-01').clients[0].model).toBeNull();
    await runHook('codex','user-prompt',{...payload,prompt:'你好'},config);
    const marker=log();
    await runHook('codex','stop',payload,config);
    await runHook('codex','stop',payload,config);
    captureUsage(stateDir,'codex',payload);
    const result=await dashboard(config,7,'other');
    expect(result.observed.clients[0].model).toEqual({calls:2,input:240,output:40,cached:140,cacheWrite:null});
    expect(result.observed.clients[1].model).toBeNull();
    expect(result.tokenUsage.daily).toEqual([]);
    expect(clientUsage(stateDir,'9999-01-01').clients[0].model).toBeNull();
    const bytes=readFileSync(db);
    for(const s of [marker,id,cwd,payload.transcript_path])expect(bytes.includes(Buffer.from(s))).toBe(false);
  });
  it('keeps legacy totals, estimated savings and measured client counters independent',async()=>{
    const {config,stateDir,db}=fixture();
    const old=new DatabaseSync(db);
    old.exec('CREATE TABLE daily_usage(date TEXT,kind TEXT,calls INTEGER,sent INTEGER,received INTEGER,saved INTEGER,duplicates INTEGER,safety INTEGER,identity INTEGER,tokenizer INTEGER,PRIMARY KEY(date,kind))');
    old.prepare("INSERT INTO daily_usage VALUES(?,'prompt',1,0,90,80,1,0,0,0)").run(localDate());old.close();
    recordHookUsage(stateDir,'prompt',100,120,3,undefined,'codex');
    recordToolUsage(stateDir,'query',20,40,'claude');
    const d=await dashboard(config,30,'');
    expect(d.observed.clients.map(r=>r.traffic)).toEqual([
      {mcp:0,received:100,saved:120,duplicates:3,sent:0},
      {mcp:1,received:40,saved:0,duplicates:0,sent:20},null]);
    expect(d.tokenUsage.daily.find(r=>r.kind==='prompt')).toMatchObject({received:190,saved:200,duplicates:4});
    expect(d.observed.clients.every(c=>c.model===null)).toBe(true);
    expect(d.sample).toBeNull();
  });
  it('treats damaged accounting as unavailable instead of resetting it',async()=>{
    const {db,config}=fixture();
    writeFileSync(db,'damaged');
    expect((await dashboard(config,90,'')).observed.unavailable).toBe(true);
    expect(readFileSync(db,'utf8')).toBe('damaged');
  });
});
