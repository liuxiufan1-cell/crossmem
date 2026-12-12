import {afterEach,describe,expect,it} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildConfig} from '../src/config/loader.js';
import {checkNodeVersion,parseCliArgs} from '../src/cli/setup.js';
import {checkpoint,history,recordWork} from '../src/handoff/task-cards.js';
import {handleUiAction} from '../src/ui/service.js';
import {componentStatus} from '../src/search/component.js';
import {models} from '../src/search/model-catalog.js';
import {readPackageVersion} from '../src/updater/service.js';
import {issueText,releaseLabels} from '../ui/release.js';

const roots:string[]=[];
afterEach(()=>{for(const r of roots.splice(0))rmSync(r,{recursive:true,force:true});});
function local(){
  const dir=mkdtempSync(join(tmpdir(),'crossmem-rc-'));
  roots.push(dir);
  const cfg=buildConfig({stateDir:join(dir,'state'),vaultDir:join(dir,'vault'),update:{enabled:false}});
  mkdirSync(cfg.stateDir);mkdirSync(cfg.vaultDir);
  const configPath=join(dir,'config.json');
  writeFileSync(configPath,JSON.stringify(cfg));
  return {cfg,dir,ctx:{configPath,homeDir:dir}};
}
describe('Release gates',()=>{
  it('keeps the package, lock and all install manifests on a single version',()=>{
    const json=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
    const version=json('package.json').version;
    expect(readPackageVersion()).toBe(version);
    for(const f of ['package-lock.json','plugin.json','.codex-plugin/plugin.json','.claude-plugin/plugin.json',
      'plugin/.codex-plugin/plugin.json','plugin/.claude-plugin/plugin.json'])expect(json(f).version,f).toBe(version);
    expect(json('package-lock.json').packages[''].version).toBe(version);
    expect(json('.claude-plugin/marketplace.json').plugins[0].version).toBe(version);
    expect(readFileSync('dist/ui/settings.html','utf8')).toContain('v'+version);
  });
  it('checks the Node SQLite API floor and rejects invalid client selections',()=>{
    for(const v of ['20.18.0','22.5.0','22.15.9','23.11.0'])expect(checkNodeVersion(v).ok).toBe(false);
    for(const v of ['22.16.0','24.0.0','25.0.1'])expect(checkNodeVersion(v).ok).toBe(true);
    for(const args of [['--clients'],['--clients','codex,oops'],['--clients','bad']])expect(()=>parseCliArgs(args)).toThrow();
  });
  it('counts verified model files and partial bytes, and diagnoses interruption',()=>{
    const {cfg}=local();
    const state=cfg.stateDir;
    const dir=componentStatus(state).locations.base;
    const file='onnx/model_quantized.onnx';
    mkdirSync(join(dir,'onnx'),{recursive:true});
    writeFileSync(join(dir,file+'.part'),Buffer.alloc(4096));
    writeFileSync(join(state,'local-search-status.json'),JSON.stringify({phase:'download',tier:'base',part:file,percent:15,completedBytes:512}));
    const {DatabaseSync}=require('node:sqlite');
    const lock=new DatabaseSync(join(state,'local-search-lock.db'));
    lock.exec('BEGIN IMMEDIATE');
    try{
      const view=componentStatus(state);
      expect(view.completedBytes).toBe(4608);
      expect(view.totalBytes).toBe(Object.values(models.base.files).reduce((n,f)=>n+f.size,0));
    }finally{lock.close();}
    expect(componentStatus(state)).toMatchObject({issue:'interrupted',busy:false});
  });
  it('distinguishes matched, ambiguous, missing and closed work without changing revisions',async()=>{
    const {cfg,dir,ctx}=local();
    const lookup=(query:string)=>handleUiAction('taskLookup',{query},ctx);
    expect((await lookup('继续')).status).toBe('empty');
    expect(existsSync(join(cfg.stateDir,'session-memories.db'))).toBe(false);
    const seed=checkpoint(cfg.stateDir,'codex',dir,'Slate','检查完成','写文档');
    checkpoint(cfg.stateDir,'claude',dir,'Stone','已验证','检查样式');
    expect(await lookup('继续')).toMatchObject({status:'review',candidates:[{},{}]});
    expect(await lookup('#'+seed.source)).toMatchObject({status:'matched',candidates:[{source:seed.source,revision:0}]});
    expect(history(cfg.stateDir,seed.source)).toHaveLength(1);
    recordWork(cfg.stateDir,'codex',dir,seed.source,0,'完成','');
    expect((await lookup('#'+seed.source)).status).toBe('empty');
    await expect(lookup('   ')).rejects.toThrow();
  });
  it('localizes each release label, error code and HTML binding',()=>{
    for(const [key,values] of Object.entries(releaseLabels)){
      expect(values,key).toHaveLength(3);
      expect(values.every(x=>x.trim().length>0),key).toBe(true);
    }
    for(const locale of ['en','zh','ja'] as const){
      const reasons=['download','missing','interrupted','disk','write','runtime','index','timeout','curl'];
      expect(new Set(reasons.map(r=>issueText(r,locale))).size).toBe(reasons.length);
    }
    const html=readFileSync('dist/ui/settings.html','utf8').split('<script>')[0];
    for(const [,key] of html.matchAll(/data-release="([^"]+)"/g))expect(Object.hasOwn(releaseLabels,key),key).toBe(true);
  });
});
