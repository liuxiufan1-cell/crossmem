import {afterEach,describe,expect,it} from 'vitest';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildConfig} from '../src/config/loader.js';
import {runHook} from '../src/hooks/runner.js';
import {checkpoint,recordWork,taskView,cardPage} from '../src/handoff/task-cards.js';
import {saveManualHandoff} from '../src/handoff/store.js';
import {readFocus} from '../src/handoff/continuation.js';
import {dashboard} from '../src/ui/dashboard.js';
import {handoffRule} from '../src/cli/client-config.js';
import {buildLocalIndex} from '../src/storage/index-db.js';

const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function setup(){
  const root=mkdtempSync(join(tmpdir(),'daily-'));
  roots.push(root);
  const cwd=join(root,'Glass'),stateDir=join(root,'state'),vaultDir=join(root,'vault');
  for(const d of [cwd,stateDir,vaultDir])mkdirSync(d);
  writeFileSync(join(cwd,'package.json'),'{}');
  const cfg=buildConfig({vaultDir,stateDir,cloud:{enabled:false},update:{enabled:false}});
  const seed=(title:string,dep?:number)=>checkpoint(stateDir,'codex',cwd,title,'字体检查','测试小屏',dep?{dependsOn:[dep]}:undefined).source;
  const session=(client:string,id='s')=>{
    const base=client==='antigravity'?{workspacePaths:[cwd],conversationId:id}:{cwd,session_id:id};
    const event=(name:string,args={})=>runHook(client,name,{...base,...args},cfg);
    const ask=async(prompt:string,extra={})=>{
      const out=await (client==='antigravity'?event('pre-invocation',{lastUserInput:prompt,...extra}):event('user-prompt',{prompt,...extra}));
      return (out.injectSteps as {systemMessage:{systemMessage:string}}[])?.[0].systemMessage.systemMessage
        ??(out.hookSpecificOutput as {additionalContext:string})?.additionalContext??'';
    };
    return {ask,event,read:async(prompt:string)=>JSON.parse(await ask(prompt)||'{}'),
      stop:(reply:string)=>event('stop',client==='antigravity'?{response:reply}:{last_assistant_message:reply})};
  };
  const handoff=(source:number,blockers='')=>saveManualHandoff(stateDir,{cwd,project:'Glass',taskSource:source,
    summary:'字体检查',nextSteps:'测试小屏',blockers,fromClient:'codex'});
  return {cwd,stateDir,cfg,seed,session,handoff,view:(src:number)=>taskView(stateDir,src)!};
}

