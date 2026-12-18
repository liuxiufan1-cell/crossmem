import {afterEach,describe,expect,it} from 'vitest';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildConfig} from '../src/config/loader.js';
import {outcomePath} from '../src/handoff/outcome-path.js';
import {outcomeVersions,semanticHit,type Hit} from '../src/search/outcome-versions.js';
import {buildLocalIndex,searchLocalKnowledge} from '../src/storage/index-db.js';

const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function sandbox(){
  const root=mkdtempSync(join(tmpdir(),'cm-versions-'));
  roots.push(root);
  const config=buildConfig({vaultDir:join(root,'vault'),stateDir:join(root,'state'),update:{enabled:false}});
  const folder=join(config.vaultDir,config.layout.notes,'任务成果');
  mkdirSync(join(folder,'阶段'),{recursive:true});
  const write=(name:string,text:string,meta='')=>writeFileSync(join(folder,name+'.md'),meta+'# 公共标题\n\n'+text);
  return {config,write};
}
function note(relPath:string):Hit {
  return semanticHit({id:relPath,kind:'note',title:'公共标题',body:'阶段摘要',project:'',status:'unverified',groupName:'test'},.9,240);
}

describe('automatic outcome version selection',()=>{
  it('resolves siblings of lexical and semantic hits without adding archived stages',()=>{
    const {config,write}=sandbox();
    write('阶段/local-17-r2','紫蓝围巾检查完成。');
    write('阶段/local-17-r10','新成果。');
    write('阶段/local-17-r11','过期成果。','---\nevidence_status: archived\n---\n');
    buildLocalIndex(config);
    const lexical=searchLocalKnowledge(config,'紫蓝围巾检查',{limit:1});
    const old=outcomePath(config,'local-17',2),latest=outcomePath(config,'local-17',10);
    expect(lexical.map(x=>x.relPath)).toEqual([old]);
    for(const hits of [lexical,[note(old)]]){
      expect(outcomeVersions(config,hits,'紫蓝围巾检查',3).map(x=>x.relPath)).toEqual([latest]);
      expect(outcomeVersions(config,hits,'查历史',3).map(x=>x.relPath)).toEqual([latest,old]);
    }
    expect(outcomeVersions(config,[note(latest)],'查 r2',1)[0].relPath).toBe(old);
  });
  it('uses the latest stage or reclosed result after reopening an earlier completion',()=>{
    const {config,write}=sandbox();
    write('local-18','首次完成。','---\ntask_card: local-18\ntask_revision: 2\n---\n');
    write('阶段/local-18-r3','重新验证。');
    buildLocalIndex(config);
    const old=note(outcomePath(config,'local-18'));
    expect(outcomeVersions(config,[old],'进度',2)[0].relPath).toBe(outcomePath(config,'local-18',3));
    write('local-18-r4','再次完成。');
    buildLocalIndex(config);
    expect(outcomeVersions(config,[old],'进度',2)[0].relPath).toBe(outcomePath(config,'local-18-r4'));
    expect(outcomeVersions(config,[old],'查 r2',1)[0]).toEqual(old);
  });
  it('preserves distinct cards, unrelated folders and ranking without an index',()=>{
    const {config}=sandbox();
    const old=note(outcomePath(config,'local-17',2)),latest=note(outcomePath(config,'local-17',10));
    const other=note(outcomePath(config,'local-18',3)),outside=note('project/任务成果/阶段/local-17-r2.md');
    expect(outcomeVersions(config,[old,other,latest,outside],'进度',3)).toEqual([latest,other,outside]);
  });
});
