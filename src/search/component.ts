import { execFile, fork } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, lstatSync, copyFileSync, rmSync, renameSync, statSync, readdirSync, rmdirSync } from 'node:fs';
import { join, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWrite, fileSha256 } from '../storage/fs-utils.js';
import type { CrossmemConfig } from '../config/schema.js';
import { modelKey,policyFor } from './retrieval-policy.js';
import { models, tiers, tierOf, type Tier } from './model-catalog.js';

const run = promisify(execFile);
type Phase = 'absent'|'runtime'|'download'|'index'|'ready'|'paused'|'failed'|'removing';
interface Progress {
  phase: Phase;
  percent: number;
  issue?: string;
  part?:string;
  completedBytes?:number;
  totalBytes?:number;
  tier?: Tier;
  current?: Tier;
  paused?: boolean;
}
const busy = (p:Phase) => ['runtime','download','index','removing'].includes(p);
const progressFile = (state:string) => join(state,'local-search-status.json');
// The original MiniLM folder also owns the shared runtime. Its existing index stays valid.
const directory = (state:string,tier:Tier) => resolve(state,tier==='legacy'?'crossmem-minilm-v1':tier==='bge'?'crossmem-bge-m3-v1':'crossmem-e5-'+tier+'-v1');
const runtimeFile = (dir:string) => join(dir,'runtime/node_modules/@huggingface/transformers/dist/transformers.node.mjs');
const active = new Set<string>();
const save = (state:string,progress:Progress)=>atomicWrite(progressFile(state),JSON.stringify(progress));

function acquire(state:string) {
  mkdirSync(state,{recursive:true});
  const lock = new DatabaseSync(join(state,'local-search-lock.db'));
  try { lock.exec('BEGIN IMMEDIATE'); return lock; }
  catch (e) {
    lock.close();
    if ((e as Error).message.includes('locked')) return null;
    throw e;
  }
}
function ownedDirectory(dir:string,tier:Tier) {
  if (!existsSync(dir)) return false;
  const marker=join(dir,'.crossmem-owner');
  if(lstatSync(dir).isSymbolicLink() || !existsSync(marker) || lstatSync(marker).isSymbolicLink() ||
     readFileSync(marker,'utf8')!==models[tier].files['config.json'].revision) throw new Error('ownership');
  return true;
}
function intact(state:string,tier:Tier) {
  const dir=directory(state,tier);
  try {
    return ownedDirectory(dir,tier) && existsSync(runtimeFile(directory(state,'legacy'))) &&
      Object.entries(models[tier].files).every(([name,file])=>lstatSync(join(dir,name),{throwIfNoEntry:false})?.size===file.size);
  } catch { return false; }
}
function status(state:string):Progress {
  if(!existsSync(progressFile(state)))return {phase:'absent',percent:0};
  try {
    const p:Progress=JSON.parse(readFileSync(progressFile(state),'utf8'));
    if(p.tier)tierOf(p.tier);
    if(p.current)tierOf(p.current);
    if(p.phase==='ready'||p.phase==='paused'){
      p.current ??= p.tier ?? 'legacy';
      p.tier ??= p.current;
      p.paused=p.phase==='paused';
    }
    if(p.current&&!intact(state,p.current)) {
      p.current=undefined;
      if(!busy(p.phase))return {...p,phase:'failed',percent:0,issue:'missing'};
    }
    if(busy(p.phase)&&!active.has(resolve(state))){
      const lock=acquire(state);
      if(lock){lock.close();return {...p,phase:'failed',percent:0,issue:'interrupted'};}
    }
    return p;
  }catch{return {phase:'failed',percent:0,issue:'interrupted'};}
}
export function progressBytes(state:string,p:Progress) {
  if(p.phase!=='download'||!p.tier||!p.part)return {};
  const selected=models[p.tier];
  if(!Object.hasOwn(selected.files,p.part))return {};
  const totalBytes=Object.values(selected.files).reduce((n,f)=>n+f.size,0);
  const tmp=join(directory(state,p.tier),p.part+'.part');
  const size=lstatSync(tmp,{throwIfNoEntry:false})?.size??0;
  const completedBytes=Math.min(totalBytes,(p.completedBytes??0)+Math.min(size,selected.files[p.part].size));
  return {totalBytes,completedBytes,percent:15+Math.floor(60*completedBytes/totalBytes)};
}

