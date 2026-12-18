import {afterEach,describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkpoint,recordWork,taskView,matchingTasks} from '../src/handoff/task-cards.js';
import {findTask} from '../src/handoff/task-context.js';
import {topicSupport} from '../src/handoff/topics.js';
import {taskFilter} from '../src/handoff/task-match.js';
import {buildConfig} from '../src/config/loader.js';

const dirs:string[]=[];
afterEach(()=>{for(const d of dirs.splice(0))rmSync(d,{recursive:true,force:true});});
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'cm-scope-'));
  dirs.push(root);
  const cwd=join(root,'Bluefin'),stateDir=join(root,'state');
  mkdirSync(cwd);mkdirSync(stateDir);
  const config=buildConfig({stateDir,vaultDir:join(root,'vault'),update:{enabled:false}});
  const {source}=checkpoint(stateDir,'codex',cwd,'Windows v2.5 第十二章热更新','已验证下载','更新后检查 HX-123');
  return {source,cwd,stateDir,config};
}
describe('task identity constraints',()=>{
  it('treats full source and card IDs as exact, rejects conflicts, ambiguity and closed cards',async()=>{
    const {config,stateDir,source,cwd}=fixture();
    const resume=(q:string)=>findTask(config,q,'codex');
    const card=String(taskView(stateDir,source)?.card);
    expect((await resume('接续 #'+source+' Windows v2.5'))?.source).toBe(source);
    expect((await resume(card))?.source).toBe(source);
    for(const q of ['#'+source+' iOS','#'+source+' #92','#9999','项目 Falcon #'+source,
      'v2.50 #'+source,'第十一章 #'+source,'HX-1234 #'+source]){
      expect(await resume(q)).toBeNull();
    }
    recordWork(stateDir,'codex',cwd,source,0,'通过','');
    expect(await resume(card)).toBeNull();
    expect(await resume('#'+source)).toBeNull();
    expect(matchingTasks(stateDir,'热更新').allowed.size).toBe(0);
  });
  it('enforces chapter, version, platform, ticket and project even without vectors',async()=>{
    const {config,stateDir,source}=fixture();
    for(const q of ['Bluefin Chapter 12','第12章','Bluefin 版本2.5','Bluefin の Windows 版','ＨＸ－１２３']){
      expect(matchingTasks(stateDir,q).allowed.has(source),q).toBe(true);
    }
    for(const q of ['Orchid 项目的热更新','Project Orchid Windows update','Bluefin 的安卓热更新',
      'Bluefin の iOS 版','版本2.50 热更新','版本2.51 热更新','HX-12 热更新','第2章热更新']){
      expect(await findTask(config,q,'codex'),q).toBeNull();
    }
    expect((await findTask(config,'Windows 热更新','codex'))?.source).toBe(source);
  });
  it('keeps unrelated actions on similar objects out of the task pool',()=>{
    const record={source:4,cwd:'Aurora',title:'节假日闹钟',pending:'验证周日不响铃',evidence:'已保存时间'};
    expect(topicSupport('休日に天気予報を表示できる？')(record.title)).toMatchObject({hits:0,missing:1});
    expect(taskFilter('Verify the orientation on the reverse side of a double-sided receipt.')({
      ...record,title:'快递单二维码识别',pending:'旋转检查',
    })).toBe(false);
    expect(taskFilter('Verify a double-sided receipt')({...record,title:'票据双面打印'})).toBe(true);
    expect(taskFilter('Aurora-album',['Aurora','Aurora-album'])(record)).toBe(false);
  });
  it('requires concrete technical features even if generic wording is similar',()=>{
    const row={source:9,cwd:'Maple',title:'登录连接超时',evidence:'密码登录测试通过',pending:'检查重试'};
    for(const q of ['二段階認証の再試行','Recheck two-factor login timeout','蓝牙连接重试','二维码登录','NFC login','指紋ログイン','WebSocket 超时']){
      expect(taskFilter(q)(row),q).toBe(false);
    }
    expect(taskFilter('2FA login')({...row,pending:'双因素登录待测'})).toBe(true);
    expect(taskFilter('指纹识别')({...row,evidence:'Touch ID supported'})).toBe(true);
    expect(taskFilter('Bluetooth')({...row,pending:'蓝牙待测'})).toBe(true);
    expect(taskFilter('登录超时')(row)).toBe(true);
  });
  it('does not confuse plain archiving with an explicit password or encryption requirement',()=>{
    const row={source:11,cwd:'Juno',title:'压缩包解包验证',evidence:'通过',pending:'检查路径'};
    for(const q of ['导出的压缩文件可以设置密码吗？','archive with password','chiffrement du fichier','암호화','パスワード']){
      expect(taskFilter(q)(row),q).toBe(false);
    }
    expect(taskFilter('archive with password')({...row,pending:'验证压缩包密码'})).toBe(true);
  });
  it('uses distinct concepts for stylus pressure and printing across languages',()=>{
    const pen=topicSupport('Stift mit Druck und variabler Strichstärke');
    expect(pen('触控笔压力，检查线条粗细').hits).toBeGreaterThanOrEqual(2);
    expect(pen('打印纸张边距').hits).toBe(0);
    expect(topicSupport('impression recto verso')('双面打印')).toMatchObject({hits:2,missing:0});
    expect(topicSupport('去掉联系人星标')('取消联系人收藏')).toEqual({hits:2,missing:0});
    expect(topicSupport('ブックマークと閲覧履歴')('收藏和浏览历史')).toMatchObject({hits:2,missing:0});
  });
  it('does not treat an ordinary noun as a project; title scope outranks an incidental comparison',()=>{
    const row={source:1,cwd:'Rain',title:'Android 应用',evidence:'参考 Windows 日志',pending:'继续测试'};
    expect(taskFilter('check the weather forecast',['Weather'])(row)).toBe(true);
    expect(taskFilter('Windows',['Rain'])(row)).toBe(false);
    expect(taskFilter('安卓',['Rain'])(row)).toBe(true);
    expect(taskFilter('local-1')({...row,card:'local-1'})).toBe(true);
  });
});
