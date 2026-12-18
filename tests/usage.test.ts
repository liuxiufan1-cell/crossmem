import {afterEach,describe,expect,it} from 'vitest';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {z} from 'zod';
import {buildConfig} from '../src/config/loader.js';
import {dashboard} from '../src/ui/dashboard.js';
import {agentReceipt,recordHookUsage,tokenizer,tokenUsage} from '../src/handoff/usage.js';
import {installUsage} from '../src/mcp/telemetry.js';
import {textResult} from '../src/mcp/helpers.js';

const cleanups:(()=>Promise<void>)[]=[];
afterEach(async()=>{for(const fn of cleanups.splice(0))await fn();});
async function setup(){
  const root=mkdtempSync(join(tmpdir(),'cm-estimate-'));
  const stateDir=join(root,'state'),vaultDir=join(root,'vault');
  for(const d of [stateDir,vaultDir])mkdirSync(d);
  const config=buildConfig({stateDir,vaultDir,update:{enabled:false}});
  const server=new McpServer({name:'local',version:'1'});
  installUsage(server,stateDir);
  const inputSchema={query:z.string(),limit:z.number().default(5)};
  server.registerTool('task_resume',{inputSchema},async({query,limit})=>textResult(query+limit));
  server.registerTool('task_progress',{inputSchema},async args=>
    agentReceipt(stateDir,1,args,{summary:args.query},{ok:true}));
  server.registerTool('save_memory',{inputSchema},async()=>textResult('已保存'));
  server.registerTool('crossmem_ui_action',{inputSchema},async()=>textResult('app'));
  const client=new Client({name:'test',version:'1'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  await server.connect(a);await client.connect(b);
  cleanups.push(async()=>{await client.close();await server.close();rmSync(root,{recursive:true,force:true});});
  return {stateDir,config,client,file:join(stateDir,'token-usage.db')};
}

describe('local global estimates',()=>{
  it('aggregates hook metrics by category with no task database and no project attribution',async()=>{
    const {config,stateDir}=await setup();
    expect((await dashboard(config,7,'')).tokenUsage.daily).toEqual([]);
    recordHookUsage(stateDir,'start',804,0,0,'safety');
    recordHookUsage(stateDir,'prompt',36,200,2);
    recordHookUsage(stateDir,'prompt',60,80,1,'identity');
    const summary=await dashboard(config,7,'other-project');
    expect(summary.usage.every(d=>d.agent===0&&d.sent===0&&d.received===0)).toBe(true);
    expect(summary.tokenUsage).toMatchObject({scope:'global',encoding:'o200k_base',daily:[
      {kind:'prompt',calls:2,received:96,saved:280,duplicates:3,identity:1},
      {kind:'start',calls:1,received:804,safety:1}
    ]});
    expect(tokenUsage(stateDir,'9999-01-01').daily).toEqual([]);
  });

  it('counts submitted MCP arguments before defaults, text replies and task writes once, excluding app actions',async()=>{
    const {stateDir,client,file}=await setup();
    const args={query:'isolated_measurement_content_測試'};
    for(const name of ['task_resume','task_progress','save_memory','crossmem_ui_action']){
      const res=await client.callTool({name,arguments:args});
      expect(res.isError).toBeFalsy();
    }
    const enc=await tokenizer();
    const count=(s:string)=>enc.encode(s,[],[]).length;
    const sent=count(JSON.stringify(args));
    expect(tokenUsage(stateDir,'2000-01-01').daily).toMatchObject([
      {kind:'query',calls:1,sent,received:count(args.query+'5')},
      {kind:'record',calls:1,sent,received:count('{"ok":true}')},
      {kind:'write',calls:1,sent,received:count('已保存')}
    ]);
    expect(readFileSync(file).includes(Buffer.from(args.query))).toBe(false);
  });

  it('keeps replies, errors and legacy summaries usable when accounting fails',async()=>{
    const {client,file,config,stateDir}=await setup();
    writeFileSync(file,'damaged');
    recordHookUsage(stateDir,'prompt',10,0,0);
    const result=await client.callTool({name:'task_resume',arguments:{query:'hello'}});
    expect(result.content).toEqual([{type:'text',text:'hello5'}]);
    expect((await client.callTool({name:'task_resume',arguments:{}})).isError).toBe(true);
    expect((await dashboard(config,7,'')).tokenUsage.daily).toEqual([]);
  });
});
