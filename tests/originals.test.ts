import {afterEach,describe,it,expect} from 'vitest';
import {mkdirSync,writeFileSync,readFileSync,existsSync,rmSync,mkdtempSync,utimesSync,linkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildConfig} from '../src/config/loader.js';
import {archiveOriginal,readOriginal} from '../src/storage/originals.js';
import {capacity,retention} from '../src/storage/capacity.js';
import {inspectCatalog,exportIdentities} from '../src/storage/identity.js';
import {readIdentities,identityFile,writeIdentities,writer} from '../src/storage/identity-db.js';
import {refreshCatalog} from '../src/storage/identity-scan.js';
import {defaultSnapshotPath,writeSnapshotTurns} from '../src/storage/snapshot.js';

const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function setup(){
  const root=mkdtempSync(join(tmpdir(),'cm-orig-'));roots.push(root);
  const stateDir=join(root,'state'),vaultDir=join(root,'vault');
  mkdirSync(vaultDir);mkdirSync(stateDir);
  const cfg=buildConfig({stateDir,vaultDir,update:{enabled:false}});
  const put=(name:string,body:Buffer|string)=>writeFileSync(join(vaultDir,name),body);
  const details=(id:string)=>inspectCatalog(cfg,{id}) as any;
  return {cfg,stateDir,vaultDir,put,details};
}
describe('Local-only original evidence',()=>{
  it('can locate the earliest version even after more than 100 edits',()=>{
    const {cfg,details}=setup();
    const id=writeIdentities(cfg,db=>{
      const w=writer(db);
      let id='';
      for(let i=0;i<101;i++)id=w.put({kind:'original',name:'sample.cs',locator:'sample.cs',digest:String(i)});
      return id;
    });
    const first=details(id);
    expect(first.versions).toHaveLength(100);
    const last=inspectCatalog(cfg,{id,versionOffset:first.nextVersionOffset}) as any;
    expect(last.versions.map((v:any)=>v.version)).toEqual([1]);
    expect(last.nextVersionOffset).toBeNull();
  });
  it.runIf(process.platform==='win32')('encrypts, reuses, verifies and exclusively restores byte-identical historical versions',async()=>{
    const {cfg,put,vaultDir,details}=setup();
    const original='ORIGINAL_PRIVATE_SENTENCE_未改动\r\n次の行\r\n';
    put('work.cs',original);
    const first=await archiveOriginal(cfg,{path:'work.cs'});
    expect(first.version).toBe(1);
    expect(readFileSync(identityFile(cfg)).includes(Buffer.from(original))).toBe(false);
    expect(await archiveOriginal(cfg,{path:'work.cs'})).toMatchObject({version:1,reused:true});
    put('copy.cs',original);
    expect((await archiveOriginal(cfg,{path:'copy.cs'})).reused).toBe(true);
    put('work.cs','新版');
    expect(await archiveOriginal(cfg,{path:'work.cs'})).toMatchObject({id:first.id,version:2});
    await refreshCatalog(cfg);
    expect(details(first.id).versions).toHaveLength(2);
    expect((inspectCatalog(cfg,{originalsOnly:true}) as any).total).toBe(2);
    expect(exportIdentities(cfg).records.some(o=>o.id===first.id)).toBe(false);
    const report=await capacity(cfg);
    expect(report.originals?.copies).toBe(2);
    expect(report.versions?.n).toBe(3);
    expect(await readOriginal(cfg,first)).toEqual({verified:true,restored:false,bytes:Buffer.byteLength(original)});
    await readOriginal(cfg,{...first,path:'old/work.cs'},true);
    expect(readFileSync(join(vaultDir,'old/work.cs'),'utf8')).toBe(original);
    await expect(readOriginal(cfg,{...first,path:'work.cs'},true)).rejects.toThrow();
    expect(readFileSync(join(vaultDir,'work.cs'),'utf8')).toBe('新版');
    await expect(readOriginal(cfg,{...first,path:'../escape.cs'},true)).rejects.toThrow();
    await expect(readOriginal(cfg,{...first,path:'other.js'},true)).rejects.toThrow();
  });
  it.runIf(process.platform==='win32')('links an early original to the note only after matching path and bytes',async()=>{
    const {cfg,put,details}=setup();
    put('study.md','# 学习记录\n\n示例。');
    put('other.md','# 学习记录\n\n示例。');
    const {id}=await archiveOriginal(cfg,{path:'study.md'});
    await refreshCatalog(cfg);
    const links=details(id).links;
    expect(links).toHaveLength(1);
    expect(details(links[0].id).item.locator).toBe('study.md');
    expect(details(links[0].id).links[0].id).toBe(id);
  });
  it.runIf(process.platform==='win32')('detects corrupt ciphertext before writing, including when reusing a blob',async()=>{
    const {cfg,put,vaultDir}=setup();
    put('photo.png',Buffer.from([137,80,78,71,0,169]));
    const photo=await archiveOriginal(cfg,{path:'photo.png'});
    await readOriginal(cfg,{...photo,path:'image.png'},true);
    expect(readFileSync(join(vaultDir,'image.png'))).toEqual(readFileSync(join(vaultDir,'photo.png')));
    writeIdentities(cfg,db=>db.exec('UPDATE original_blobs SET cipher=zeroblob(100)'));
    await expect(readOriginal(cfg,{...photo,path:'corrupt.png'},true)).rejects.toThrow(/DPAPI/);
    expect(existsSync(join(vaultDir,'corrupt.png'))).toBe(false);
    await expect(archiveOriginal(cfg,{path:'photo.png'})).rejects.toThrow();
  });
  it.runIf(process.platform==='win32')('keeps a source link after refreshing and restores only the selected imported conversation',async()=>{
    const {cfg,stateDir,vaultDir,details}=setup();
    const turns=['alpha','beta','alpha'].map((convId,i)=>({id:String(i),convId,convTitle:convId,createdAt:'2026-01-01',question:'提问'+i,answer:'回答'+i}));
    await writeSnapshotTurns(defaultSnapshotPath(stateDir),turns);
    await refreshCatalog(cfg);
    const list=inspectCatalog(cfg,{query:'alpha'}) as any;
    const target=list.items.find((i:any)=>i.kind==='conversation');
    const saved=await archiveOriginal(cfg,{conversation:target.id});
    await refreshCatalog(cfg);
    expect(details(target.id).links.some((l:any)=>l.id===saved.id)).toBe(true);
    expect(details(saved.id).links[0].id).toBe(target.id);
    await readOriginal(cfg,{...saved,path:'restored.jsonl'},true);
    const lines=readFileSync(join(vaultDir,'restored.jsonl'),'utf8').trim().split('\n');
    expect(lines.map(s=>JSON.parse(s))).toEqual([turns[0],turns[2]]);
  });
  it('blocks paths, hidden and sensitive files, hardlinks and oversized input before storage',async()=>{
    const {cfg,put,vaultDir}=setup();
    put('password.txt','example');put('a.log','password=EXAMPLE_ONLY');put('settings.json','{}');
    put('big.txt',Buffer.alloc(16*1024*1024+1));
    put('note.txt','sample');linkSync(join(vaultDir,'note.txt'),join(vaultDir,'hard.txt'));
    for(const path of ['.env','../outside.md','a.log','password.txt','settings.json','big.txt','hard.txt','NUL.txt']){
      await expect(archiveOriginal(cfg,{path})).rejects.toThrow();
    }
    expect(readIdentities(cfg)).toBeUndefined();
  });
});
describe('Storage and lifecycle',()=>{
  it('measures on demand, skips credentials and only suggests old index files from inactive processes',async()=>{
    const {cfg,stateDir}=setup();
    mkdirSync(join(stateDir,'secrets'));writeFileSync(join(stateDir,'secrets','example'),'never count');
    const old=Date.now()-2*86400000;
    const temp=(id:number)=>'kb-index.db.'+id+'.'+old+'.tmp';
    for(const name of [temp(99999999),temp(process.pid),'unknown.tmp','kb-index.db']){
      const path=join(stateDir,name);writeFileSync(path,'1234');utimesSync(path,new Date(old),new Date(old));
    }
    const result=await capacity(cfg);
    expect(result.total).toBe(16);
    expect(result.sizes).toMatchObject({index:4,temps:8,other:4});
    expect(result.candidates).toEqual([{file:temp(99999999),bytes:4}]);
    expect(existsSync(identityFile(cfg))).toBe(false);
    expect((await capacity(cfg,true)).series).toHaveLength(1);
    writeIdentities(cfg,db=>db.exec("INSERT INTO usage_samples VALUES('2001-01-01',10,1)"));
    const sample=await capacity(cfg,true);
    expect(sample.series).toHaveLength(2);
    expect(sample.change).toBe(sample.total-10);
    expect(existsSync(join(stateDir,temp(99999999)))).toBe(true);
  });
  it('flags scheduled review or changed content without erasing or automatically reclassifying evidence',async()=>{
    const {cfg,put,details}=setup();
    put('paper.md','# 课程总结\n\n第一版');await refreshCatalog(cfg);
    const {id,version}=(inspectCatalog(cfg) as any).items[0];
    retention(cfg,{id,version,level:'temporary',review:'2001-01-01'});
    expect((await capacity(cfg)).due[0].id).toBe(id);
    retention(cfg,{id,version,level:'permanent'});
    expect((await capacity(cfg)).due).toHaveLength(0);
    put('paper.md','# 课程总结\n\n第二版');await refreshCatalog(cfg);
    expect((await capacity(cfg)).due[0].changed).toBe(1);
    expect(details(id).retention.level).toBe('permanent');
    expect(()=>retention(cfg,{id,version,level:'long'})).toThrow();
    expect(details(id).versions).toHaveLength(2);
  });
});
