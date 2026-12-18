import {afterEach,describe,expect,it} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildConfig} from '../src/config/loader.js';
import {cardPage,checkpoint,history,recordWork,taskView} from '../src/handoff/task-cards.js';
import {findTask} from '../src/handoff/task-context.js';
import {outcomePath} from '../src/handoff/outcome.js';
import {progressReport} from '../src/handoff/dialogue.js';
import {runHook} from '../src/hooks/runner.js';
import type {RecallDetails} from '../src/search/retrieval-policy.js';

const roots:string[]=[];
afterEach(()=>{for(const path of roots.splice(0))rmSync(path,{recursive:true,force:true});});
function setup(){
  const root=mkdtempSync(join(tmpdir(),'cm-dialogue-'));
  roots.push(root);
  const state=join(root,'state'),cwd=join(root,'Garden'),vault=join(root,'vault');
  for(const dir of [state,cwd,vault])mkdirSync(dir);
  writeFileSync(join(cwd,'package.json'),'{}');
  const cfg=buildConfig({stateDir:state,vaultDir:vault,update:{enabled:false}});
  const seed=(title:string,next:string)=>checkpoint(state,'codex',cwd,title,'已检查目录',next).source;
  const view=(source:number)=>taskView(state,source,true)!;
  const prompt=async(prompt:string,session_id='s')=>{
    const out=await runHook('codex','user-prompt',{cwd,prompt,session_id},cfg);
    return (out.hookSpecificOutput as {additionalContext?:string})?.additionalContext??'';
  };
  const stop=(last_assistant_message:string,session_id='s')=>runHook('codex','stop',{cwd,session_id,last_assistant_message},cfg);
  const lookup=(query:string,details:RecallDetails={},previousSource?:number)=>findTask(cfg,query,'codex',undefined,details,{cwd,previousSource});
  return {state,cwd,vault,cfg,view,seed,lookup,prompt,stop};
}

