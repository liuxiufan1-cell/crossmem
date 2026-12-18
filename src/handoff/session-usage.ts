import {closeSync,fstatSync,lstatSync,openSync,readSync,realpathSync} from 'node:fs';
import {homedir} from 'node:os';
import {isAbsolute,join,relative,sep} from 'node:path';

type Row=Record<string,unknown>;
export type SessionUsage={id:string;calls:number;input:number;output:number;cached:number|null;cacheWrite:number|null};
const maxTail=1024*1024;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const row=(value:unknown):Row=>typeof value==='object'&&value!==null&&!Array.isArray(value)?value as Row:{};
const amount=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;

// Restrict the hook to one transcript. Allow a junction at the configured
// home, never a redirect or a hard link within its per-session subtree.
function locate(client:string,p:Row,home?:string){
  const ag=client==='antigravity';
  const id=ag?p.conversationId:p.session_id;
  const raw=ag?p.transcriptPath:p.transcript_path;
  if(typeof id!=='string'||!uuid.test(id)||typeof raw!=='string'||/(^|[\\/])\.\.?([\\/]|$)/.test(raw))return;
  if(p.agent_id||p.agentId||p.parentConversationId||p.isSubagent||
    (p.rootConversationId&&p.rootConversationId!==id))return;
  const user=home??homedir();
  const alias=ag?join(user,'.gemini'):client==='codex'
    ?(!home&&process.env.CODEX_HOME)||join(user,'.codex')
    :(!home&&process.env.CLAUDE_CONFIG_DIR)||join(user,'.claude');
  const file=raw.startsWith('~/')?join(user,raw.slice(2)):raw;
  if(!isAbsolute(file)||!isAbsolute(alias))return;
  const root=realpathSync.native(alias);
  const suffix=[alias,root].map(dir=>relative(dir,file)).find(s=>!isAbsolute(s)&&!s.startsWith('..'));
  if(!suffix)return;
  const parts=suffix.split(sep);
  const path=parts.join('/');
  if(client==='codex'){
    const match=path.match(/^sessions\/\d{4}\/\d\d\/\d\d\/rollout-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-([^/]+)\.jsonl$/);
    if(match?.[1]!==id)return;
  }else if(client==='claude'){
    if(parts.length!==3||parts[0]!=='projects'||parts[2]!==id+'.jsonl'||parts[1].includes(':'))return;
  }else if(!ag||!['antigravity','antigravity-cli'].includes(parts[0])||
    parts.slice(1).join('/')!=='brain/'+id+'/.system_generated/logs/transcript.jsonl')return;
  let expected=root;
  for(const part of parts){
    expected=join(expected,part);
    if(lstatSync(expected).isSymbolicLink())return;
  }
  if(relative(realpathSync.native(file),expected)!=='')return;
  return {id,file:expected};
}

function tail(file:string){
  const initial=lstatSync(file,{bigint:true});
  if(!initial.isFile()||initial.nlink!==1n)return;
  const fd=openSync(file,'r');
  try{
    const stat=fstatSync(fd,{bigint:true});
    if(stat.ino!==initial.ino||stat.dev!==initial.dev||stat.nlink!==1n||
      relative(realpathSync.native(file),file)!=='')return;
    const size=Number(stat.size),length=Math.min(size,maxTail);
    const bytes=Buffer.alloc(length);
    if(!length||readSync(fd,bytes,0,length,size-length)!==length||bytes.at(-1)!==10)return;
    const end=fstatSync(fd,{bigint:true});
    if(end.size!==stat.size||end.mtimeNs!==stat.mtimeNs)return;
    const offset=size>length?bytes.indexOf(10)+1:0;
    return new TextDecoder('utf8',{fatal:true}).decode(bytes.subarray(offset));
  }finally{closeSync(fd);}
}