export function componentStatus(state:string){
  const p=status(state);
  const installed=tiers.filter(t=>intact(state,t));
  const locations=Object.fromEntries(tiers.map(t=>[t,directory(state,t)]));
  return {...p,...progressBytes(state,p),installed,locations,dir:directory(state,p.tier??p.current??'legacy'),busy:busy(p.phase),
    supported:process.platform==='win32' && process.arch==='x64'};
}
export function activeModel(config:CrossmemConfig){
  if(config.search.semanticModelDir)return config.search.semanticModelDir;
  const p=status(config.stateDir);
  return p.current&&!p.paused ? directory(config.stateDir,p.current) : undefined;
}

export function activePolicy(config:CrossmemConfig){
  const dir=activeModel(config);
  if(dir){
    try {
      return policyFor(modelKey(String(JSON.parse(readFileSync(join(dir,'config.json'),'utf8'))._name_or_path)));
    }catch{ /* Missing metadata leaves basic full-text search available. */ }
  }
  return policyFor('unknown');
}

export function localWorker(state:string,query?:string,synonyms?:string[][],scope:import('./local-semantic.js').RecallScope|boolean='mixed',
  job?:{tier:Tier;progress:(percent:number)=>Promise<void>}) {
  const tier=job?.tier??status(state).current;
  if(!tier)throw new Error('missing');
  const dir=directory(state,tier);
  return new Promise<{ready?:boolean; details?:import('./retrieval-policy.js').RecallDetails; text?:string; source?:number; notes?:Array<{note:import('./local-semantic.js').Source;score:number}>}>((resolveJob,reject)=>{
    const child=fork(fileURLToPath(new URL('./local-worker.js',import.meta.url)),[],{
      silent:true,execArgv:[],windowsHide:true,timeout:query===undefined?7200000:12000
    });
    let result: Parameters<typeof resolveJob>[0] | undefined;
    let updates=Promise.resolve();
    child.on('message',(msg:any)=>{
      if(msg.progress && job) {
        const [n,total]=msg.progress;
        updates=updates.then(()=>job.progress(78+Math.floor(21*n/total))).catch(()=>{});
      } else result=msg;
    });
    child.once('error',reject);
    child.once('close',async code=>{
      await updates;
      if(code===0 && result) resolveJob(result);
      else reject(new Error('index'));
    });
    child.send({stateDir:state,dir,query,synonyms,scope});
  });
}
async function ensureOwned(state:string,tier:Tier) {
  const dir=directory(state,tier);
  if(!ownedDirectory(dir,tier)){
    mkdirSync(dir);
    await atomicWrite(join(dir,'.crossmem-owner'),models[tier].files['config.json'].revision);
  }
  return dir;
}
async function install(state:string,tier:Tier,previous:Progress) {
  const dir=await ensureOwned(state,tier);
  const shared=await ensureOwned(state,'legacy');
  const runtime=join(shared,'runtime');
  const manifest=resolve(dirname(fileURLToPath(import.meta.url)),'../../../model-runtime');
  if (existsSync(runtime) && lstatSync(runtime).isSymbolicLink()) throw new Error('ownership');
  mkdirSync(runtime,{recursive:true});
  if (!existsSync(join(runtime,'.installed')) || !existsSync(runtimeFile(shared))) {
    for (const f of ['package.json','package-lock.json']) copyFileSync(join(manifest,f),join(runtime,f));
    await run('cmd.exe',['/d','/c','npm','ci','--ignore-scripts','--no-audit','--no-fund','--fetch-retries=2'],{
      cwd:runtime,windowsHide:true,timeout:300000,maxBuffer:1024*1024
    }).catch((e)=>{throw new Error(e.code==='ENOSPC'?'disk':'runtime');});
    await atomicWrite(join(runtime,'.installed'),'1');
  }
  let completedBytes=0;
  const chosen=models[tier];
  for(const [name,file] of Object.entries(chosen.files)) {
    await save(state,{...previous,phase:'download',part:name,completedBytes,percent:15});
    const output=join(dir,name);
    if (lstatSync(dir).isSymbolicLink() || (existsSync(dirname(output)) && lstatSync(dirname(output)).isSymbolicLink())) throw new Error('ownership');
    mkdirSync(dirname(output),{recursive:true});
    if (existsSync(output) && lstatSync(output).isSymbolicLink()) throw new Error('ownership');
    if (!existsSync(output) || await fileSha256(output)!==file.sha256) {
      const tmp=output+'.part';
      if(existsSync(tmp)) rmSync(tmp);
      try {
        await run('curl.exe',['--disable','--proto','=https','--proto-redir','=https','-fsSL','--connect-timeout','12','--max-time','600','--retry','2',
          '-o',tmp,'https://modelscope.cn/models/'+chosen.repo+'/resolve/'+file.revision+'/'+name],
          {windowsHide:true,timeout:1850000}).catch(e=>{
            throw new Error(e.code==='ENOENT'?'curl':e.code===28||e.killed?'timeout':e.code===23?'write':'download');
          });
        if(await fileSha256(tmp)!==file.sha256) throw new Error('checksum');
        renameSync(tmp,output);
      } finally {rmSync(tmp,{force:true});}
    }
    completedBytes+=file.size;
  }
  const progress=(percent:number)=>save(state,{...previous,phase:'index',percent});
  await progress(78);
  const check=await localWorker(state,undefined,undefined,false,{tier,progress});
  if(!check.ready)throw new Error('index');
  await save(state,{phase:'ready',percent:100,current:tier,tier});
}

