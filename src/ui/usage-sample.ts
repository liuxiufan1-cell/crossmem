import {tokenUsage} from '../handoff/usage.js';
import {existsSync,lstatSync,readFileSync,readdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {z} from 'zod';
import {development} from '../config/loader.js';
import type {CrossmemConfig} from '../config/schema.js';

const count=z.number().int().nonnegative();
const pct=z.number().min(0).max(100);
const model=z.string().max(64).regex(/^(?:gpt|claude|gemini)-[a-z0-9.-]+$/i);
const base=z.object({i:count,answer:z.object({correct:z.boolean()})});
const windows=z.array(z.object({mins:count,used:pct}).nullable()).nullish();
const remaining=(list:z.infer<typeof windows>,minutes:number)=>{
  const used=list?.find(x=>x?.mins===minutes)?.used;
  return used==null?null:100-used;
};
const codex=base.extend({
  model,status:z.literal('completed'),events:z.array(z.string()),before:windows,after:windows,
  stats:z.array(z.object({inputTokens:count,outputTokens:count,cachedInputTokens:count.nullish()})).nonempty()
}).transform(r=>({
  model:r.model,correct:r.answer.correct,calls:r.stats.length,mcp:r.events.filter(x=>x==='mcpToolCall').length,
  input:r.stats.reduce((n,x)=>n+x.inputTokens,0),output:r.stats.reduce((n,x)=>n+x.outputTokens,0),
  cached:r.stats.some(x=>x.cachedInputTokens==null)?null:r.stats.reduce((n,x)=>n+x.cachedInputTokens!,0),
  shortBefore:remaining(r.before,300),shortAfter:remaining(r.after,300),
  weekBefore:remaining(r.before,10080),weekAfter:remaining(r.after,10080)
}));
// Antigravity's usage object is cumulative. Only observed covers this prompt.
const agQuota=z.tuple([pct.nullish(),pct.nullish()]).nullish();
const antigravity=base.extend({
  model,status:z.literal('SUCCESS'),toolNames:z.array(z.string()),before:agQuota,after:agQuota,
  observed:z.array(z.object({input:count,output:count,cached:count.nullish()})).nonempty()
}).transform(r=>({
  model:r.model,correct:r.answer.correct,calls:r.observed.length,mcp:r.toolNames.filter(x=>x==='call_mcp_tool').length,
  input:r.observed.reduce((n,x)=>n+x.input,0),output:r.observed.reduce((n,x)=>n+x.output,0),
  cached:r.observed.some(x=>x.cached==null)?null:r.observed.reduce((n,x)=>n+x.cached!,0),
  shortBefore:r.before?.[1]??null,shortAfter:r.after?.[1]??null,
  weekBefore:r.before?.[0]??null,weekAfter:r.after?.[0]??null
}));
const claude=base.extend({
  meta:z.object({model}),isError:z.boolean(),requests:count,tools:z.array(z.string()),
  usage:z.object({input_tokens:count,output_tokens:count,cache_read_input_tokens:count.nullish()})
}).transform(r=>({
  model:r.meta.model,correct:r.answer.correct,calls:r.isError?null:r.requests,
  input:r.usage.input_tokens,output:r.usage.output_tokens,cached:r.usage.cache_read_input_tokens??null,
  mcp:r.tools.filter(x=>x.startsWith('mcp__')).length,
  shortBefore:null,shortAfter:null,weekBefore:null,weekAfter:null
}));
const reports={codex,claude,antigravity};
type Client=keyof typeof reports;

function summarize(dir:string,client:Client){
  // Never merge control prompts or the earlier misconfigured Codex trial.
  const file=join(dir,client==='codex'?'codex-repeat.jsonl':client+'.jsonl');
  const stat=lstatSync(file);
  if(!stat.isFile()||stat.nlink!==1||stat.size>256*1024)return null;
  const rows=readFileSync(file,'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line) as unknown)
    .map(raw=>({i:count.parse((raw as {i:unknown}).i),raw})).filter(r=>r.i>0).sort((a,b)=>a.i-b.i);
  if(!rows.length||rows.some((r,i)=>r.i!==i+1))return null;
  const parsed=rows.map(({raw})=>reports[client].parse(raw));
  if(parsed.some(r=>r.model!==parsed[0].model))return null;
  const valid=parsed.filter(r=>r.calls!==null);
  const sum=(key:'input'|'output'|'cached'|'calls'|'mcp')=>{
    if(!valid.length||valid.some(r=>r[key]==null))return null;
    const total=valid.reduce((n,r)=>n+r[key]!,0);
    return Number.isSafeInteger(total)?total:null;
  };
  return {
    client,model:parsed[0].model,attempts:valid.length,correct:valid.filter(r=>r.correct).length,
    calls:sum('calls'),input:sum('input'),output:sum('output'),cached:sum('cached'),mcp:sum('mcp'),
    shortBefore:valid[0]?.shortBefore??null,shortAfter:valid.at(-1)?.shortAfter??null,
    weekBefore:valid[0]?.weekBefore??null,weekAfter:valid.at(-1)?.weekAfter??null
  };
}

// The local benchmark is independent of live usage, the project and selected time range.
export function readUsageSample(root:string){
  try{
    if(!lstatSync(root).isDirectory())return null;
    const name=readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()&&/^真实三端联调-\d{8}$/.test(e.name))
      .map(e=>e.name).sort().at(-1);
    if(!name)return null;
    const date=name.slice(-8).replace(/(\d{4})(\d{2})(\d{2})/,'$1-$2-$3');
    if(new Date(date).toISOString().slice(0,10)!==date)return null;
    const clients=[];
    for(const client of Object.keys(reports) as Client[]){
      try{
        const sample=summarize(join(root,name),client);
        if(sample)clients.push(sample);
      }catch{/* One damaged or missing summary must not block the other clients. */}
    }
    if(!clients.length)return null;
    // The fixture's local counters span all phases. Only the injection rows
    // have a consistent comparison, independent of MCP retries and account limits.
    let injections=null;
    try{
      const dir=join(root,name,'data','state');
      const file=join(dir,'token-usage.db');
      if(lstatSync(join(root,name,'data')).isDirectory()&&lstatSync(dir).isDirectory()
        &&lstatSync(file).isFile()&&lstatSync(file).nlink===1){
        const rows=tokenUsage(dir,date).daily.filter(r=>r.date===date&&['start','prompt'].includes(r.kind));
        if(rows.length&&rows.every(r=>[r.received,r.saved,r.duplicates].every(n=>Number.isSafeInteger(n)&&n>=0))){
          const sum=(k:'received'|'saved'|'duplicates')=>rows.reduce((n,r)=>n+r[k],0);
          injections={sent:sum('received'),saved:sum('saved'),duplicates:sum('duplicates')};
        }
      }
    }catch{/* An older sample can lack a separate estimate. */}
    return {date,clients,injections};
  }catch{return null;}
}

export function usageSample(config:CrossmemConfig){
  if(!development||resolve(config.stateDir)!==resolve(development.stateDir)
    ||resolve(config.vaultDir)!==resolve(development.vaultDir))return null;
  const here=dirname(fileURLToPath(import.meta.url));
  return readUsageSample(resolve(here,existsSync(join(here,'../../presets'))?'../..':'../../..','.crossmem'));
}
