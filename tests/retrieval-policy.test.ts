import {describe,it,expect,afterEach} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {policies,primaryModels,modelKey,policyFor,inspectRanked,splitQuery} from '../src/search/retrieval-policy.js';
import {models,tiers} from '../src/search/model-catalog.js';
import {buildConfig} from '../src/config/loader.js';
import {buildLocalIndex} from '../src/storage/index-db.js';
import {registerSearchTools,selectVersions} from '../src/mcp/tools/search-tools.js';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {createCloudAdapter} from '../src/storage/cloud.js';
import {createSecretStore} from '../src/config/secrets.js';
import {checkpoint,recordWork,history} from '../src/handoff/task-cards.js';
import {evidenceReader} from '../src/search/evidence.js';
import {taskFilter,transferDirection} from '../src/handoff/task-match.js';
import {activePolicy} from '../src/search/component.js';

const roots:string[]=[];
afterEach(()=>{for(const r of roots.splice(0))rmSync(r,{recursive:true,force:true});});
function sandbox(){
  const dir=mkdtempSync(join(tmpdir(),'cm-strategy-'));
  roots.push(dir);
  const cfg=buildConfig({vaultDir:join(dir,'vault'),stateDir:join(dir,'state'),update:{enabled:false}});
  mkdirSync(cfg.stateDir);mkdirSync(cfg.vaultDir);
  return {cfg,dir};
}
describe('Retrieval tiers',()=>{
  it('blocks opposite actions even when a project name or task ID matches',()=>{
    const row={cwd:'Cloud',source:7,title:'导入失败重试',evidence:'已修复',pending:'验证'};
    for(const q of ['#7 导出','Continuer exportation','Rondo xuất dữ liệu','エクスポート','내보내기','exportación']){
      expect(taskFilter(q)(row),q).toBe(false);
    }
    expect(taskFilter('importar')(row)).toBe(true);
    expect(taskFilter('impor')({...row,title:'导出校验'})).toBe(false);
    expect(transferDirection('important information')).toBeUndefined();
    expect(transferDirection('导入和导出')).toBeUndefined();
  });

  it('binds the three defaults and old identifiers independently of vector dimension',()=>{
    expect(primaryModels).toEqual(['legacy','base','bge']);
    const {cfg,dir}=sandbox();
    cfg.search.semanticModelDir=dir;
    for(const id of tiers){
      writeFileSync(join(dir,'config.json'),JSON.stringify({_name_or_path:models[id].repo}));
      expect(modelKey(models[id].repo)).toBe(id);
      expect(activePolicy(cfg)).toEqual(policyFor(id));
    }
    expect(policyFor('large')).toBe(policies.high);
    expect(policyFor('small')).toBe(policies.low);
    expect(policyFor(modelKey('unrecognized'))).toBe(policies.low);
  });

  for(const [i,policy] of Object.values(policies).entries()){
    it('expands when signals are weak and excludes wrong scopes at level '+i,()=>{
      const list=Array.from({length:100},(_,r)=>({r,score:1-r/100}));
      const opts={tasks:true,historical:false,multi:false,eligible:(id:number)=>id>3};
      const normal=inspectRanked(list,policy,.5,.002,()=>0,opts);
      expect(normal.evaluated).toHaveLength(10*(i+1));
      expect(normal.evaluated[0].r).toBe(4);
      const weak=inspectRanked(list,policy,.5,.01,()=>0,opts);
      expect(weak.extended).toBe(true);
      expect(weak.evaluated).toHaveLength(20*(i+1));
      expect(weak.evaluated.every(r=>r.r>3)).toBe(true);
      expect(splitQuery('one and two；three sowie vier，five',policy.clauses)).toHaveLength(policy.clauses);
    });
  }
  it('uses a bounded number of previous revisions without replacing current evidence',()=>{
    const {dir,cfg}=sandbox();
    const {source}=checkpoint(cfg.stateDir,'codex',dir,'数据库迁移','初始化','待验证');
    for(let i=0;i<8;i++)recordWork(cfg.stateDir,'codex',dir,source,i,'步骤'+i,'剩余'+i);
    for(const policy of Object.values(policies)){
      const counts={history:0,documents:0,clauses:0,initial:0,examined:0,expanded:true};
      const read=evidenceReader(cfg.stateDir,['步骤4'],counts);
      const r={id:String(source),kind:'memory' as const,title:'迁移',body:'步骤7',project:'demo',groupName:'demo',status:''};
      try{
        expect(read.compare(r,policy.lookback)>0).toBe(policy.lookback>=3);
        expect(counts.history).toBe(policy.lookback);
        expect(r.body).toBe('步骤7');
      }finally{read.close();}
    }
    expect(history(cfg.stateDir,source)).toHaveLength(9);
  });
  it('keeps other projects and handles numeric revision ordering',()=>{
    const note=(s:string)=>({title:'共用标题',summary:'摘要',sourceType:'note',evidenceStatus:'unverified' as const,relPath:'notes/任务成果/'+s+'.md',score:1});
    const old=note('阶段/local-17-r2'),later=note('阶段/local-17-r10'),other=note('local-18'),done=note('local-17');
    const items=[old,other,later,done];
    expect(selectVersions(items,'进度',policies.low,3)).toEqual([done,other]);
    expect(selectVersions(items,'历史',policies.low,3)).toEqual([done,later,other]);
    expect(selectVersions(items,'r2',policies.high,1)).toEqual([old]);
  });
  it('looks up related outcomes beyond the initial text match, even without a model',async()=>{
    const {cfg}=sandbox();
    const folder=join(cfg.vaultDir,cfg.layout.notes,'任务成果');
    mkdirSync(join(folder,'阶段'),{recursive:true});
    writeFileSync(join(folder,'阶段','local-31-r1.md'),'# 原始检查\n\n紫蓝围巾测试完成。');
    writeFileSync(join(folder,'local-31.md'),'# 最终验收\n\n全量已验收。');
    buildLocalIndex(cfg);
    const server=new McpServer({name:'tier-test',version:'1'});
    const client=new Client({name:'test',version:'1'});
    registerSearchTools(server,cfg,createCloudAdapter(cfg.cloud,createSecretStore(cfg.stateDir)));
    const [a,b]=InMemoryTransport.createLinkedPair();
    await server.connect(a);await client.connect(b);
    try{
      const query=async(q:string)=>{
        const result=await client.callTool({name:'search_knowledge',arguments:{query:q,limit:2}});
        const content=result.content as {text:string}[];
        return JSON.parse(content[0].text).items.map((x:{title:string})=>x.title);
      };
      expect(await query('紫蓝围巾测试')).toEqual(['最终验收']);
      expect(await query('紫蓝围巾测试 r1')).toEqual(['原始检查','最终验收']);
    }finally{await client.close();await server.close();}
  });
});
