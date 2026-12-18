import {afterEach,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {buildConfig} from '../src/config/loader.js';
import {runHook} from '../src/hooks/runner.js';
import {renderRecall,checkpointExcerpt,smallTalk,contextOnly} from '../src/hooks/recall.js';
import {checkpoint,recordWork} from '../src/handoff/task-cards.js';
import {projectKey} from '../src/handoff/store.js';
import {tokenizer,tokenUsage} from '../src/handoff/usage.js';
import {buildLocalIndex} from '../src/storage/index-db.js';

const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
async function setup(){
  const root=mkdtempSync(join(tmpdir(),'cm-budget-'));
  roots.push(root);
  const state=join(root,'state'),vault=join(root,'vault'),cwd=join(root,'Garden');
  for(const d of [state,vault,cwd])mkdirSync(d);
  writeFileSync(join(cwd,'package.json'),'{}');
  const config=buildConfig({vaultDir:vault,stateDir:state,update:{enabled:false}});
  const enc=await tokenizer();
  const count=(text:string)=>enc.encode(text,[],[]).length;
  const scope={state,project:projectKey(cwd),session:'s',client:'codex',start:false};
  async function ask(prompt:string,client='codex',extra={}){
    const out=await runHook(client,'user-prompt',{cwd,session_id:'s',prompt,...extra},config);
    const normal=out.hookSpecificOutput as {additionalContext:string}|undefined;
    const anti=out.injectSteps as {systemMessage:{systemMessage:string}}[]|undefined;
    return normal?.additionalContext??anti?.[0].systemMessage.systemMessage??'';
  }
  return {scope,ask,count,state,cwd,config,vault};
}

describe('automatic context limits',()=>{
  it('skips small talk in three languages but does not swallow substantive requests',async()=>{
    const {ask,state,cwd}=await setup();
    const {source}=checkpoint(state,'codex',cwd,'你好','测试说明','下一步');
    for(const q of ['你好！','thanks','ありがとうございます。'])expect(await ask(q)).toBe('');
    for(const q of ['继续','こんにちは是敬语吗','hello #1','为什么报错','説明して #2']){
      expect(smallTalk(q)||contextOnly(q)).toBe(false);
    }
    expect(JSON.parse(await ask('#'+source)).source).toBe(source);
    expect(await ask('为什么？')).toBe('');
    expect(JSON.parse(await ask('继续')).source).toBe(source);
  });
  it('reuses previews on each client only until a task or dependency changes',async()=>{
    const {state,cwd,ask,count}=await setup();
    const dep=checkpoint(state,'codex',cwd,'依赖','等待','未完成').source;
    const {source}=checkpoint(state,'codex',cwd,'检查字体','待核对'.repeat(85),'下一步',{dependsOn:[dep]});
    const q='#'+source;
    for(const client of ['codex','antigravity','claude']){
      const full=JSON.parse(await ask(q,client));
      expect(full.plan.blockedBy).toEqual([dep]);
      const repeated=await ask(q,client);
      expect(JSON.parse(repeated)).toMatchObject({unchanged:true,sameCwd:true,source,revision:0,plan:{blockedBy:[dep]}});
      expect(count(repeated)).toBeLessThanOrEqual(60);
      expect(JSON.parse(await ask(q,client,{context_lost:true})).known).toEqual(full.known);
    }
    recordWork(state,'codex',cwd,dep,0,'已验证','');
    expect(JSON.parse(await ask(q))).toMatchObject({revision:0,plan:{blockedBy:[]},pending:'下一步'});
    recordWork(state,'codex',cwd,source,0,'复测通过','检查间距');
    expect(JSON.parse(await ask(q))).toMatchObject({revision:1,pending:'检查间距'});
    recordWork(state,'codex',cwd,source,1,'完成','');
    expect(await ask(q)).toBe('');
  });
  it('limits evidence without reusing partial task previews or losing blocking information',async()=>{
    const {state,cwd,ask,count}=await setup();
    const {source}=checkpoint(state,'codex',cwd,'长内容','🚩'.repeat(195),'🌊'.repeat(195));
    const text=await ask('#'+source);
    const row=JSON.parse(text);
    expect(row.pending).toBe('🌊'.repeat(195));
    expect(row.truncated).toBe(true);
    expect(row.known).toBeUndefined();
    expect(count(text)).toBeLessThanOrEqual(800);
    expect(JSON.parse(await ask('#'+source)).truncated).toBe(true);
  });
  it('handles reordered, alternating and updated items without marking unseen excerpts delivered',async()=>{
    const {scope,count}=await setup();
    const a={key:'a',text:'甲组资料'.repeat(20)}, b={key:'b',text:'乙组资料'.repeat(20)};
    const render=(parts:typeof a[])=>renderRecall(scope,parts,300);
    expect(await render([a,b])).toContain('乙组');
    expect(count(await render([b,a]))).toBeLessThanOrEqual(60);
    expect(await render([a])).toContain('search_knowledge');
    expect(await render([{...b,text:'乙组新内容'},a])).toBe('乙组新内容');
    expect(await render([b])).toBe(b.text);
    const c={key:'c',text:'补充材料'.repeat(120)};
    await render([{key:'d',text:'🚩'.repeat(110)},c]);
    expect(await render([c])).toContain('补充材料');
  });
  it('falls back to a current excerpt when the fingerprint cache is unavailable',async()=>{
    const {scope,state,cwd,ask,config}=await setup();
    const {source}=checkpoint(state,'codex',cwd,'核对缓存','已有记录','等待复核');
    writeFileSync(join(state,'auto-handoff.db'),'not a sqlite database');
    expect(JSON.stringify(await runHook('codex','session-start',{cwd,session_id:'err'},config))).toContain('自动断点不可用');
    expect(JSON.parse(await ask('继续')).degraded).toBe(true);
    expect(JSON.parse(await ask('#'+source)).evidence).toBe('已有记录');
    expect(JSON.parse(await ask('#'+source)).pending).toBe('等待复核');
    const part={key:'a',text:'本次检索的结果'};
    expect(await renderRecall(scope,[part],300)).toBe(part.text);
    expect(await renderRecall(scope,[part],300)).toBe(part.text);
  });
  it('does not fill freed space with weaker hits and never shares a preview across directories',async()=>{
    const {scope,count}=await setup();
    const items=['A','B','C'].map(key=>({key,text:key+' 测试摘要。'.repeat(80)}));
    const first=await renderRecall(scope,items,300);
    expect(count(first)).toBeLessThanOrEqual(300);
    expect(first).not.toContain('C ');
    const repeat=await renderRecall(scope,items,300);
    expect(count(repeat)).toBeLessThanOrEqual(60);
    expect(repeat).not.toContain('C ');
    expect(await renderRecall({...scope,project:'elsewhere'},items,300)).toBe(first);
  });
  it('keeps JSON checkpoints parseable and counts required safety overflows separately',async()=>{
    const {scope,count,state}=await setup();
    const data={来源:'claude',上次提问摘录:'题'.repeat(700),上次回复摘录:'🚩'.repeat(700)};
    const text=await renderRecall({...scope,start:true},[checkpointExcerpt('参考\n'+JSON.stringify(data))],800);
    expect(count(text)).toBeLessThanOrEqual(800);
    expect(JSON.parse(text.split('\n')[1]).来源).toBe('claude');
    const safety='阻塞'.repeat(900);
    expect(await renderRecall(scope,[{safety:true,text:safety}],800)).toBe(safety);
    expect(tokenUsage(state,'2000-01-01').daily).toEqual(expect.arrayContaining([
      expect.objectContaining({kind:'prompt',safety:1}),expect.objectContaining({kind:'start',received:count(text)})]));
  });
  it('applies ordinary and multi-part budgets, folds old outcomes and honors explicit history',async()=>{
    const {ask,vault,config,count}=await setup();
    const dir=join(vault,config.layout.notes,'任务成果','阶段');
    mkdirSync(dir,{recursive:true});
    for(const rev of [1,2,10])writeFileSync(join(dir,'local-5-r'+rev+'.md'),'# 西窗记录\n\n西窗记录 门锁检查 版本'+rev+'。'+'遮光帘使用注意事项。'.repeat(60));
    buildLocalIndex(config);
    const text=await ask('西窗记录');
    expect(text).toContain('local-5-r10.md');
    expect(text).not.toMatch(/local-5-r[12]\.md/);
    expect(count(text)).toBeLessThanOrEqual(300);
    const history=await ask('西窗记录 r2，以及门锁检查','claude');
    expect(history).toContain('local-5-r2.md');
    expect(count(history)).toBeLessThanOrEqual(600);
  });
});
