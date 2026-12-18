import {afterEach,describe,expect,it} from 'vitest';
import {linkSync,mkdirSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {readSessionUsage} from '../src/handoff/session-usage.js';

const dirs:string[]=[];
afterEach(()=>{for(const dir of dirs.splice(0))rmSync(dir,{recursive:true,force:true});});
const id='42998265-492b-4149-a496-f61e794840ba';
const now=Date.now(),stamp=new Date(now).toISOString();
const lines=(...rows:object[])=>rows.map(r=>JSON.stringify(r)).join('\n')+'\n';
const prompt={type:'event_msg',payload:{type:'task_started',turn_id:'t2'}};
const count=(n:number)=>({type:'event_msg',timestamp:stamp,payload:{type:'token_count',info:{
  last_token_usage:{input_tokens:200,output_tokens:10,cached_input_tokens:80,cache_write_input_tokens:0},
  total_token_usage:{total_tokens:n}}}});
function fixture(client='codex'){
  const home=mkdtempSync(join(tmpdir(),'cm-session-usage-'));dirs.push(home);
  const parts=client==='codex'?['.codex','sessions','2026','12','17','rollout-2026-12-17T06-09-06-'+id+'.jsonl']:
    client==='claude'?['.claude','projects','-sample',id+'.jsonl']:
    ['.gemini','antigravity-cli','brain',id,'.system_generated','logs','transcript.jsonl'];
  const root=join(home,'storage');
  mkdirSync(root);
  symlinkSync(root,join(home,parts[0]),'junction');
  const file=join(home,...parts),real=join(root,...parts.slice(1));
  mkdirSync(dirname(file),{recursive:true});
  const data=client==='antigravity'?{transcriptPath:file,conversationId:id}:{transcript_path:file,session_id:id};
  function read(text:string,overrides:object={}){
    writeFileSync(file,text);
    return readSessionUsage(client,{...data,crossmemStartedAt:now-30,...overrides},home);
  }
  return {home,file,real,read};
}
describe('current transcript usage only',()=>{
  it('uses individual Codex deltas, never cumulative totals, parser duplicates or prior turns',()=>{
    const {read,real}=fixture();
    const mock=lines({type:'turn_context',payload:{turn_id:'older'}},count(210),prompt,
      {type:'turn_context',payload:{turn_id:'t2'}},{type:'token_usage_record',payload:{input_tokens:1200}},
      count(420),count(420),count(630),{type:'event_msg',payload:{type:'token_count',info:null}});
    const events=read(mock,{turn_id:'t2'});
    expect(events).toEqual([420,630].map(k=>({id:'codex:'+id+':'+k,calls:1,input:200,output:10,cached:80,cacheWrite:0})));
    expect(read(mock,{transcript_path:real})).toEqual(events);
    expect(read(mock,{turn_id:'different'})).toEqual([]);
    expect(read(mock,{crossmemStartedAt:now+2})).toEqual([]);
    expect(read(lines(prompt,count(210),{type:'turn_context',payload:{turn_id:'t3'}}))).toEqual([]);
    expect(read(lines(count(210)))).toEqual([]);
  });
  it('takes the final Claude usage per message across tool responses without persisting content',()=>{
    const {read}=fixture('claude');
    const ask={type:'user',sessionId:id,message:{role:'user',content:'private prompt'}};
    const result=(key:string,n:number)=>({type:'assistant',timestamp:stamp,sessionId:id,
      message:{id:key,role:'assistant',content:'private answer',usage:{input_tokens:4,output_tokens:n,
        cache_read_input_tokens:90,cache_creation_input_tokens:8}}});
    const mock=lines(ask,result('past',60),ask,result('msg_a',1),result('msg_a',12),
      {type:'user',message:{content:[{type:'tool_result'}]}},result('msg_b',10),
      {...result('failure',3),isApiErrorMessage:true});
    expect(read(mock)).toEqual([['msg_a',12],['msg_b',10]].map(([name,output])=>({
      id:'claude:'+id+':'+name,calls:1,input:4,output,cached:90,cacheWrite:8})));
    expect(read(lines(ask,{...result('x',12),sessionId:'wrong'}))).toEqual([]);
    expect(read(lines(ask,{...result('x',12),isSidechain:true}))).toEqual([]);
    expect(read(lines(ask,result('x',12),{type:'system',subtype:'compact_boundary'}))).toEqual([]);
  });
  it('reads only completed Antigravity model steps and keeps missing cache fields unknown',()=>{
    const {read}=fixture('antigravity');
    const ask={type:'USER_INPUT',source:'USER_EXPLICIT',step_index:5};
    const result={type:'PLANNER_RESPONSE',source:'MODEL',status:'DONE',step_index:6,created_at:stamp,input_tokens:6,output_tokens:8};
    const mock=lines(ask,result,{type:'GENERIC',source:'MODEL',input_tokens:45},
      {...result,step_index:8,cache_read_tokens:109},{...result,step_index:9,status:'RUNNING'});
    expect(read(mock)).toEqual([6,8].map(k=>({id:'antigravity:'+id+':'+k,calls:1,input:6,output:8,cached:k===6?null:109,cacheWrite:null})));
    expect(read(mock,{rootConversationId:'other'})).toEqual([]);
    expect(read(lines(ask,{...result,input_tokens:-3}))).toEqual([]);
    expect(read(lines(ask,{...result,output_tokens:'8'}))).toEqual([]);
  });
  it('rejects path substitutions, symlinks, hard links, wrong IDs, partial lines and out-of-window boundaries',()=>{
    const {file,read,home}=fixture(),mock=lines(prompt,count(210));
    expect(read(mock,{session_id:'42998265-492b-4149-a496-f61e794840bc'})).toEqual([]);
    expect(read(mock,{transcript_path:null})).toEqual([]);
    expect(read(mock.trimEnd())).toEqual([]);
    expect(read(lines(prompt,{padding:'x'.repeat(1024*1024)},count(210)))).toEqual([]);
    expect(read(lines({padding:'x'.repeat(1024*1024)},prompt,count(210)))).toHaveLength(1);
    const alt=join(home,'other.jsonl');
    writeFileSync(alt,mock);
    expect(read(mock,{transcript_path:alt})).toEqual([]);
    linkSync(file,join(home,'second.jsonl'));
    expect(read(mock)).toEqual([]);
    const alias=join(dirname(file),'..','18');symlinkSync(dirname(file),alias,'junction');
    expect(read(mock,{transcript_path:join(alias,'rollout-2026-12-17T06-09-06-'+id+'.jsonl')})).toEqual([]);
  });
});
