import {afterEach,describe,it,expect} from 'vitest';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildConfig} from '../src/config/loader.js';
import {checkpoint,taskView} from '../src/handoff/task-cards.js';
import {saveProgress,saveOutcome} from '../src/handoff/outcome.js';
import {editTask} from '../src/handoff/task-edit.js';
import {captureLesson,proposeLesson,reviewPage} from '../src/knowledge/lessons.js';
import {decideLesson,handbookPath,retryLessons} from '../src/knowledge/review.js';
import {readVaultNote,writeVaultNote} from '../src/storage/vault.js';
import {buildLocalIndex,searchLocalKnowledge} from '../src/storage/index-db.js';
import {runHook} from '../src/hooks/runner.js';
import {handleUiAction} from '../src/ui/service.js';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {registerKnowledgeTools} from '../src/mcp/tools/knowledge-tools.js';

const roots:string[]=[];
afterEach(()=>{for(const r of roots.splice(0))rmSync(r,{recursive:true,force:true});});
const title='Unity 角色斜向移动过快';
const solution='先归一化非零方向向量，再按时间步长计算位移';
const evidence=(method=solution)=>['目标：'+title,'环境：Unity 2D','原因：两个坐标同时叠加','失败尝试：全局降低速度导致直行变慢',
  '方案：'+method,'验证：同一秒内斜向与直行距离一致','来源：Mover.cs 第 21 行'].join('\n');
