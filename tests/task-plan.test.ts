import {afterEach,describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {buildConfig} from '../src/config/loader.js';
import {checkpoint,cardPage,history,recordWork,taskView} from '../src/handoff/task-cards.js';
import {editTask} from '../src/handoff/task-edit.js';
import {findTask,confirmTask,taskIntent} from '../src/handoff/task-context.js';
import {autoPriority,completionSignal,type PlanInput} from '../src/handoff/task-plan.js';
import {unfinishedTurns} from '../src/handoff/store.js';
import {runHook} from '../src/hooks/runner.js';
import {saveProgress,outcomePath} from '../src/handoff/outcome.js';
import {handleUiAction} from '../src/ui/service.js';
import type {RecallDetails} from '../src/search/retrieval-policy.js';

const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'cm-plan-'));
  roots.push(root);
  const state=join(root,'state'),cwd=join(root,'Ocean'),vault=join(root,'vault'),configPath=join(root,'config.json');
  for(const dir of [state,cwd,vault])mkdirSync(dir);
  writeFileSync(join(cwd,'package.json'),'{}');
  const cfg=buildConfig({stateDir:state,vaultDir:vault,update:{enabled:false}});
  writeFileSync(configPath,JSON.stringify(cfg));
  const seed=(title:string,pending='核对界面',plan?:PlanInput)=>checkpoint(state,'codex',cwd,title,'已建立',pending,plan).source;
  const view=(id:number)=>taskView(state,id,true)!;
  const revise=(source:number,plan:PlanInput,revision=0)=>editTask(cfg,'settings',{source,revision,plan,reason:'调整关系'});
  const hook=(event:string,text:string)=>runHook('codex',event,{cwd,session_id:'session',...(event==='stop'?{last_assistant_message:text}:{prompt:text})},cfg);
  return {root,state,cwd,vault,cfg,configPath,seed,view,revise,hook};
}
describe('Task planning and corrections',()=>{
  it('creates independent cards for identical steps under different parents through the UI',async()=>{
    const {seed,configPath,cwd,view}=fixture();
    const first=seed('甲'),second=seed('乙');
    const create=(parent:number)=>handleUiAction('taskCreate',{title:'测试标题',cwd,evidence:'待执行',pending:'验证',plan:{parent}},{configPath});
    const a=await create(first),b=await create(second);
    expect(a.source).not.toBe(b.source);
    expect((await create(first)).source).toBe(a.source);
    expect(view(second).plan.children).toEqual([b.source]);
  });
  it('blocks premature closure, releases the parent, and keeps soft links non-blocking',async()=>{
    const {state,cwd,cfg,seed,view}=fixture();
    const parent=seed('主项目'),ref=seed('参考资料'),dep=seed('运行依赖');
    const child=seed('构建','准备验证',{parent,dependsOn:[dep,dep],related:[ref]});
    expect(view(parent).plan.children).toEqual([child]);
    expect(view(ref).plan.linked).toEqual([child]);
    expect(view(child).plan.blockedBy).toEqual([dep]);
    expect((await findTask(cfg,'#'+child,'codex'))?.record).toBeUndefined();
    expect(()=>recordWork(state,'codex',cwd,parent,0,'完成','')).toThrow(/Unfinished/);
    expect(()=>recordWork(state,'codex',cwd,child,0,'完成','')).toThrow(/Unfinished/);
    for(const source of [dep,child,parent])recordWork(state,'codex',cwd,source,0,'完成','');
    expect(view(parent).plan.completion).toBe('done');
    expect(view(ref).pending).toBeTruthy();
    await expect(editTask(cfg,'settings',{source:dep,revision:1,reason:'重开',pending:'再测'})).rejects.toThrow(/Unfinished/);
  });
  it('rejects mixed cycles, self references and cross-project dependencies atomically',async()=>{
    const {state,root,seed,view,revise}=fixture();
    const a=seed('甲'),b=seed('乙','测试',{parent:a}),c=seed('丙','准备',{dependsOn:[a]});
    const other=checkpoint(state,'claude',root,'外部','记录','待办').source;
    await expect(revise(b,{dependsOn:[c]})).rejects.toThrow(/Circular/);
    await expect(revise(a,{parent:b})).rejects.toThrow(/Circular/);
    for(const source of [b,other,9999])await expect(revise(b,{related:[source]})).rejects.toThrow(/project/);
    expect(()=>seed('错误','待办',{parent:9999})).toThrow(/project/);
    expect(cardPage(state).total).toBe(4);
    expect(view(b).revision).toBe(0);
    expect(history(state,b)).toHaveLength(1);
  });
  it('sorts urgent work before pagination, allows a manual override and detects stale edits',async()=>{
    const {seed,state,revise,view}=fixture();
    const a=seed('紧急修复'),b=seed('布局调整'),c=seed('有空再验证');
    expect(cardPage(state,'active',0,1).cards[0].source).toBe(a);
    expect(autoPriority('not urgent')).toBe('low');
    await revise(a,{priority:'low',related:[c]});
    await expect(revise(a,{priority:'high'})).rejects.toThrow(/changed/);
    expect(cardPage(state,'active',0,1).cards[0].source).toBe(b);
    await revise(a,{priority:'auto'},1);
    expect(view(a).plan.related).toEqual([c]);
    expect(view(a).plan.effectivePriority).toBe('high');
    expect(history(state,a)[1].reason).toBe('调整关系');
  });
  it('reads legacy cards without writes and initializes plans only on edit',async()=>{
    const {state,seed,view,revise}=fixture();
    const id=seed('旧版');
    const db=new DatabaseSync(join(state,'session-memories.db'));
    try{
      db.exec('DROP TABLE task_plans');
      expect(view(id).plan.effectivePriority).toBe('normal');
      expect(cardPage(state).total).toBe(1);
      expect(db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_plans'").get()).toBeUndefined();
    }finally{db.close();}
    await revise(id,{priority:'high'});
    expect(view(id).plan.priority).toBe('high');
  });
  it('preserves old outcomes and versioned corrections after reopening a completed task',async()=>{
    const {cwd,state,cfg,seed,vault,configPath}=fixture();
    const source=seed('画面');
    const first=await saveProgress(cfg,'codex',cwd,source,0,'原因：旧判断','');
    const file=join(vault,outcomePath(cfg,String(first.card)));
    const original=readFileSync(file,'utf8');
    const result=await handleUiAction('taskEdit',{source,revision:1,reason:'纠正原因',evidence:'原因：新判断',pending:'再次验证'},{configPath});
    expect(result.revision).toBe(2);
    const end=await saveProgress(cfg,'hermes',cwd,source,2,'验证：已通过','');
    expect(end).toHaveProperty('note');
    expect(readFileSync(file,'utf8')).toBe(original);
    const final=await handleUiAction('outcomeText',{source,revision:3},{configPath});
    expect(final.content).toContain('新判断');
    expect(final.content).not.toContain('旧判断');
    expect(history(state,source)[2].evidence).toContain('旧判断');
    const events=await handleUiAction('cardEvents',{source},{configPath});
    expect((events.events as {note:string}[])[0].note).toBe(final.path);
  });
  it('separates new, related, ambiguous and exact requests',async()=>{
    const {cwd,cfg,seed}=fixture();
    const a=seed('海面渲染','渲染甲'),b=seed('海面渲染','渲染乙');
    const details:RecallDetails={};
    expect(await findTask(cfg,'继续海面渲染','codex',undefined,details,{cwd})).toBeNull();
    expect(details.review?.reason).toBe('conflict');
    expect(taskIntent('新建一个任务')).toBe('new');
    const query='创建子任务 #'+b;
    expect(taskIntent(query)).toBe('related');
    expect(taskIntent('给 #42 新建一个子任务')).toBe('related');
    expect(await findTask(cfg,query,'codex')).toBeNull();
    expect(confirmTask(cfg,query,'codex',b,0)).toBeNull();
    expect((await findTask(cfg,'#'+a,'codex'))?.source).toBe(a);
  });
  it('reports interrupted turns without claiming progress and ignores superseded work',async()=>{
    const {state,cwd,seed,view,hook}=fixture();
    const id=seed('场景测试');
    await hook('user-prompt','#'+id);
    expect(unfinishedTurns(state,cwd,60000)).toMatchObject([{source:id,revision:0}]);
    expect(view(id).revision).toBe(0);
    recordWork(state,'claude',cwd,id,0,'其他端完成','');
    expect(unfinishedTurns(state,cwd,60000)).toEqual([]);
  });
  it('captures structured decisions and failures on stop without forking or double writing',async()=>{
    const {state,cwd,seed,view,hook,cfg,vault}=fixture();
    const id=seed('修正模型');
    await hook('user-prompt','继续 #'+id);
    const answer='决定：改用离线缓存\n失败原因：下载中断\n方案：本地加载\n下一步：测试恢复';
    await hook('stop',answer);
    await hook('stop',answer);
    expect(view(id).revision).toBe(1);
    const note=readFileSync(join(vault,outcomePath(cfg,String(view(id).card),1)),'utf8');
    for(const heading of ['关键决定','失败尝试','解决方案'])expect(note).toContain('## '+heading);
    await hook('user-prompt','继续 #'+id);
    recordWork(state,'hermes',cwd,id,1,'更新','另一轮');
    await hook('stop',answer);
    expect(view(id).revision).toBe(2);
    expect(cardPage(state).total).toBe(1);
  });
  it('never closes on a status inquiry, a failed check or an inferred success',async()=>{
    const {seed,view,hook}=fixture();
    const id=seed('修正坐标');
    await hook('user-prompt','只看 #'+id);
    await hook('stop','验证：已通过\n下一步：无');
    expect(view(id).revision).toBe(0);
    await hook('user-prompt','继续 #'+id);
    await hook('stop','验证：未通过\n下一步：无');
    expect(view(id).revision).toBe(0);
    await hook('user-prompt','继续 #'+id);
    await hook('stop','验证：已通过\n下一步：无');
    expect(view(id).plan.completion).toBe('ready');
    expect(view(id).pending).toBeTruthy();
    expect(completionSignal('验证：未通过','确认完成')).toBe('review');
  });
});
