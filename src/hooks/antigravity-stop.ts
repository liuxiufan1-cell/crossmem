import {closeSync,fstatSync,lstatSync,openSync,readSync,realpathSync} from 'node:fs';
import {homedir} from 'node:os';
import {isAbsolute,join,relative} from 'node:path';
import {redactCredentials} from '../memory/store.js';

type Row=Record<string,unknown>;
const tailBytes=512*1024;
const same=(a:string,b:string)=>relative(a,b)==='';
const clean=(value:unknown)=>typeof value==='string'?value.trim().replace(/\r\n/g,'\n'):'';

// The home .gemini itself can be a Windows Junction. Nothing below the
// resolved root may redirect the read, even to a different conversation.
function transcript(file:string,id:string,home:string){
  if(file.startsWith('~/.gemini/'))file=join(home,file.slice(2));
  if(!isAbsolute(file)||/(^|[\\/])\.\.?([\\/]|$)/.test(file))return '';
  const alias=join(home,'.gemini'),root=realpathSync.native(alias);
  for(const app of ['antigravity','antigravity-cli']){
    const parts=[app,'brain',id,'.system_generated','logs','transcript.jsonl'];
    const expected=join(root,...parts);
    if(!same(file,expected)&&!same(file,join(alias,...parts)))continue;
    let path=root;
    for(const part of parts){
      path=join(path,part);
      if(lstatSync(path).isSymbolicLink())return '';
    }
    if(!same(realpathSync.native(file),expected))return '';
    const before=lstatSync(expected,{bigint:true});
    if(!before.isFile()||before.nlink!==1n)return '';
    const fd=openSync(expected,'r');
    try{
      const stat=fstatSync(fd,{bigint:true});
      if(stat.ino!==before.ino||stat.dev!==before.dev||stat.nlink!==1n||
        !same(realpathSync.native(expected),expected))return '';
      const size=Number(stat.size),length=Math.min(size,tailBytes);
      const bytes=Buffer.alloc(length);
      if(readSync(fd,bytes,0,length,size-length)!==length||bytes.at(-1)!==10)return '';
      const after=fstatSync(fd,{bigint:true});
      if(after.size!==stat.size||after.mtimeNs!==stat.mtimeNs)return '';
      const offset=size>length?bytes.indexOf(10)+1:0;
      return new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(offset));
    }finally{closeSync(fd);}
  }
  return '';
}

function wrongOrigin(row:Row,id:string){
  return Object.entries(row).some(([key,value])=>{
    if(!value)return false;
    const field=key.replaceAll('_','').toLowerCase();
    if(field==='conversationid')return value!==id;
    return /^(?:issubagent|subagent|parent|agentid|agenttype|cancel|error|interrupted|aborted)/.test(field);
  });
}

// This fallback is only for a pending, project-bound prompt already checked
// by the caller. Incomplete logs and unknown record formats supply no evidence.
export function antigravityReply(payload:Record<string,unknown>,request:string,started:number,home=homedir()):string{
  try{
    const {conversationId:id,transcriptPath:file}=payload;
    if(typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)||
      typeof file!=='string'||payload.hookEventName!=='Stop'||payload.fullyIdle!==true||
      payload.executionNum!==0||payload.continuationActive!==false||payload.terminationReason!=='NO_TOOL_CALL'||
      (payload.rootConversationId&&payload.rootConversationId!==id)||wrongOrigin(payload,id)||!clean(request)||clean(payload.lastUserInput)!==clean(request))return '';
    const raw=transcript(file,id,home);
    if(!raw)return '';
    const rows:Row[]=raw.trimEnd().split('\n').map(line=>JSON.parse(line));
    const start=rows.findLastIndex(r=>r.type==='USER_INPUT');
    if(start<0||start===rows.length-1)return '';
    const prompt=rows[start];
    if(prompt.source!=='USER_EXPLICIT'||clean(prompt.content)!==clean(request))return '';
    // A repeated prompt is legitimate. Reject a stale tail from the preceding
    // turn unless the final answer was generated after this invocation began.
    const stamp=Date.parse(String(rows.at(-1)?.created_at));
    if(!Number.isFinite(stamp)||!Number.isFinite(started)||stamp<started||stamp>Date.now()+1000)return '';
    let toolStage:'none'|'pending'|'results'='none';
    for(let i=start;i<rows.length;i++){
      const row=rows[i];
      if(row.status!=='DONE'||wrongOrigin(row,id)||!Number.isSafeInteger(row.step_index)||
        Number(row.step_index)<0||(i>start&&row.step_index!==Number(rows[i-1].step_index)+1))return '';
      if(i===start)continue;
      const last=i===rows.length-1;
      if(!last&&row.type==='SYSTEM_MESSAGE'&&(row.source==='SYSTEM'||row.source==='SYSTEM_SDK'))continue;
      if(row.source!=='MODEL')return '';
      if(!last&&row.type==='GENERIC'&&toolStage!=='none'){toolStage='results';continue;}
      if(row.type!=='PLANNER_RESPONSE'||toolStage==='pending')return '';
      if(!last){
        if(!Array.isArray(row.tool_calls)||!row.tool_calls.length)return '';
        toolStage='pending';
        continue;
      }
      if(Object.keys(row).some(k=>/^(?:tool|function_?call)/i.test(k)&&
        !(k==='tool_calls'&&Array.isArray(row.tool_calls)&&!row.tool_calls.length)))return '';
      const content=clean(row.content);
      if(!content||/<\/?(?:think(?:ing)?|analysis|tool_call)\b/i.test(content))return '';
      return redactCredentials(content).trim();
    }
  }catch{ /* Never log transcript data, filenames, or parser diagnostics. */ }
  return '';
}