function removeTier(config:CrossmemConfig,tier:Tier,keepRuntime:boolean) {
  const dir=directory(config.stateDir,tier);
  if(!ownedDirectory(dir,tier))return;
  const vault=resolve(config.vaultDir).toLowerCase();
  if(vault===dir.toLowerCase()||vault.startsWith(dir.toLowerCase()+sep))throw new Error('ownership');
  const expected=new Set(['onnx','.crossmem-owner','semantic-v1.db','semantic-v1.db-journal','semantic-v1.db-shm','semantic-v1.db-wal']);
  if(tier==='legacy')expected.add('runtime');
  for(const name of Object.keys(models[tier].files)){expected.add(name);expected.add(name+'.part');}
  const entries=readdirSync(dir);
  if(entries.some(name=>!expected.has(name)||lstatSync(join(dir,name)).isSymbolicLink()))throw new Error('ownership');
  const onnx=join(dir,'onnx'), runtime=join(dir,'runtime');
  if(existsSync(onnx)&&readdirSync(onnx).some(n=>!['model_quantized.onnx','model_quantized.onnx.part'].includes(n)))throw new Error('ownership');
  if(!keepRuntime&&existsSync(runtime)&&readdirSync(runtime).some(n=>!['.installed','package.json','package-lock.json','node_modules'].includes(n)))throw new Error('ownership');
  for(const name of entries){
    if(name!=='.crossmem-owner' && !(keepRuntime&&name==='runtime'))rmSync(join(dir,name),{recursive:true,force:true,maxRetries:3});
  }
  if(!keepRuntime){
    rmSync(join(dir,'.crossmem-owner'));
    rmdirSync(dir);
  }
}

export async function componentAction(config:CrossmemConfig,action:string,selection?:unknown) {
  const state=config.stateDir;
  const prior=componentStatus(state);
  if(action==='modelStatus'||prior.busy)return prior;
  if(!prior.supported)throw new Error('Windows x64 required');
  const tier=tierOf(selection??prior.tier??prior.current??'legacy');
  const lock=acquire(state);
  if(!lock)return componentStatus(state);
  const key=resolve(state);
  active.add(key);
  let background=false;
  const unlock=()=>{active.delete(key);lock.close();};
  const previous:Progress={tier,current:prior.current,paused:prior.paused,phase:'runtime',percent:3};
  try{
    if(action==='modelInstall'){
      if(tier===prior.current && !prior.paused && prior.phase==='ready')return prior;
      await save(state,previous);
      background=true;
      void install(state,tier,previous).catch(async error=>{
        const issue=error.code==='ENOSPC'?'disk':['EACCES','EPERM'].includes(error.code)?'write':
          ['checksum','runtime','ownership','download','curl','timeout','disk','write'].includes(error.message)?error.message:'index';
        await save(state,{...previous,phase:'failed',percent:0,issue});
      }).finally(unlock).catch(()=>{});
    }else if(action==='modelPause' && prior.current===tier){
      await save(state,{phase:'paused',percent:100,tier,current:tier});
    }else if(action==='modelRemove'){
      const current=prior.current===tier?undefined:prior.current;
      await save(state,{phase:'removing',percent:0,tier,current,paused:prior.paused});
      const others=prior.installed.filter(t=>t!==tier);
      removeTier(config,tier,tier==='legacy'&&others.length>0);
      if(tier!=='legacy'&&!others.length&&existsSync(directory(state,'legacy'))&&!existsSync(join(directory(state,'legacy'),'config.json'))){
        removeTier(config,'legacy',false);
      }
      await save(state,current?{phase:prior.paused?'paused':'ready',percent:100,tier:current,current}:{phase:'absent',percent:0});
    }
    return componentStatus(state);
  }catch(error){
    await save(state,{...previous,phase:'failed',percent:0,issue:error instanceof Error&&error.message==='ownership'?'ownership':'interrupted'});
    return componentStatus(state);
  }finally{if(!background)unlock();}
}