function fixture(){
  const cwd=mkdtempSync(join(tmpdir(),'cm-lesson-'));roots.push(cwd);
  const cfg=buildConfig({stateDir:join(cwd,'state'),vaultDir:join(cwd,'vault'),update:{enabled:false}});
  mkdirSync(cfg.vaultDir);mkdirSync(cfg.stateDir);
  const configPath=join(cwd,'config.json');writeFileSync(configPath,JSON.stringify(cfg));
  let count=0;
  const start=()=>checkpoint(cfg.stateDir,'codex',cwd,'模组 '+ ++count,'已检查项目','验证位移').source;
  const seed=async(text=evidence())=>{
    const source=start();
    const saved=await saveProgress(cfg,'codex',cwd,source,0,text,'');
    expect(saved).toHaveProperty('note');
    return source;
  };
  const page=(status='pending')=>reviewPage(cfg,status);
  const first=()=>page().items[0];
  const approve=()=>decideLesson(cfg,{id:first().id,version:first().version,action:'approve',reason:'对照复测记录'});
  return {cfg,cwd,start,seed,page,first,approve,ctx:{configPath}};
}
describe('Knowledge review and reuse',()=>{
  it('keeps temporary, unverified and negative results only in task history',async()=>{
    const {seed,page,cfg}=fixture();
    expect(page().items).toEqual([]);
    expect(existsSync(join(cfg.stateDir,'knowledge-review.db'))).toBe(false);
    for(const s of ['已构建，明天再测。',evidence('仅本次临时跳过校验'),evidence().replace('距离一致','距离不一致'),
      '方案：改用缓存以减少重试\n验证：通过','原因：配置错位\n方案：保存后重新启动\n验证：未通过']){
      await seed(s);
    }
    expect(page().total).toBe(0);
  });
  it('combines stage evidence without trusting the proposal, retains failures and original references',async()=>{
    const {cfg,cwd,start,first,page,approve}=fixture();
    const source=start();
    await saveProgress(cfg,'codex',cwd,source,0,evidence().split('\n').slice(0,5).join('\n'),'待测');
    expect(page().total).toBe(0);
    await saveProgress(cfg,'claude',cwd,source,1,'验证：运行两轮结果一致\n来源：Mover.cs','完成');
    const proposal=first();
    expect(proposal.lesson).toMatchObject({title,category:'programming',solution,conditions:'Unity 2D',references:'Mover.cs'});
    expect(proposal.lesson.failed).toContain('直行变慢');
    expect(proposal.refs.map(r=>r.revision)).toEqual([1,2]);
    expect(page('approved').total).toBe(0);
    expect(existsSync(join(cfg.vaultDir,cfg.layout.knowledge))).toBe(false);
    const result=await approve();
    expect(result).not.toHaveProperty('exportPending');
    const note=await readVaultNote(cfg,result.path);
    expect(note.evidenceStatus).toBe('verified');
    expect(note.doc.content).toContain('直行变慢');
    expect(note.doc.content).toContain('#'+source+' · r1');
    expect((await readVaultNote(cfg,handbookPath(cfg))).doc.content).toContain(solution);
    expect(searchLocalKnowledge(cfg,'斜向移动过快',{limit:20}).some(n=>n.relPath===result.path&&n.evidenceStatus==='verified')).toBe(true);
    buildLocalIndex(cfg);
    expect(searchLocalKnowledge(cfg,'斜向移动过快',{limit:20}).filter(n=>n.relPath===result.path)).toHaveLength(1);
  });
  it('deduplicates retries across tasks and refuses a stale decision',async()=>{
    const {cfg,seed,first,page}=fixture();
    const id=await seed(),a=first();
    await saveOutcome(cfg,id);
    expect(first().version).toBe(a.version);
    const b=await seed();
    expect(page().total).toBe(1);
    expect(first().refs.map(r=>r.source)).toEqual([id,b]);
    await expect(decideLesson(cfg,{id:a.id,version:a.version,action:'dismiss',reason:'重复'})).rejects.toThrow(/changed/);
    await decideLesson(cfg,{id:a.id,version:first().version,action:'dismiss',reason:'不重用'});
    captureLesson(cfg,id,1);
    expect(page().total).toBe(0);expect(page('history').items[0].status).toBe('dismissed');
  });
  it('preserves a manually written note and suggests an existing matching item',async()=>{
    const {cfg,seed,first,approve}=fixture();
    const path='manual/original.md';
    await writeVaultNote(cfg,{path,title,content:'手工笔记，原样保存。',evidenceStatus:'verified'});
    buildLocalIndex(cfg);
    await seed();
    expect(first().existing[0].path).toBe(path);
    await approve();
    expect((await readVaultNote(cfg,path)).doc.content).toBe('手工笔记，原样保存。');
  });
  it('rejects ambiguous changes and preserves previous versions and preimages after replacement',async()=>{
    const {cfg,seed,page,first,approve}=fixture();
    await seed();const original=await approve();
    const prior=page('approved').items[0];
    await seed(evidence('固定最大速度并对最终合成向量限幅'));
    const b=first();
    expect(b.related[0].match).toBe('conflict');
    await expect(approve()).rejects.toThrow(/conflict/);
    const res=await decideLesson(cfg,{id:b.id,version:b.version,action:'replace',target:{id:prior.id,version:prior.version},reason:'改为限幅，保留摇杆幅度'});
    expect(res.path).toBe(original.path);
    expect(page('approved').total).toBe(1);
    expect(page('history').items[0].status).toBe('replaced');
    const content=(await readVaultNote(cfg,res.path)).doc.content;
    expect(content).toContain('限幅');expect(content).not.toContain(solution);
    expect((await readVaultNote(cfg,handbookPath(cfg))).doc.content).not.toContain(solution);
    expect(readdirSync(join(cfg.stateDir,'sync-preimages')).length).toBeGreaterThanOrEqual(2);
  });
  it('merges compatible proposals with a human synthesis and both source trails',async()=>{
    const {cfg,seed,first,approve,page}=fixture();
    const a=await seed();await approve();
    const b=await seed(evidence().replace('Unity 2D','Unity 3D'));
    const draft=first(),target=draft.related[0];
    expect(target.match).toBe('similar');
    await decideLesson(cfg,{id:draft.id,version:draft.version,action:'merge',
      lesson:{...draft.lesson,conditions:'Unity 2D 和 3D'},target:{id:target.id,version:target.version},reason:'两套场景验证通过'});
    expect(page('approved').items[0].refs.map(r=>r.source)).toEqual([a,b]);
    expect(page('history').items[0].status).toBe('merged');
  });
  it('keeps a manual change when a later review tries to replace it and can resume after repair',async()=>{
    const {cfg,seed,page,approve,first}=fixture();
    await seed();const result=await approve();
    const path=join(cfg.vaultDir,result.path);
    const original=readFileSync(path,'utf8');
    writeFileSync(path,original+'\n手工纠正');
    await seed(evidence('限制合成速度不超过单位长度'));
    const draft=first(),target=draft.related[0];
    const r=await decideLesson(cfg,{id:draft.id,version:draft.version,action:'replace',
      target:{id:target.id,version:target.version},reason:'有更新'});
    expect(r.exportPending).toBe(true);expect(page().dirty).toBe(2);
    expect(readFileSync(path,'utf8')).toContain('手工纠正');
    writeFileSync(path,original);
    await retryLessons(cfg);
    expect(page().dirty).toBe(0);
    expect(readFileSync(path,'utf8')).toContain('单位长度');
  });
  it('supersedes pending proposals after a task correction',async()=>{
    const {cfg,cwd,seed,page}=fixture();
    const source=await seed();
    await editTask(cfg,'settings',{source,revision:1,reason:'实测数据有误',evidence:'尚未验证',pending:'重新测试'},cwd);
    expect(page().total).toBe(0);
    expect(page('history').items[0].status).toBe('outdated');
    expect(taskView(cfg.stateDir,source)?.revision).toBe(2);
  });
  it('withdraws a finding from both indexes and restores it only after another explicit review',async()=>{
    const {cfg,seed,approve,page}=fixture();
    await seed();
    const result=await approve();
    const {id,version}=page('approved').items[0];
    await decideLesson(cfg,{id,version,action:'withdraw',reason:'复核条件'});
    expect((await readVaultNote(cfg,result.path)).evidenceStatus).toBe('archived');
    expect((await readVaultNote(cfg,handbookPath(cfg))).doc.content).not.toContain(solution);
    const visible=()=>searchLocalKnowledge(cfg,'斜向移动过快',{limit:20}).some(x=>x.relPath===result.path);
    expect(visible()).toBe(false);
    buildLocalIndex(cfg);expect(visible()).toBe(false);
    await approve();expect(visible()).toBe(true);
  });
  it('invalidates an approved card after a real evidence correction but not a priority adjustment',async()=>{
    const {cfg,seed,approve,page,cwd}=fixture();
    const source=await seed();
    const result=await approve();
    await editTask(cfg,'settings',{source,revision:1,reason:'排序',plan:{priority:'high'}},cwd);
    expect(page('approved').total).toBe(1);
    await editTask(cfg,'settings',{source,revision:2,reason:'误报',evidence:'复测失败',pending:'重新调查'},cwd);
    expect(page('approved').total).toBe(0);
    expect(page('history').items[0].status).toBe('outdated');
    expect((await readVaultNote(cfg,result.path)).evidenceStatus).toBe('archived');
    expect(page().dirty).toBe(0);
  });
  it('separates a vocabulary definition from a future intention and does not leak private values',async()=>{
    const {seed,first,page}=fixture();
    await seed('目标：日语易混词\n环境：窗口办事\n方案：计划用予定，预约用予約。\n验证：课堂核对通过。\n密码：SYNTHETIC_PRIVATE_VALUE');
    expect(first().lesson.category).toBe('language');
    expect(JSON.stringify(first())).not.toContain('SYNTHETIC_PRIVATE_VALUE');
    await seed(evidence('计划下周再检查一遍'));
    expect(page().total).toBe(1);
  });
  it('captures attributed study corrections and grounded non-task answers, leaving ordinary questions alone',async()=>{
    const {cfg,cwd,page,first}=fixture();
    const turn=(prompt:string,reply:string)=>runHook('codex','stop',{session_id:'study',cwd,prompt,last_assistant_message:reply},cfg);
    await turn('日语单词怎么学','读每一段课文。');
    await turn('假如老师说：适用这些规则。','先核对课本。');
    expect(page().total).toBe(0);
    await turn('日语老师指出：以后安排用予定，预约场地用予約。','好的，整理成两组例句。');
    expect(first().refs[0].kind).toBe('memory');
    expect(first().lesson).toMatchObject({category:'language',verification:'用户转述，需核对老师原文'});
    await turn('帮我理解课堂上的斜向移动计算',evidence());
    expect(page().total).toBe(2);
    expect(page('approved').total).toBe(0);
  });
  it('preserves distinct versions, filters exact task numbers and rejects new goals without a solution',async()=>{
    const {cfg,cwd,start,page,first,ctx}=fixture();
    const id=start();
    await saveProgress(cfg,'codex',cwd,id,0,'目标：确认换行规则\n环境：日语版\n方案：换行时跳过空标点','检查');
    await saveProgress(cfg,'codex',cwd,id,1,'目标：另一个独立需求\n验证：复测通过','');
    expect(page().total).toBe(0);
    for(let i=0;i<10;i++){
      const s=start();
      await saveProgress(cfg,'codex',cwd,s,0,evidence().replace('2D','v'+i),'');
    }
    expect(page().total).toBe(10);
    expect(reviewPage(cfg,'pending',0,10,'#1').total).toBe(0);
    const target=first().refs[0].source;
    expect((await handleUiAction('lessonPage',{query:'#'+target},ctx)).total).toBe(1);
  });
  it('allows undoing a dismissal without automatically verifying a candidate',async()=>{
    const {cfg,seed,first,page}=fixture();
    await seed();
    const draft=first();
    await decideLesson(cfg,{id:draft.id,version:1,action:'dismiss',reason:'暂缓'});
    await decideLesson(cfg,{id:draft.id,version:2,action:'restore',reason:'再次确认'});
    expect(first().version).toBe(3);
    expect(page('approved').total).toBe(0);
  });
  it('keeps published knowledge separate from a later contradictory or stale proposal',async()=>{
    const {cfg,seed,page,first,approve}=fixture();
    await seed();const approved=await approve();
    await seed(evidence('使用单位向量计算，随后再次乘以速度'));
    const candidate=first();
    expect(candidate.related.some(r=>r.match==='conflict')).toBe(true);
    const a=page('approved').items[0];
    const result=await decideLesson(cfg,{id:a.id,version:a.version,action:'withdraw',reason:'先撤回再验证'});
    expect(result.path).toBe(approved.path);
    await expect(decideLesson(cfg,{id:candidate.id,version:candidate.version,action:'replace',
      target:{id:a.id,version:a.version},reason:'过期合并'})).rejects.toThrow(/changed/);
  });
  it('admits only source-grounded agent proposals and keeps uncertain categories pending',async()=>{
    const {cfg,start,first,ctx}=fixture();
    const source=start();
    const input={source,revision:0,quote:'不存在的原始证据内容',lesson:{title:'材料比较',solution:'先比较规格再选择',verification:'已复测'}};
    expect(()=>proposeLesson(cfg,input)).toThrow(/verbatim/);
    expect(()=>proposeLesson(cfg,{...input,revision:9})).toThrow(/revision/);
    const id=checkpoint(cfg.stateDir,'codex',cfg.stateDir,'材料比较','已比较过三种纸张的厚度，按尺寸分别归类。','核对结果').source;
    const r=proposeLesson(cfg,{...input,source:id,quote:'已比较过三种纸张的厚度'});
    expect(first().lesson.category).toBe('candidate');
    await expect(handleUiAction('lessonReview',{id:r.id,version:1,action:'approve',reason:'核验'},ctx)).rejects.toThrow(/category/);
    const approved=await handleUiAction('lessonReview',{id:r.id,version:1,action:'approve',reason:'已看过原文',lesson:{...first().lesson,category:'life'}},ctx);
    expect(approved.ok).toBe(true);
  });
  it('exposes pending results through MCP without offering an Agent approval tool',async()=>{
    const {cfg,cwd}=fixture();
    const source=checkpoint(cfg.stateDir,'claude',cwd,'词汇','老师指出予定表计划而予約表预约。','复习').source;
    const server=new McpServer({name:'lessons',version:'1'});registerKnowledgeTools(server,cfg);
    const client=new Client({name:'local',version:'1'});
    const [a,b]=InMemoryTransport.createLinkedPair();
    await server.connect(a);await client.connect(b);
    try{
      const send=(name:string,args:Record<string,unknown>)=>client.callTool({name,arguments:args});
      const r=await send('knowledge_propose',{source,revision:0,quote:'老师指出予定表计划而予約表预约',
        lesson:{title:'日语预约',conditions:'办理手续',solution:'使用予約表示已经预约。',verification:'老师纠错'}});
      expect(r.isError).not.toBe(true);
      const list=await send('knowledge_candidates',{query:'#'+source});
      expect(JSON.parse((list.content as {text:string}[])[0].text).total).toBe(1);
      expect((await client.listTools()).tools.some(t=>t.name==='knowledge_approve')).toBe(false);
    }finally{await client.close();await server.close();}
  });
});