describe('Natural follow-ups',()=>{
  it('uses the distinctive next step of same-title tasks even when another task was in focus',async()=>{
    const {seed,prompt,lookup}=setup();
    const sky=seed('场景编辑器','修复天空贴图接缝');
    const sea=seed('场景编辑器','复测海面反射闪烁');
    await prompt('#'+sky);
    const query='接着弄昨天那个场景编辑器，海面反射闪烁那块';
    expect((await lookup(query,{},sky))?.source).toBe(sea);
    expect(JSON.parse(await prompt(query)).source).toBe(sea);
    expect(JSON.parse(await prompt('接着弄刚才那个吧')).source).toBe(sea);
  });
  it('handles partial topics in the middle of the request, not only complete titles',async()=>{
    const {seed,lookup,prompt}=setup();
    const id=seed('移动端相册多选','修正横屏预览的裁切');
    seed('相册设置','重新排序图片');
    const q='昨天那个横屏预览裁切的问题，咱们接着做吧';
    expect((await lookup(q))?.source).toBe(id);
    expect(JSON.parse(await prompt(q)).source).toBe(id);
  });
  it('keeps ties and competing subjects for review and rejects explicit scope conflicts',async()=>{
    const {seed,lookup}=setup();
    const a=seed('Windows 音频导出','测试断点续传');
    seed('Windows 音频导出','测试断点续传和暂停');
    seed('相册布局','检查横屏预览');
    const details:RecallDetails={};
    expect(await lookup('继续音频导出的断点续传',details,a)).toBeNull();
    expect(details.review?.candidates.length).toBeGreaterThan(1);
    for(const q of ['继续 iOS 音频导出','继续音频导入的断点续传','新建任务：音频导出','继续断点续传和横屏预览']){
      expect(await lookup(q),q).toBeNull();
    }
  });
  it('matches options actually offered by the same session and never copies that cursor to another session',async()=>{
    const {seed,prompt,stop}=setup();
    const id=seed('交接面板','完善界面');seed('调试接口','核对分页');
    const offered='1. **条件过滤** — 按日期。\n2. **颜色分组** — 按项目。';
    await prompt('查看 #'+id);
    await stop(offered);
    expect(await prompt(offered,'other')).not.toContain('"source":'+id+',');
    expect(JSON.parse(await prompt(offered)).source).toBe(id);
  });
  it('looks beyond the card preview and uses active titles or pending steps in English and Japanese',async()=>{
    const {seed,lookup}=setup();
    const id=seed('多端检验','注意。'.repeat(120)+'修复光照贴图接缝');
    const en=seed('Photo viewer','Check landscape preview');
    const ja=seed('履歴管理','通知設定の修正');
    expect((await lookup('接着做光照贴图接缝'))?.source).toBe(id);
    expect((await lookup('Resume the landscape preview.'))?.source).toBe(en);
    expect((await lookup('前回の通知設定の続きをお願いします'))?.source).toBe(ja);
  });
  it('uses prior focus for pronouns but never picks a recent card from another session',async()=>{
    const {seed,prompt,lookup}=setup();
    const id=seed('任务卡界面','验证保存');seed('同步状态','补测下载');
    await prompt('#'+id);
    expect(JSON.parse(await prompt('还是刚才那个，接着来')).source).toBe(id);
    expect(JSON.parse(await prompt('接着弄刚才那个吧','other')).source).toBeUndefined();
    expect((await lookup('接着弄刚才那个吧',{},id))?.source).toBe(id);
  });
  it('can follow a selection copied from the current task, without treating bare numbers as a selection',async()=>{
    const {seed,lookup,prompt}=setup();
    const id=seed('任务卡系统','完善智能识别和自动记录');
    seed('图表','验证颜色');
    const query='1. **智能识别** — 判断任务。\n2. **自动记录** — 减少固定标记。';
    expect((await lookup(query,{},id))?.source).toBe(id);
    await prompt('#'+id);
    expect(JSON.parse(await prompt(query)).source).toBe(id);
    expect(await lookup('1、2',{},id)).toBeNull();
  });
});
describe('Natural stop receipts',()=>{
  it('stores facts and remaining work without field labels, with no duplicate on replay',async()=>{
    const {seed,view,prompt,stop,state,cfg,vault}=setup();
    const id=seed('相册编辑','检查资源');
    await prompt('继续 #'+id);
    const reply='试过重建缓存，但没有解决。根因是图片尺寸不一致。我们决定保留原图。已经修复了预览错位，回归测试通过。还需要验证横屏切换。';
    await stop(reply);await stop(reply);
    expect(history(state,id)).toHaveLength(2);
    expect(view(id).pending).toBe('验证横屏切换。');
    const note=readFileSync(join(vault,outcomePath(cfg,String(view(id).card),1)),'utf8');
    for(const title of ['关键决定','失败尝试','原因','解决方案','验证与结果'])expect(note).toContain('## '+title);
  });
  it('keeps the previous pending when only progress is known, and never guesses completion',async()=>{
    const {seed,view,prompt,stop}=setup();
    const id=seed('进度记录','还要复查日志');
    await prompt('接着做 #'+id);
    await stop('我已经修复了导入时的空指针。测试通过了。');
    expect(view(id)).toMatchObject({revision:1,pending:'还要复查日志'});
    await prompt('继续 #'+id);
    await stop('所有测试都已通过，全部工作已完成，没有剩余任务。');
    expect(view(id).pending).toBe('确认完成');
    expect(view(id).plan.completion).toBe('ready');
  });
  it('accepts a clear new request with concrete progress plus unfinished work only once',async()=>{
    const {prompt,stop,state}=setup();
    await prompt('帮我开发离线笔记导出');
    await stop('已经完成了文件选择器。剩下的工作是验证大文件导出。');
    await stop('已经完成了文件选择器。剩下的工作是验证大文件导出。');
    expect(cardPage(state).cards[0]?.revision).toBe(0);
    expect(cardPage(state).cards).toMatchObject([{pending:'验证大文件导出。'}]);
  });
  it('does not write for status, speculation, examples, new topics, ambiguity or missing sessions',async()=>{
    const {seed,view,prompt,stop,state}=setup();
    const a=seed('保存设置','检查保存');seed('保存设置','检查显示');
    for(const [q,r] of [
      ['看看 #'+a+' 完成了多少','已修复保存。还需要验证显示。'],
      ['继续 #'+a,'建议先修复保存，然后再测试。'],
      ['继续 #'+a,'如果测试通过，就可以发布。还要检查日志。'],
      ['继续 #'+a,'> 已经修复。还要检查日志。'],
      ['继续 #'+a,'示例：已经修复了保存。还需要检查日志。'],
      ['继续保存设置','已修复界面。\n下一步：复核'],
      ['今晚吃什么','已完成点单。还需要结账。'],
    ]){
      await prompt(q);await stop(r);
    }
    await prompt('继续 #'+a,'');
    await stop('已经修复了保存。还需要测试。','');
    expect(view(a).revision).toBe(0);
    expect(cardPage(state).total).toBe(2);
  });
  it('keeps multiple next steps and skips hypothetical replies and fenced examples',async()=>{
    const {seed,prompt,stop,view}=setup();
    const id=seed('文本编辑','检查换行');
    await prompt('继续 #'+id);
    await stop('我计划修复换行。\n~~~\n已修复换行。还需要同步。\n~~~');
    expect(view(id).revision).toBe(0);
    await prompt('继续 #'+id);
    await stop('已修复换行，还要测试粘贴。仍需核验历史。');
    expect(view(id).pending).toBe('测试粘贴。\n核验历史。');
    await prompt('继续 #'+id);
    await stop('我已经修复了字体。测试未通过。没有剩余任务。');
    expect(view(id).revision).toBe(1);
  });
  it('accepts English and Japanese statements of work and defers the remaining checks',async()=>{
    const {seed,prompt,stop,view}=setup();
    const id=seed('表单','验证');
    await prompt('Continue #'+id);
    await stop('I fixed the input layout. We still need to test on mobile.');
    expect(view(id).pending).toBe('test on mobile.');
    await prompt('続けて #'+id);
    await stop('入力欄を修正しました。次は履歴を確認します。');
    expect(view(id).pending).toBe('履歴を確認します。');
  });
  it('matches a specific work request with no explicit continuation and never forks a duplicate',async()=>{
    const {seed,prompt,stop,view,state}=setup();
    const id=seed('夜间模式','调整日期颜色');
    await prompt('帮我修复日期颜色');
    await stop('已修复了灰色文字。还需要复核暗色主题。');
    expect(view(id).revision).toBe(1);
    expect(cardPage(state).total).toBe(1);
  });
  it('extracts completed work stated after the subject and carries untested work forward',()=>{
    for(const [reply,pending] of [
      ['我把滚动条改好了，接下来跑一轮窄屏回归。','跑一轮窄屏回归。'],
      ['布局错位已经解决了，还差安卓机上的验收。','安卓机上的验收。'],
      ['登录的 bug 搞定了，还没测退出。','还没测退出。'],
      ['代码已写好，但还没有做实机测试。','还没有做实机测试。'],
    ])expect(progressReport(reply),reply).toMatchObject({progress:true,pending,verified:false});
    for(const reply of ['我还没改好。','假如登录已经修复了。','计划明天把界面改好了。','如果测试通过，就可以提交。']){
      expect(progressReport(reply).progress,reply).toBe(false);
    }
  });
  it('deduplicates pre-invocation callbacks within one turn only and records Markdown and prose locally',async()=>{
    const {cfg,cwd,view,seed}=setup();
    const id=seed('弹窗控制','核查');
    const event={conversationId:'shared',workspacePaths:[cwd],lastUserInput:'继续 #'+id};
    for(const [reply,next] of [
      ['**已完成**\n- 修复了筛选框。\n**待办**\n- 检查触摸操作。','检查触摸操作。'],
      ['原来是缓存路径拼错，换掉之后正常了。明天再跑一次冷启动。','明天再跑一次冷启动。'],
      ['弹窗现在能打开了，关闭动画还得再看一下。','关闭动画还得再看一下。']
    ]){
      expect((await runHook('antigravity','pre-invocation',event,cfg)).injectSteps).toBeTruthy();
      expect(await runHook('antigravity','pre-invocation',event,cfg)).toEqual({});
      await runHook('antigravity','stop',{...event,response:reply},cfg);
      expect(view(id).pending).toBe(next);
    }
    const {dashboard}=await import('../src/ui/dashboard.js');
    expect((await dashboard(cfg,7,cwd)).usage.at(-1)).toMatchObject({local:3,agent:0,sent:0,received:0});
  });
  it('keeps time constraints, blockers and pending tests separate from completed changes',()=>{
    for(const [text,pending] of [
      ['已完成动态加载，不过切换角色时仍然会崩溃。','切换角色时仍然会崩溃。'],
      ['我已经把字体接入了。还需核验缺字。','核验缺字。'],
      ['颜色配置好了，明早跑一下对比。','明早跑一下对比。'],
      ['验证结果：界面正常。暂时只剩下平板验收。','平板验收。'],
      ['I merged the changes, but the tests are still running.','the tests are still running.'],
      ['The app now works correctly. I’ll check the sound later.','check the sound later.'],
      ['動作が安定しました。次回は長時間のテストを行います。','長時間のテストを行います。'],
    ])expect(progressReport(text),text).toMatchObject({progress:true,pending});
    for(const text of ['用户说之前的版本已完成。','模板示例：修好了。','打不开，暂时还没能启动了。','假如明天修复了就可以发布。']){
      expect(progressReport(text).progress,text).toBe(false);
    }
  });
  it('distinguishes observed changes and future actions from unverified claims',()=>{
    for(const [reply,pending] of [
      ['本次恢复了布局设置。下周再检查存档。','下周再检查存档。'],
      ['网络连接打通了，后续再验证超时。','后续再验证超时。'],
      ['The summary is ready. The editor needs to review it tomorrow.','The editor needs to review it tomorrow.'],
    ])expect(progressReport(reply),reply).toMatchObject({progress:true,pending});
    for(const reply of ['我没有完成了测试吗？','还没打通了。','尚未完成配置。','未能恢复正常。','The report is not ready.','This is only a proposal. No work was done.']){
      expect(progressReport(reply).progress,reply).toBe(false);
    }
    expect(progressReport('我试过更换资源，仍然失败。下一步复测。')).toMatchObject({progress:true,pending:'复测。'});
    expect(progressReport('准备工作已完成。剩下的是验证色彩。')).toMatchObject({progress:true,pending:'验证色彩。'});
    expect(progressReport('我写好了脚本，过两天再做交接。')).toMatchObject({progress:true,pending:'过两天再做交接。'});
    expect(progressReport('同步没有再报错，周末再查历史。')).toMatchObject({progress:true,pending:'周末再查历史。'});
    expect(progressReport('我写完了表格，下回把备注补上。')).toMatchObject({progress:true,pending:'下回把备注补上。'});
    expect(progressReport('尚未找到入口。')).toMatchObject({progress:false});
    expect(progressReport('原来是配置文件没有更新。还要检查备份。')).toMatchObject({progress:true,pending:'检查备份。'});
    expect(progressReport('验证：数据一致。\n下一步：无')).toMatchObject({end:true,verified:false});
  });
  it('respects another client committing first',async()=>{
    const {seed,view,prompt,stop,state,cwd}=setup();
    const id=seed('颜色调整','检查白色');
    await prompt('继续 #'+id);
    recordWork(state,'claude',cwd,id,0,'新进展','复核新方案');
    await stop('已修复颜色反转。还要运行测试。');
    expect(view(id)).toMatchObject({revision:1,pending:'复核新方案'});
  });
});