describe('daily local execution',()=>{
  it.each([
    ['codex','继续','测试通过。下一步：检查宽屏','进度怎么样？'],
    ['claude','continue','I fixed the input layout. We still need to test on mobile.','current status'],
    ['antigravity','続けて','入力欄を修正しました。次は履歴を確認します。','進捗は？'],
  ])('%s uses only hooks for a routine update, a status read and a repeated follow-up',async(client,command,result,status)=>{
    const {seed,session,view,cfg,cwd}=setup();
    const source=seed('字体设置'),s=session(client);
    expect(await s.read(command)).toMatchObject({source,revision:0,localStop:true});
    await s.stop(result);
    expect(view(source)).toMatchObject({revision:1,evidence:result});
    const current=await s.read(status);
    expect(current).toMatchObject({source,revision:1,evidence:result});
    expect(current.localStop).toBeUndefined();
    await s.stop('验证：已通过。下一步：无');
    expect(view(source).revision).toBe(1);
    expect(await s.read(command)).toMatchObject({source,revision:1,unchanged:true,localStop:true});
    const d=await dashboard(cfg,7,cwd);
    expect(d.usage.at(-1)).toMatchObject({local:1,agent:0});
    expect(d.tokenUsage.daily.map(r=>r.kind)).toEqual(['prompt']);
  });
  it('preserves multiple open tasks and resolves only an explicit live handoff',async()=>{
    const {seed,session,handoff,cwd,stateDir}=setup();
    const a=seed('字体设置'),b=seed('键盘操作');
    await handoff(a);
    const s=session('claude');
    expect((await s.read('进度如何')).review.reason).toBe('ambiguous');
    expect(readFocus(stateDir,'claude',cwd,'s')).toBeUndefined();
    expect((await s.read('继续')).source).toBeUndefined();
    expect(await s.read('resume handoff')).toMatchObject({source:a,revision:0,localStop:true});
    expect((await s.read('当前任务进度')).source).toBe(a);
    await handoff(b,'等待资源');
    expect((await s.read('接手接力棒')).source).toBeUndefined();
    await handoff(a);
    recordWork(stateDir,'codex',cwd,a,0,'验收完毕','');
    expect((await s.read('引き継ぎを再開')).source).toBeUndefined();
  });
  it('does not advertise a blocked, unpaired or cross-project update and never saves stale evidence',async()=>{
    const {seed,session,stateDir,cwd,view}=setup();
    const a=seed('依赖'),b=seed('构建',a),s=session('codex');
    expect((await s.read('继续 #'+b)).localStop).toBeUndefined();
    await s.stop('已修复了界面。下一步：检查键盘');
    expect(view(b).revision).toBe(0);
    expect((await session('codex','').read('继续 #'+a)).localStop).toBeUndefined();
    const sibling=join(cwd,'..','Sibling');mkdirSync(sibling);
    const other=checkpoint(stateDir,'codex',sibling,'其它目录','完成一项','还要两项').source;
    expect((await s.read('继续 #'+other)).localStop).toBeUndefined();
    expect((await s.read('继续 #'+a)).localStop).toBe(true);
    recordWork(stateDir,'claude',cwd,a,0,'其他端已检查','下一轮');
    await s.stop('已修复了界面。下一步：检查键盘');
    expect(view(a)).toMatchObject({revision:1,evidence:'其他端已检查'});
    expect(cardPage(stateDir).total).toBe(3);
  });
  it.each(['codex','claude'])('%s refreshes task and knowledge visibility after compaction',async client=>{
    const {cfg,seed,session}=setup();
    const a=seed('桌面字体'),s=session(client);
    writeFileSync(join(cfg.vaultDir,'west.md'),'# 紫花钟楼\n\n紫花钟楼的开门时间在下午。');
    buildLocalIndex(cfg);
    expect(await s.ask('紫花钟楼')).toContain('开门时间');
    expect(await s.ask('紫花钟楼')).toContain('[CrossMem 知识召回] 同上');
    expect((await s.read('继续 #'+a)).known).toBeTruthy();
    expect((await s.read('继续')).unchanged).toBe(true);
    expect(await s.event('post-compact')).toEqual({});
    expect((await s.read('继续')).known).toBeTruthy();
    expect(await s.ask('紫花钟楼')).toContain('开门时间');
  });
  it('uses both title and pending for a focused recheck, never breaking a tie with recency',async()=>{
    const {seed,session,view,stateDir,cwd}=setup();
    const source=seed('字体设置'),s=session('codex');
    await s.ask('继续 #'+source);
    await s.stop('明白。');
    const check=await s.read('检查小屏字体');
    expect(check).toMatchObject({source,unchanged:true,localStop:true});
    await s.stop('验证：小屏字体测试通过。下一步：复查宽屏');
    expect(view(source)).toMatchObject({revision:1,pending:'复查宽屏'});
    const other=checkpoint(stateDir,'codex',cwd,'字体间距','准备检查','复查宽屏').source;
    await s.ask('继续 #'+source);
    await s.stop('收到。');
    expect((await s.read('检查宽屏字体')).review.reason).toBe('ambiguous');
    await s.stop('已完成了验证。下一步：检查其他界面');
    expect(view(source).revision).toBe(1);
    expect(view(other).revision).toBe(0);
    expect(cardPage(stateDir).total).toBe(2);
  });
  it('signals a verified duplicate note even with a new memory hit',async()=>{
    const {cfg,session}=setup();
    writeFileSync(join(cfg.vaultDir,'north.md'),'# 北门照明\n\n北门照明双控检查，从左侧开始。');
    buildLocalIndex(cfg);
    const s=session('codex');
    expect(await s.ask('北门照明')).toContain('左侧');
    await s.stop('好的。');
    const repeat=await s.ask('北门照明');
    expect(repeat).toContain('[CrossMem 知识召回]');
    expect(repeat).not.toContain('左侧');
  });
  it('does not treat cancelled or still-running turns as work',async()=>{
    const {seed,session,view}=setup();
    const a=seed('测试菜单'),s=session('antigravity');
    await s.ask('继续 #'+a);
    for(const fields of [{fullyIdle:false},{terminationReason:'USER_CANCELED'},{error:'failed'},{rootConversationId:'other'}]){
      await s.event('stop',{response:'验证：测试通过。下一步：键盘复测',...fields});
    }
    expect(view(a).revision).toBe(0);
  });
  it('keeps the two compaction bindings and task rules in sync',()=>{
    for(const name of ['codex-hooks','hooks']){
      const {hooks}=JSON.parse(readFileSync('plugin/hooks/'+name+'.example.json','utf8'));
      expect(hooks.PostCompact[0].hooks[0].command).toContain('--event post-compact');
    }
    expect(handoffRule).toContain('localStop:true');
    expect(handoffRule).toContain('zero extra CrossMem calls');
    expect(handoffRule).not.toContain('once per decision, failure, milestone');
  });
});
