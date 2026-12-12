import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildConfig } from '../src/config/loader.js';
import { findTask } from '../src/handoff/task-context.js';
import { pendingNotes, taskView, checkpoint, recordWork, history, cardPage, taskStage, openSources } from '../src/handoff/task-cards.js';
import { retryNotes, saveProgress, saveOutcome, outcomePath } from '../src/handoff/outcome.js';
import { searchLocalKnowledge } from '../src/storage/index-db.js';
import { handleUiAction } from '../src/ui/service.js';

const roots:string[]=[];
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'crossmem-card-'));
  roots.push(root);
  const stateDir=join(root,'state'),vaultDir=join(root,'vault');
  mkdirSync(stateDir);mkdirSync(vaultDir);
  const config=buildConfig({stateDir,vaultDir,update:{enabled:false}});
  const configPath=join(root,'config.json');
  writeFileSync(configPath,JSON.stringify(config));
  const source=checkpoint(stateDir,'codex',root,'地图方向','北向正常','检查西向').source;
  return {stateDir,root,config,configPath,source};
}
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});

describe('Task lifecycle and knowledge retention',()=>{
  it('derives sleep and archive from actual progress without deleting evidence',()=>{
    const now=Date.now();
    const past=(days:number)=>new Date(now-days*86400000).toISOString();
    expect(taskStage('todo',past(6),now)).toBe('active');
    expect(taskStage('todo',past(7),now)).toBe('sleeping');
    expect(taskStage('',past(2),now)).toBe('completed');
    expect(taskStage('',past(3),now)).toBe('archived');
    const {stateDir,root,source}=fixture();
    expect(checkpoint(stateDir,'hermes',root,'地图方向','北向正常','检查西向').source).toBe(source);
    expect(cardPage(stateDir).total).toBe(1);
    const card=recordWork(stateDir,'antigravity',root,source,0,'西向通过','还要验证南向');
    const db=new DatabaseSync(join(stateDir,'session-memories.db'));
    db.prepare('UPDATE task_origins SET updated=? WHERE source=?').run(past(9),source);
    expect(cardPage(stateDir,'sleeping').total).toBe(1);
    expect(cardPage(stateDir,'active').total).toBe(0);
    expect(recordWork(stateDir,'hermes',root,source,1,'南向通过','').card).toBe(card.card);
    db.prepare('UPDATE task_origins SET updated=? WHERE source=?').run(past(4),source);
    expect(cardPage(stateDir,'archived').total).toBe(1);
    expect(openSources(stateDir,root)).toHaveLength(0);
    expect(history(stateDir,source).map(e=>e.revision)).toEqual([2,1,0]);
    db.close();
  });
  it('writes a single unverified outcome, preserves human edits and indexes the original sources',async()=>{
    const {stateDir,root,config,source,configPath}=fixture();
    recordWork(stateDir,'antigravity',root,source,0,'西向测试通过','南向待测');
    await expect(saveOutcome(config,source)).rejects.toThrow();
    const close=()=>saveProgress(config,'hermes',root,source,1,'南向测试通过','');
    const result=await close();
    const path=outcomePath(config,String(result.card));
    const filename=join(config.vaultDir,path);
    const raw=readFileSync(filename,'utf8');
    expect(raw).toContain('北向正常');
    expect(raw).toContain('西向测试通过');
    expect(raw).toContain('南向测试通过');
    expect(raw).toContain('evidence_status: unverified');
    expect(searchLocalKnowledge(config,'地图方向').some(h=>h.relPath===path)).toBe(true);
    writeFileSync(filename,raw+'\n人工补充');
    expect((await close()).replayed).toBe(true);
    expect(readFileSync(filename,'utf8')).toContain('人工补充');
    expect(readdirSync(join(config.vaultDir,config.layout.notes,'任务成果')).filter(f=>f.endsWith('.md'))).toHaveLength(1);
    const page=await handleUiAction('cardPage',{stage:'completed',query:'南向'},{configPath});
    expect(page.cards).toMatchObject([{note:path}]);
  });
  it('keeps a recoverable receipt after vault failure and includes single-client tasks',async()=>{
    const {stateDir,root,config,source}=fixture();
    const bad={...config,vaultDir:join(root,'config.json')};
    const result=await saveProgress(bad,'hermes',root,source,0,'实测','');
    expect(result).toMatchObject({notePending:true});
    expect(await saveOutcome(config,source)).toContain(String(result.card));
    const other=checkpoint(stateDir,'codex',root,'第二项','建立任务','做完').source;
    expect((await saveProgress(config,'codex',root,other,0,'完成','')).card).toBeTruthy();
    expect(cardPage(stateDir).total).toBe(2);
  });
  it('looks up and paginates beyond 100 without duplicating cards',()=>{
    const {stateDir,root,source}=fixture();
    for(let i=0;i<103;i++){
      const id=checkpoint(stateDir,'codex',root,'独立工作'+i,'准备完成','继续').source;
      recordWork(stateDir,'hermes',root,id,0,'结果'+i,'继续');
    }
    expect(openSources(stateDir,root)).toHaveLength(104);
    expect(cardPage(stateDir,'active',100).cards).toHaveLength(4);
    expect(cardPage(stateDir,'active',0,10,'独立工作102').total).toBe(1);
    expect(openSources(stateDir,root).some(t=>t.source===source)).toBe(true);
  });
  it('keeps long redacted input from r0, bounds previews, and finds older text after an update',async()=>{
    const {stateDir,root,config,configPath}=fixture();
    const title='项目'.repeat(115)+'第一阶段';
    const first='初始'.repeat(400)+'旧版独有的末尾记录';
    const next='待测'.repeat(500)+'末尾步骤';
    const {source}=checkpoint(stateDir,'codex',root,title,first,next);
    expect(String(taskView(stateDir,source)?.evidence).length).toBeLessThanOrEqual(400);
    expect(history(stateDir,source)[0]).toMatchObject({revision:0,evidence:first,pending:next});
    const long='日志'.repeat(1500);
    const one=await saveProgress(config,'codex',root,source,0,long+'甲',next);
    const two=await saveProgress(config,'codex',root,source,1,long+'乙',next);
    expect(two.revision).toBe(2);
    expect(one.card).toBe(two.card);
    expect(cardPage(stateDir,'active',0,10,'旧版独有的末尾记录').total).toBe(1);
    const page=await handleUiAction('cardEvents',{source},{configPath});
    expect(page).toMatchObject({title,events:[{evidence:long+'乙'},{evidence:long+'甲'},{evidence:first}]});
    const sample=['结果：无异常','-----BEGIN PRIVATE KEY-----','FAKE-BLOCK-LINE','-----END PRIVATE KEY-----','password=TEST-ONLY'].join('\n');
    const result=await saveProgress(config,'hermes',root,source,2,sample,'');
    const text=readFileSync(join(config.vaultDir,outcomePath(config,String(result.card))),'utf8');
    expect(text+JSON.stringify(history(stateDir,source))).not.toMatch(/FAKE-BLOCK-LINE|TEST-ONLY/);
    expect(history(stateDir,source)).toHaveLength(4);
  });

  it('indexes stage and final notes separately, preserving edits and attributing only reported facts',async()=>{
    const {stateDir,root,config,source}=fixture();
    const first=await saveProgress(config,'codex',root,source,0,
      '环境：测试版\n原因：横坐标反转；失败尝试：调整速度无效\nSolution: invert x\n検証：左右正常','验证上下');
    const stagePath=outcomePath(config,String(first.card),1);
    expect(first).toMatchObject({note:stagePath});
    const file=join(config.vaultDir,stagePath);
    const stage=readFileSync(file,'utf8');
    expect(stage).toContain('## 尚待完成');
    expect(stage).toContain('## 失败尝试');
    expect(stage).not.toContain('## 完成结果');
    expect(searchLocalKnowledge(config,'横坐标反转').some(h=>h.relPath===stagePath)).toBe(true);
    writeFileSync(file,stage+'\n人工修订');
    const end=await saveProgress(config,'codex',root,source,1,'验证：上下正常','');
    const finalPath=outcomePath(config,String(end.card));
    const final=readFileSync(join(config.vaultDir,finalPath),'utf8');
    for(const item of ['## 原因','横坐标反转 · r1','## 解决方案','invert x','左右正常','上下正常 · r2','evidence_status: unverified'])
      expect(final).toContain(item);
    expect(final).not.toContain('## 来源资料');
    expect(readFileSync(file,'utf8')).toContain('人工修订');
    expect(searchLocalKnowledge(config,'上下正常').some(h=>h.relPath===finalPath)).toBe(true);
    expect(pendingNotes(stateDir,source)).toEqual([]);
  });

  it('recovers a committed stage after interruption and retries on the next progress receipt',async()=>{
    const {stateDir,root,config,source,configPath}=fixture();
    const first=recordWork(stateDir,'codex',root,source,0,'完成第一步','第二步');
    expect(cardPage(stateDir).cards[0].notePending).toBe(1);
    const bad={...config,vaultDir:configPath};
    expect(await retryNotes(bad,source)).toEqual([1]);
    const end=await saveProgress(config,'hermes',root,source,1,'完成第二步','');
    expect(end).toHaveProperty('note');
    expect(pendingNotes(stateDir,source)).toEqual([]);
    const restored=readFileSync(join(config.vaultDir,outcomePath(config,String(first.card),1)),'utf8');
    expect(restored).toContain('完成第一步');
    expect(restored).not.toContain('完成第二步');
    expect(history(stateDir,source)).toHaveLength(3);
  });

  it('keeps note retries visible when indexing fails after the note was written',async()=>{
    const {stateDir,root,config,source,configPath}=fixture();
    mkdirSync(join(stateDir,'kb-index.db'));
    const result=await saveProgress(config,'codex',root,source,0,'验证：东向正常','');
    expect(result).toMatchObject({notePending:true});
    const path=outcomePath(config,String(result.card));
    const file=join(config.vaultDir,path);
    writeFileSync(file,readFileSync(file,'utf8')+'\n手动增加');
    const page=await handleUiAction('cardPage',{stage:'completed'},{configPath});
    expect(page.cards).toMatchObject([{note:path,notePending:1}]);
    rmSync(join(stateDir,'kb-index.db'),{recursive:true});
    await handleUiAction('saveOutcome',{source,retry:true},{configPath});
    expect(pendingNotes(stateDir,source)).toEqual([]);
    expect(readFileSync(file,'utf8')).toContain('手动增加');
    expect(searchLocalKnowledge(config,'东向正常').some(h=>h.relPath===path)).toBe(true);
  });

  it('reads pre-upgrade local checkpoints with no card or initial event without mutating them',async()=>{
    const {stateDir,root,source,config}=fixture();
    const db=new DatabaseSync(join(stateDir,'session-memories.db'));
    db.exec('DROP TABLE task_note_queue; DELETE FROM task_events; UPDATE task_origins SET card=NULL;');
    expect(cardPage(stateDir).total).toBe(1);
    expect(history(stateDir,source)[0].revision).toBe(0);
    expect(db.prepare('SELECT card FROM task_origins').get()?.card).toBeNull();
    db.close();
    await saveProgress(config,'codex',root,source,0,'验证：西向正常','');
    expect(history(stateDir,source).map(r=>r.revision)).toEqual([1,0]);
  });
  it('recovers a sleeping task by its source without changing the revision or another task',async()=>{
    const {stateDir,root,config,source}=fixture();
    const other=checkpoint(stateDir,'codex',root,'另一个任务','另一个项目记录','检查北向');
    const db=new DatabaseSync(join(stateDir,'session-memories.db'));
    db.prepare('UPDATE task_origins SET updated=? WHERE source=?').run('2020-01-01T00:00:00Z',source);
    db.close();
    const found=await findTask(config,'#'+source,'codex');
    expect(found).toMatchObject({stage:'sleeping',source,revision:0,pending:'检查西向'});
    expect(cardPage(stateDir,'sleeping',0,10,'#'+source).total).toBe(1);
    const result=await saveProgress(config,'codex',root,source,0,'原因是坐标反转。尝试调整速度无效。最终采用反向坐标。实测全部正常。','');
    const text=readFileSync(join(config.vaultDir,outcomePath(config,String(result.card))),'utf8');
    expect(text).toContain('## 失败尝试');
    expect(text).toContain('## 解决方案');
    expect(await findTask(config,'#'+source,'codex')).toBeNull();
    expect(taskView(stateDir,other.source)?.revision).toBe(0);
  });
});