function response(client:string,r:Row){
  if(client==='codex'){
    // token_usage_record can describe the same request. Count only token_count,
    // whose cumulative counter also disambiguates repeated quota notifications.
    const event=row(r.payload);
    if(r.type!=='event_msg'||event.type!=='token_count')return;
    const info=row(event.info),total=row(info.total_token_usage).total_tokens;
    if(!amount(total)||!total)return;
    return {key:String(total),usage:row(info.last_token_usage)};
  }
  if(client==='claude'){
    const m=row(r.message);
    if(r.type!=='assistant'||m.role!=='assistant'||r.isApiErrorMessage||m.model==='<synthetic>'||
      typeof m.id!=='string'||!/^[\w-]{1,128}$/.test(m.id))return;
    return {key:m.id,usage:row(m.usage)};
  }
  if(r.type!=='PLANNER_RESPONSE'||r.source!=='MODEL'||r.status!=='DONE'||!amount(r.step_index))return;
  return {key:String(r.step_index),usage:r};
}

function currentTurn(client:string,p:Row,session:string,raw:string):SessionUsage[]{
  const lines=raw.trimEnd().split('\n');
  const found=new Map<string,SessionUsage>();
  // Parse backwards, stopping before the preceding prompt. A tail without
  // a verifiable boundary cannot be attributed to this hook.
  for(let i=lines.length-1;i>=0;i--){
    const r=row(JSON.parse(lines[i])),event=row(r.payload);
    if(r.agentId||r.isSidechain||r.parentConversationId||
       (r.sessionId&&r.sessionId!==session)||(r.conversationId&&r.conversationId!==session))return [];
    if(client==='codex'){
      if(p.turn_id&&event.turn_id&&p.turn_id!==event.turn_id)return [];
      if(r.type==='turn_context'||(r.type==='event_msg'&&event.type==='task_started'))return [...found.values()].reverse();
    }else if(client==='claude'){
      if(r.type==='system'&&r.subtype==='compact_boundary')return [];
      if(r.type==='user'&&!r.isMeta&&!r.isCompactSummary&&!r.toolUseResult){
        const body=row(r.message).content;
        if(typeof body==='string'||(Array.isArray(body)&&body.some(b=>row(b).type==='text')))return [...found.values()].reverse();
      }
    }else if(r.type==='USER_INPUT')return r.source==='USER_EXPLICIT'?[...found.values()].reverse():[];
    const entry=response(client,r);
    if(!entry||found.has(entry.key))continue;
    if(p.crossmemStartedAt!==undefined){
      const stamp=Date.parse(String(r.timestamp??r.created_at));
      if(!amount(p.crossmemStartedAt)||!Number.isFinite(stamp)||stamp<p.crossmemStartedAt||stamp>Date.now()+1000)continue;
    }
    const {input_tokens:input,output_tokens:output}=entry.usage;
    const readKey=client==='codex'?'cached_input_tokens':client==='claude'?'cache_read_input_tokens':'cache_read_tokens';
    const cached=entry.usage[readKey]??null;
    const cacheWrite=client==='antigravity'?null:entry.usage[client==='codex'?'cache_write_input_tokens':'cache_creation_input_tokens']??null;
    if(!amount(input)||!amount(output)||(!input&&!output)||(cached!==null&&!amount(cached))||
       (cacheWrite!==null&&!amount(cacheWrite))||(client==='codex'&&cached!==null&&cached>input))continue;
    found.set(entry.key,{id:client+':'+session+':'+entry.key,calls:1,input,output,cached,cacheWrite});
  }
  return [];
}

export function readSessionUsage(client:string,payload:Record<string,unknown>,home?:string):SessionUsage[]{
  try{
    const target=locate(client,payload,home);
    if(!target)return [];
    // Stop can arrive during an append. Retry once, without polling or
    // retaining the raw transcript. Accounting must not break the hook.
    for(let attempt=0;attempt<2;attempt++){
      const text=tail(target.file);
      if(text){
        const usage=currentTurn(client,payload,target.id,text);
        if(usage.length)return usage;
      }
      if(!attempt)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,25);
    }
  }catch{/* Local metadata missing or unsupported. Never expose paths or raw lines. */}
  return [];
}
