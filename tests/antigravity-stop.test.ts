import {afterEach,describe,expect,it} from 'vitest';
import {linkSync,mkdirSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {antigravityReply} from '../src/hooks/antigravity-stop.js';

const homes:string[]=[];
afterEach(()=>{for(const home of homes.splice(0))rmSync(home,{recursive:true,force:true});});
const id='19cb136b-a155-406b-b980-0f1ed4136aac';
const request='检查进度';
const prompt={type:'USER_INPUT',source:'USER_EXPLICIT',status:'DONE',content:request};
const started=Date.now()-1000;
const final={created_at:new Date().toISOString(),type:'PLANNER_RESPONSE',source:'MODEL',status:'DONE',content:'已检查。'};
const tool={...final,content:undefined,tool_calls:[{}]};
const step={type:'GENERIC',source:'MODEL',status:'DONE'};
const system={type:'SYSTEM_MESSAGE',source:'SYSTEM_SDK',status:'DONE'};
function lines(...rows:object[]){
  return rows.map((row,step_index)=>JSON.stringify({step_index,...row})).join('\n')+'\n';
}
function fixture(app='antigravity',redirect=false){
  const home=mkdtempSync(join(tmpdir(),'cm-astop-'));
  homes.push(home);
  const alias=join(home,'.gemini'),root=join(home,'data');
  const folder=join(app,'brain',id,'.system_generated','logs');
  mkdirSync(root);
  symlinkSync(root,alias,'junction');
  if(redirect){
    mkdirSync(join(home,'outside'));
    symlinkSync(join(home,'outside'),join(root,app),'junction');
  }
  mkdirSync(join(root,folder),{recursive:true});
  const transcriptPath=join(alias,folder,'transcript.jsonl');
  const payload={conversationId:id,lastUserInput:request,hookEventName:'Stop',transcriptPath,
    executionNum:0,terminationReason:'NO_TOOL_CALL',fullyIdle:true,continuationActive:false};
  function read(text:string,overrides:object={}){
    writeFileSync(transcriptPath,text);
    return antigravityReply({...payload,...overrides},request,started,home);
  }
  return {read,home,transcriptPath,real:join(root,folder,'transcript.jsonl')};
}

describe('Antigravity Stop local fallback',()=>{
  for(const app of ['antigravity','antigravity-cli']){
    it(app+' accepts only the redacted final content through the home junction',()=>{
      const {read,real}=fixture(app);
      const text=lines(prompt,system,tool,step,{...final,thinking:'不应出现',content:'已检查。\n密钥：测试占位'});
      expect(read(text)).toBe('已检查。\n[已脱敏]');
      expect(read(text,{transcriptPath:real})).toBe('已检查。\n[已脱敏]');
      expect(read(lines({...prompt,content:'另一题'},final,prompt,final))).toBe(final.content);
      expect(read(lines(prompt,final,prompt,final))).toBe(final.content);
    });
  }
  it('rejects nonterminal hooks, subagents, duplicate stops, failed or mismatched requests',()=>{
    const {read}=fixture();
    for(const fields of [
      {conversationId:'bad'},{conversationId:'19cb136b-a155-406b-b980-0f1ed4136aad'},
      {lastUserInput:'别的问题'},{hookEventName:'PreInvocation'},{executionNum:1},{executionNum:2},{continuationActive:true},
      {fullyIdle:false},{error:'异常'},{terminationReason:'USER_CANCELED'},{terminationReason:'ERROR'},
      {subAgentId:'child'},{parentConversationId:id},
    ])expect(read(lines(prompt,final),fields)).toBe('');
  });
  it('discards partial, ambiguous, mismatched, mixed or non-final turns',()=>{
    const {read}=fixture();
    for(const text of [
      lines(final),lines(prompt),lines(prompt,final).trimEnd(),lines(prompt,final)+'{\n',
      lines(prompt,{...final,created_at:new Date(started-2000).toISOString()}),lines(prompt,final,final),lines(prompt,tool),lines(prompt,tool,final),
      lines(prompt,final,step),lines(prompt,step,final),lines(prompt,system,{...final,step_index:1}),lines(prompt,{...final,step_index:5}),
      lines(prompt,{...prompt,content:'新请求'},final),lines({...prompt,source:'SYSTEM'},final),
      lines(prompt,{...step,status:'ERROR'},final),lines(prompt,{...final,status:'RUNNING'}),
      lines(prompt,{...final,source:'USER_EXPLICIT'}),lines(prompt,{...final,agent_id:'child'}),
      lines(prompt,{...final,tool_calls:[{}]}),lines(prompt,{...final,toolCalls:[{}]}),
      lines(prompt,{...final,content:'<think>禁止读取</think>'}),lines(prompt,{...final,content:undefined}),
      lines(prompt,{...system,content:'x'.repeat(530000)},final),
    ])expect(read(text)).toBe('');
    expect(read(lines({...system,content:'x'.repeat(530000)},prompt,final))).toBe(final.content);
  });
  it('rejects unknown installations, nested junctions, path substitutions and hard links',()=>{
    const body=lines(prompt,final);
    expect(fixture('other').read(body)).toBe('');
    expect(fixture('antigravity',true).read(body)).toBe('');
    const {read,home,transcriptPath}=fixture();
    const outside=join(home,'transcript.jsonl');
    writeFileSync(outside,body);
    expect(read(body,{transcriptPath:outside})).toBe('');
    linkSync(transcriptPath,join(home,'another.jsonl'));
    expect(read(body)).toBe('');
  });
});
