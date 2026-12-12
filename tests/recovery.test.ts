import {afterEach,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {buildConfig} from '../src/config/loader.js';
import {registerRecoveryTools} from '../src/mcp/tools/recovery-tools.js';
import {registerHandoffTools} from '../src/mcp/tools/handoff-tools.js';
import {registerSearchTools} from '../src/mcp/tools/search-tools.js';
import {registerKnowledgeTools} from '../src/mcp/tools/knowledge-tools.js';
import {createSecretStore} from '../src/config/secrets.js';
import {createCloudAdapter} from '../src/storage/cloud.js';
import {checkpoint,recordWork,taskView,history} from '../src/handoff/task-cards.js';
import {buildLocalIndex,indexDbPath} from '../src/storage/index-db.js';
import {defaultSnapshotPath,writeSnapshotTurns} from '../src/storage/snapshot.js';
import {saveExplicitMemory} from '../src/memory/store.js';

const cleanups:(()=>Promise<void>)[]=[];
afterEach(async()=>{for(const fn of cleanups.splice(0))await fn();});
async function setup(broken=false){
  const root=mkdtempSync(join(tmpdir(),'cm-recovery-'));
  const vaultDir=join(root,'vault'),stateDir=join(root,'state'),cwd=join(root,'Fern');
  for(const d of [vaultDir,stateDir,cwd])mkdirSync(d);
  const config=buildConfig({stateDir,vaultDir,update:{enabled:false}});
  if(broken)config.search.semanticModelDir=join(root,'missing-model');
  const server=new McpServer({name:'recover',version:'1'});
  registerRecoveryTools(server,config);
  registerHandoffTools(server,config);
  registerKnowledgeTools(server,config);
  registerSearchTools(server,config,createCloudAdapter(config.cloud,createSecretStore(stateDir)));
  const client=new Client({name:'tester',version:'1'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  await server.connect(a);await client.connect(b);
  cleanups.push(async()=>{await client.close();await server.close();rmSync(root,{recursive:true,force:true});});
  async function call(name:string,args:Record<string,unknown>){
    const result=await client.callTool({name,arguments:args});
    if(result.isError)throw Error((result.content as {text:string}[])[0].text);
    return JSON.parse((result.content as {text:string}[])[0].text);
  }
  return {root,stateDir,vaultDir,cwd,config,call};
}
describe('Local-first recovery and evidence review',()=>{
  it('recovers text beyond the preview in a superseded revision with the matching offset',async()=>{
    const {cwd,stateDir,call}=await setup();
    const {source}=checkpoint(stateDir,'codex',cwd,'展示系统','长'.repeat(1200)+'KITECOBALT','准备测试');
    recordWork(stateDir,'codex',cwd,source,0,'横版验证成功','复查竖版');
    const query='KITECOBALT';
    const first=await call('task_resume',{query});
    expect(first.task).toBeNull();
    expect(first.review.candidates[0].source).toBe(source);
    const result=await call('recover_context',{scope:'task',query});
    const candidate=result.candidates[0];
    expect(candidate).toMatchObject({source,revision:1,pending:'复查竖版',match:{revision:0,field:'evidence'}});
    expect(candidate.match.offset).toBeGreaterThan(1000);
    const original=await call('task_history',{source,revision:0,offset:candidate.match.offset,limit:120});
    expect(original.content).toContain(query);
    const selected=await call('task_resume',{query,confirm:{source,revision:1}});
    expect(selected.task).toMatchObject({source,revision:1,pending:'复查竖版'});
    expect(selected).not.toHaveProperty('next');
    expect(history(stateDir,source)).toHaveLength(2);
  });
  it('does not substitute a lexical winner after model failure, and uses agent translations',async()=>{
    const {stateDir,cwd,call}=await setup(true);
    const {source}=checkpoint(stateDir,'codex',cwd,'相册顺序','拍摄时间排序','测试跨时区');
    const res=await call('task_resume',{query:'相册顺序'});
    expect(res).toMatchObject({degraded:true,task:null});
    const query='¿Cómo se ordenan las fotos del álbum?';
    const found=await call('recover_context',{scope:'task',query,variants:['相册顺序','跨时区']});
    expect(found.candidates[0].source).toBe(source);
    expect(found.candidates[0]).not.toHaveProperty('cwd');
    expect(taskView(stateDir,source)?.revision).toBe(0);
  });
  it('never lets rewrites, seeds, stale reviews or completion override hard constraints',async()=>{
    const {stateDir,cwd,call}=await setup();
    const {source}=checkpoint(stateDir,'codex',cwd,'Windows v1.2 导出','成功','复测');
    const confirm={source,revision:0};
    for(const query of ['Fern iOS','project Orchid','Fern v1.20','Fern 导入','#99999']){
      const found=await call('recover_context',{scope:'task',query,variants:['Windows v1.2 导出'],sources:[source]});
      expect(found.candidates).toHaveLength(0);
      expect((await call('task_resume',{query,confirm})).task).toBeNull();
    }
    recordWork(stateDir,'codex',cwd,source,0,'通过一项','再测一项');
    expect((await call('task_resume',{query:'Fern Windows',confirm})).task).toBeNull();
    recordWork(stateDir,'codex',cwd,source,1,'通过','');
    expect((await call('task_resume',{query:'Fern Windows',confirm:{source,revision:2}})).task).toBeNull();
    expect((await call('recover_context',{scope:'task',query:'Fern Windows'})).candidates).toEqual([]);
  });
  it('returns bounded candidates for ambiguity, never recording work on a lookup',async()=>{
    const {stateDir,cwd,call}=await setup();
    for(let i=0;i<5;i++)checkpoint(stateDir,'codex',cwd,'调试模块'+i,'已记录指标','重跑');
    const query='调试模块';
    const found=await call('recover_context',{scope:'task',query});
    expect(found.candidates).toHaveLength(2);
    expect(found.nextOffset).toBe(2);
    const page=await call('recover_context',{scope:'task',query,offset:found.nextOffset});
    expect(page.candidates).toHaveLength(2);
    const ids=[...found.candidates,...page.candidates].map(x=>x.source);
    expect(new Set(ids).size).toBe(4);
    expect((await call('task_resume',{query})).task).toBeNull();
    for(const item of found.candidates)expect(item.revision).toBe(0);
  });
  it('finds notes and memories locally despite a missing model, supports paged note reading',async()=>{
    const {stateDir,cwd,vaultDir,config,call}=await setup(true);
    writeFileSync(join(vaultDir,'a.md'),'# 西窗管理\n\n高温关闭西窗，离场登记。\npassword=FAKE_SENTINEL');
    saveExplicitMemory(stateDir,{cwd,title:'西窗管理',summary:'访客登记在东门'});
    buildLocalIndex(config);
    const first=await call('search_knowledge',{query:'西窗管理'});
    expect(first.items[0].title).toBe('西窗管理');
    expect(first.recovery.reason).toBe('model_error');
    const result=await call('recover_context',{scope:'knowledge',query:'la fenêtre ouest',variants:['西窗管理']});
    expect(result.notes[0].path).toBe('a.md');
    expect(result.memories[0].summary).toContain('东门');
    const a=await call('read_note',{path:'a.md',limit:5});
    const b=await call('read_note',{path:'a.md',offset:a.nextOffset,limit:100});
    expect(a.content+b.content).toContain('离场登记');
    expect(JSON.stringify([a,b,result])).not.toContain('FAKE_SENTINEL');
  });
  it.each(['missing','broken','ok'])('recovers notes and imported turns with a %s index',async status=>{
    const {stateDir,config,vaultDir,call}=await setup();
    writeFileSync(join(vaultDir,'notes.md'),'# Архив\n\nЛунная тропа');
    writeFileSync(join(vaultDir,'old.md'),'---\nevidence_status: archived\n---\n# Лунная тропа\n\nЛунная тропа');
    await writeSnapshotTurns(defaultSnapshotPath(stateDir),[{id:'abc',convId:'c',convTitle:'Archive',createdAt:'2026-01-10',question:'Лунная тропа',answer:'Последняя станция\npassword=FAKE_SENTINEL'}]);
    if(status==='broken')writeFileSync(indexDbPath(config),'intentionally invalid test index');
    if(status==='ok')buildLocalIndex(config);
    const found=await call('recover_context',{scope:'knowledge',query:'Moon walk',variants:['Лунная тропа']});
    expect(found.notes.map((x:{path:string})=>x.path)).toEqual(['notes.md']);
    expect(found.history[0].id).toBe('abc');
    const a=await call('read_history_turn',{id:'abc',limit:4});
    const b=await call('read_history_turn',{id:'abc',offset:a.nextOffset,limit:200});
    expect(a.content+b.content).toContain('Последняя станция');
    expect(JSON.stringify([a,b,found])).not.toContain('FAKE_SENTINEL');
  });
  it('prompts for alternate terms first and never invents a hit',async()=>{
    const {config,call}=await setup();
    buildLocalIndex(config);
    expect((await call('search_knowledge',{query:'NoSuchItem'})).recovery.reason).toBe('no_match');
    const a=await call('recover_context',{scope:'task',query:'NoSuchItem'});
    expect(a.candidates).toEqual([]);expect(a.next).toContain('Retry');
    const b=await call('recover_context',{scope:'task',query:'NoSuchItem',variants:['Sprocket']});
    expect(b.next).toContain('ask');
  });
});
