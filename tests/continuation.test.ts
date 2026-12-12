import {afterEach,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {buildConfig} from '../src/config/loader.js';
import {checkpoint,cardPage,recordWork,taskView,history} from '../src/handoff/task-cards.js';
import {confirmTask,findTask} from '../src/handoff/task-context.js';
import {clearAutoCheckpoints,projectKey} from '../src/handoff/store.js';
import {isContinuation} from '../src/handoff/continuation.js';
import {runHook} from '../src/hooks/runner.js';
import type {RecallDetails} from '../src/search/retrieval-policy.js';

const roots:string[]=[];
afterEach(()=>{for(const r of roots.splice(0))rmSync(r,{recursive:true,force:true});});
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'crossmem-session-'));
  roots.push(root);
  const state=join(root,'state'),cwd=join(root,'West'),other=join(root,'East');
  for(const dir of [state,cwd,other]){
    mkdirSync(dir);
    writeFileSync(join(dir,'package.json'),'{}');
  }
  const cfg=buildConfig({vaultDir:join(root,'vault'),stateDir:state,update:{enabled:false}});
  const seed=()=>checkpoint(state,'codex',cwd,'字幕换行','第一轮','核实末尾');
  const {source}=seed();
  const alt=checkpoint(state,'hermes',other,'字幕换行','另一项目','验证另一端');
  const prompt=async(text:string,session='s1',dir=cwd,who='codex')=>{
    const r=await runHook(who,'user-prompt',{cwd:dir,session_id:session,prompt:text},cfg);
    const message=(r.hookSpecificOutput as {additionalContext?:string})?.additionalContext;
    return message?JSON.parse(message):null;
  };
  return {root,state,cwd,other,cfg,seed,source,alt,prompt};
}
describe('Scoped short continuations',()=>{
  it('recognizes short follow-ups, leaving ordinary requests and approvals alone',()=>{
    for(const text of ['接下来的','继续吧！','接下来干什么？','続けて','Next step?','¿Qué sigue?','계속','weiter','تابع','tiếp tục','próximo passo','продолжай']){
      expect(isContinuation(text),text).toBe(true);
    }
    for(const text of ['好','可以','谢谢','继续处理另一个项目','next step in JavaScript','继续 #77','iOS 继续']){
      expect(isContinuation(text),text).toBe(false);
    }
  });
  it('uses a unique local active task, and never picks globally by recency',async()=>{
    const {source,cwd,cfg,alt,other}=fixture();
    const details:RecallDetails={};
    expect(await findTask(cfg,'接下来的','codex',undefined,details)).toBeNull();
    expect(details.review?.candidates).toHaveLength(2);
    expect((await findTask(cfg,'继续','codex',undefined,{},{cwd}))?.source).toBe(source);
    expect((await findTask(cfg,'next','codex',undefined,{},{cwd:other}))?.source).toBe(alt.source);
    expect(await findTask(cfg,'下一步','codex',undefined,{},{cwd,previousSource:alt.source})).toBeNull();
    expect((await findTask(cfg,'下一步','codex',undefined,{},{previousSource:source}))?.source).toBe(source);
    expect(confirmTask(cfg,'继续','codex',alt.source,0,{cwd})).toBeNull();
    expect(confirmTask(cfg,'继续','codex',source,0,{previousSource:alt.source})).toBeNull();
    expect(confirmTask(cfg,'继续','codex',source,0,{cwd})?.source).toBe(source);
  });
  it('isolates hook cursors by session, project and client and reads the live revision',async()=>{
    const {source,cwd,state,prompt,other,alt}=fixture();
    const second=checkpoint(state,'codex',cwd,'音量控制','界面已完成','验证静音').source;
    await prompt('#'+source);
    await prompt('#'+second,'s2');
    recordWork(state,'hermes',cwd,source,0,'跨端核验完成','新的待办');
    expect(await prompt('接下来的')).toMatchObject({source,revision:1,pending:'新的待办'});
    expect(await prompt('続けて','s2')).toMatchObject({source:second});
    expect((await prompt('next','s3')).review.candidates).toHaveLength(2);
    expect((await prompt('next','s1',cwd,'claude')).review.candidates).toHaveLength(2);
    expect((await prompt('next','s1',other)).source).toBe(alt.source);
    recordWork(state,'codex',cwd,source,1,'完成','');
    expect(await prompt('接下来的')).toBeNull();
    expect(taskView(state,second)?.revision).toBe(0);
  });
  it('can follow an explicit reference from the parent workspace without leaking to a new session',async()=>{
    const {prompt,source,root}=fixture();
    await prompt('#'+source,'s1',root);
    expect((await prompt('接下来的','s1',root)).source).toBe(source);
    const sibling=await prompt('继续','s2',root);
    expect(sibling.source).toBeUndefined();
    expect(sibling.review.candidates).toHaveLength(2);
  });
  it('clears the project cursor on explicit handoff clearing and keeps other sessions independent',async()=>{
    const {source,cwd,state,prompt}=fixture();
    checkpoint(state,'codex',cwd,'编辑按键','按下正常','松开待测');
    await prompt('#'+source);
    expect((await prompt('继续')).source).toBe(source);
    clearAutoCheckpoints(state,projectKey(cwd));
    expect((await prompt('继续')).review.candidates).toHaveLength(2);
  });
  it('does not silently wake a dormant task, or run a model for short prompts',async()=>{
    const {state,cwd,cfg,source}=fixture();
    cfg.search.semanticModelDir=join(state,'missing');
    const db=new DatabaseSync(join(state,'session-memories.db'));
    db.prepare('UPDATE task_origins SET updated=? WHERE source=?').run('2020-01-01T00:00:00Z',source);
    db.close();
    const details:RecallDetails={};
    expect(await findTask(cfg,'继续吧','codex',undefined,details,{cwd})).toBeNull();
    expect(details.review?.candidates[0].source).toBe(source);
    expect(details.degraded).toBeUndefined();
  });
  it('does not fork a card on stop after a reference, and distinguishes repeat runs from retries',async()=>{
    const {source,cwd,cfg,state,prompt,seed}=fixture();
    await prompt('#'+source);
    recordWork(state,'codex',cwd,source,0,'核实通过','检查分页');
    expect(seed().source).toBe(source);
    await runHook('codex','stop',{cwd,session_id:'s1',prompt:'#'+source,last_assistant_message:'已核实通过。\n下一步：检查分页'},cfg);
    expect(cardPage(state).total).toBe(2);
    expect(history(state,source)).toHaveLength(2);
    recordWork(state,'hermes',cwd,source,1,'结束','');
    const restarted=seed().source;
    expect(restarted).not.toBe(source);
    expect(seed().source).toBe(restarted);
    expect(taskView(state,source)?.pending).toBe('');
  });
});
