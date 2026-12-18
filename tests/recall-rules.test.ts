import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {handoffRule} from '../src/cli/client-config.js';
import {buildConfig} from '../src/config/loader.js';
import {registerHandoffTools} from '../src/mcp/tools/handoff-tools.js';

describe('Cross-client recall guidance',()=>{
  it('keeps ordinary follow-ups and trusted same-turn previews off the task lookup path',()=>{
    const skill=readFileSync('plugin/skills/crossmem/SKILL.md','utf8');
    expect(handoffRule).not.toMatch(/every follow-up/i);
    expect(handoffRule).toMatch(/skip task_resume.*ordinary follow-ups.*this turn/i);
    expect(skill).not.toMatch(/每次追问.*调用 task_resume/);
    expect(skill).toMatch(/普通追问.*本轮.*跳过 task_resume/);
    expect(skill).toMatch(/unchanged=true.*缺少.*省略 known/);
    for(const text of [skill,handoffRule]){
      expect(text).toContain('plan.blockedBy');
      expect(text).toContain('task_progress');
      expect(text).toContain('Stop');
    }
  });

  it('makes an unresolved lookup conditional on needing saved context',async()=>{
    const server=new McpServer({name:'rules',version:'1'},{instructions:handoffRule});
    const client=new Client({name:'reader',version:'1'});
    registerHandoffTools(server,buildConfig({stateDir:join(process.cwd(),'tests','no-saved-tasks')}));
    const [a,b]=InMemoryTransport.createLinkedPair();
    try{
      await server.connect(a);
      await client.connect(b);
      const resume=(await client.listTools()).tools.find(t=>t.name==='task_resume');
      expect(resume?.description).toMatch(/skip.*ordinary follow-ups/i);
      const result=await client.callTool({name:'task_resume',arguments:{query:'请解释上面这句话'}});
      const reply=JSON.parse((result.content as {text:string}[])[0].text);
      expect(reply).toMatchObject({intent:'unknown',task:null});
      expect(reply.next).toMatch(/recover_context only if/i);
    }finally{await client.close();await server.close();}
  });
});
