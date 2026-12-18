import {afterEach,describe,expect,it} from 'vitest';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildConfig} from '../src/config/loader.js';
import {readUsageSample,usageSample} from '../src/ui/usage-sample.js';

const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function setup(){
  const root=mkdtempSync(join(tmpdir(),'cm-trial-'));
  roots.push(root);
  const dir=join(root,'真实三端联调-20260903');
  mkdirSync(dir);
  function put(name:string,...rows:object[]){
    writeFileSync(join(dir,name+'.jsonl'),rows.map(x=>JSON.stringify(x)).join('\r\n')+'\r\n');
  }
  return {root,dir,put};
}
const codex={
  i:1,answer:{correct:true},model:'gpt-test',status:'completed',events:['userMessage','agentMessage'],
  stats:[{inputTokens:80,cachedInputTokens:25,outputTokens:5}],
  before:[{mins:10080,used:8},{mins:300,used:0}],after:[{mins:300,used:1},{mins:10080,used:9}]
};
const ag={
  i:1,answer:{correct:false},status:'SUCCESS',model:'claude-test',
  observed:[{input:120,cached:40,output:8}],usage:{input_tokens:120,output_tokens:8},
  toolNames:['call_mcp_tool'],before:[63,88],after:[63,87]
};
describe('Separate development client benchmark',()=>{
  it('uses only the corrected runs, client-specific quota units and distinct model events',()=>{
    const {root,put}=setup();
    put('codex',codex);
    expect(readUsageSample(root)).toBeNull();
    put('codex-repeat',{...codex,i:0}, {...codex,i:2,events:['mcpToolCall'],stats:[...codex.stats,...codex.stats],
      after:[{mins:300,used:4},{mins:10080,used:10}]},codex);
    put('antigravity',{...ag,i:0},ag,{...ag,i:2,answer:{correct:true},toolNames:[],before:ag.after,after:[62,87],
      usage:{input_tokens:140,output_tokens:12},observed:[{input:20,cached:100,output:4}]});
    put('claude',{i:1,isError:true,meta:{model:'claude-test'},answer:{correct:false},tools:[],requests:0,
      usage:{input_tokens:0,output_tokens:0,cache_read_input_tokens:0},extra:'untrusted transcript'});
    const result=readUsageSample(root);
    expect(result?.date).toBe('2026-09-03');
    expect(result?.clients).toEqual([
      {client:'codex',model:'gpt-test',attempts:2,correct:2,calls:3,input:240,output:15,cached:75,mcp:1,
        shortBefore:100,shortAfter:96,weekBefore:92,weekAfter:90},
      {client:'claude',model:'claude-test',attempts:0,correct:0,calls:null,input:null,output:null,cached:null,mcp:null,
        shortBefore:null,shortAfter:null,weekBefore:null,weekAfter:null},
      {client:'antigravity',model:'claude-test',attempts:2,correct:1,calls:2,input:140,output:12,cached:140,mcp:1,
        shortBefore:88,shortAfter:87,weekBefore:63,weekAfter:62}
    ]);
    expect(usageSample(buildConfig({stateDir:join(root,'state'),vaultDir:join(root,'vault')}))).toBeNull();
  });

  it('isolates malformed files, missing fields and unknown measurements',()=>{
    const {root,dir,put}=setup();
    put('codex-repeat',{...codex,stats:[{inputTokens:22,outputTokens:0}],before:null,after:null});
    put('antigravity',{...ag,before:[-1,120]});
    writeFileSync(join(dir,'claude.jsonl'),'broken');
    const result=readUsageSample(root);
    expect(result?.clients).toHaveLength(1);
    expect(result?.clients[0]).toMatchObject({client:'codex',calls:1,cached:null,shortBefore:null,weekAfter:null});
    put('codex-repeat',codex,codex);
    expect(readUsageSample(root)).toBeNull();
    put('codex-repeat',{...codex,model:'untrusted text'});
    expect(readUsageSample(root)).toBeNull();
    expect(readUsageSample(join(root,'missing'))).toBeNull();
  });
});
