import {afterEach,describe,it,expect} from 'vitest';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildConfig,loadConfig} from '../src/config/loader.js';
import {handleUiAction} from '../src/ui/service.js';
import {checkpoint,history} from '../src/handoff/task-cards.js';
import {saveProgress} from '../src/handoff/outcome.js';
import {dashboard} from '../src/ui/dashboard.js';

const roots:string[]=[];
afterEach(()=>{for(const r of roots.splice(0))rmSync(r,{recursive:true,force:true});});
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'cm-dashboard-'));
  roots.push(root);
  const cfg=buildConfig({vaultDir:join(root,'vault'),stateDir:join(root,'state'),update:{enabled:false}});
  const configPath=join(root,'config.json');
  for(const d of [cfg.stateDir,cfg.vaultDir])mkdirSync(d);
  writeFileSync(configPath,JSON.stringify(cfg));
  return {cfg,root,ctx:{homeDir:root,configPath}};
}
describe('Local dashboard',()=>{
  it('shows only recorded history, computes scoped savings and reads the correct outcome',async()=>{
    const {cfg,root,ctx}=fixture();
    const empty=await dashboard(cfg,90,'');
    expect(empty.daily).toHaveLength(90);expect(empty.cards).toEqual([]);
    const {source}=checkpoint(cfg.stateDir,'codex',root,'任务测试','短证据','短待办');
    const other=checkpoint(cfg.stateDir,'claude',cfg.vaultDir,'另一个项目','证据','待验证');
    const initial=await dashboard(cfg,7,root);
    expect(initial.cards[0].compact).toBe(initial.cards[0].full);
    await saveProgress(cfg,'hermes',root,source,0,'本轮进展'.repeat(180),'检查');
    await saveProgress(cfg,'antigravity',root,source,1,'完成验收','');
    const all=await dashboard(cfg,30,'');
    expect(all.projects).toHaveLength(2);
    expect(all.cards.some(c=>c.source===other.source)).toBe(true);
    const scoped=await dashboard(cfg,30,root);
    expect(scoped.cards).toHaveLength(1);
    expect(scoped.cards[0]).toMatchObject({source,revision:2,notes:2,stage:'completed',gaps:0});
    expect(scoped.cards[0].full).toBeGreaterThan(scoped.cards[0].compact);
    expect(scoped.daily.reduce((s,[,v])=>s+v,0)).toBe(3);
    expect(scoped.clients).toHaveLength(3);
    const stage=await handleUiAction('outcomeText',{source,revision:1},ctx);
    expect(stage.content).toContain('本轮进展');
    const done=await handleUiAction('outcomeText',{source,revision:2},ctx);
    expect(done.content).toContain('完成验收');
    expect(history(cfg.stateDir,source)).toHaveLength(3);
    await expect(handleUiAction('outcomeText',{source,revision:4},ctx)).rejects.toThrow();
    await expect(dashboard(cfg,999,'')).rejects.toThrow();
  });
  it('round-trips advanced defaults without switching the local model or changing cloud flags',async()=>{
    const {ctx,cfg}=fixture();
    const search={...cfg.search,defaultLimit:8,maxCharsPerItem:320,compactRecall:true};
    await handleUiAction('saveConfig',{search},ctx);
    const saved=loadConfig(ctx.configPath);
    expect(saved.search).toEqual(search);
    expect(saved.cloud).toEqual(cfg.cloud);
    expect(saved.update).toEqual(cfg.update);
    const before=readFileSync(ctx.configPath);
    await expect(handleUiAction('saveConfig',{search:{...search,defaultLimit:0}},ctx)).rejects.toThrow();
    expect(readFileSync(ctx.configPath)).toEqual(before);
  });
});
