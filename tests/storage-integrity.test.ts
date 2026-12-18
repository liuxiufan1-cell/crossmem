import {afterEach,expect,it,vi} from 'vitest';
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync,utimesSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildConfig} from '../src/config/loader.js';
import {withLock,sha256,atomicWrite} from '../src/storage/fs-utils.js';
import {saveManualHandoff,loadManualHandoff} from '../src/handoff/store.js';
import {readVaultNote,writeVaultNote} from '../src/storage/vault.js';
import {buildLocalIndex,indexDbPath} from '../src/storage/index-db.js';
import {defaultSnapshotPath,writeSnapshotTurns} from '../src/storage/snapshot.js';
import {open} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';

const roots:string[]=[];
function setup(){
  const root=mkdtempSync(join(tmpdir(),'crossmem-integrity-'));roots.push(root);
  const stateDir=join(root,'state'),vaultDir=join(root,'vault');
  mkdirSync(stateDir);mkdirSync(vaultDir);
  return buildConfig({stateDir,vaultDir,update:{enabled:false}});
}
afterEach(()=>{
  vi.restoreAllMocks();
  for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});
});
const handoff=(project:string,cwd?:string)=>({project,cwd,fromClient:'codex',summary:'done '+project,nextSteps:'next '+project});

it('never retries a callback that fails with a filesystem collision',async()=>{
  const {stateDir}=setup();
  const error=Object.assign(Error('destination occupied'),{code:'EEXIST'});
  let calls=0;
  await expect(withLock(stateDir,async()=>{calls++;throw error;})).rejects.toBe(error);
  expect(calls).toBe(1);
  expect(await withLock(stateDir,async()=>true)).toBe(true);
});
it('does not steal a long running operation’s lock',async()=>{
  const {stateDir}=setup();
  const events:string[]=[];
  await withLock(stateDir,async()=>{
    const lock=join(stateDir,'pipeline.lock');
    const old=new Date(Date.now()-360000);
    if(existsSync(lock))utimesSync(lock,old,old);
    const next=withLock(stateDir,async()=>{events.push('second');});
    await new Promise(r=>setTimeout(r,170));events.push('first');
    return {next};
  }).then(({next})=>next);
  expect(events).toEqual(['first','second']);
});
it('recovers a dead writer and does not unlink a replacement owner on exit',async()=>{
  const {stateDir}=setup(),file=join(stateDir,'pipeline.lock');
  const child=spawnSync(process.execPath,['-e','process.exit(0)'],{windowsHide:true});
  expect(child.status).toBe(0);
  writeFileSync(file,JSON.stringify({pid:child.pid,at:Date.now()}));
  const replacement=JSON.stringify({pid:process.pid,id:'replacement'});
  await withLock(stateDir,async()=>{writeFileSync(file,replacement);});
  expect(readFileSync(file,'utf8')).toBe(replacement);
});
it('preserves parallel project handoffs and concurrent clears',async()=>{
  const {stateDir}=setup();
  const projects=['Harbor','Forest','Trail','Books'];
  await Promise.all(projects.map(p=>saveManualHandoff(stateDir,handoff(p))));
  for(const project of projects)expect((await loadManualHandoff(stateDir,{project})).active).toBe(true);
  await Promise.all(projects.map(project=>loadManualHandoff(stateDir,{project,clear:true})));
  for(const project of projects)expect((await loadManualHandoff(stateDir,{project})).active).toBe(false);
});
it('cannot consume a different workspace with the same name',async()=>{
  const {stateDir,vaultDir}=setup();
  const a=join(vaultDir,'A','Game'),b=join(vaultDir,'B','Game');
  await saveManualHandoff(stateDir,handoff('Game',a));
  expect((await loadManualHandoff(stateDir,{project:'Game',cwd:b,clear:true})).active).toBe(false);
  expect((await loadManualHandoff(stateDir,{cwd:a})).active).toBe(true);
  await saveManualHandoff(stateDir,handoff('Game',b));
  expect((await loadManualHandoff(stateDir,{project:'Game',clear:true})).active).toBe(false);
  for(const cwd of [a,b])expect((await loadManualHandoff(stateDir,{cwd})).active).toBe(true);
});
it('does not overwrite an unsupported handoff store',async()=>{
  const {stateDir}=setup(),file=join(stateDir,'handoff-latest.json');
  const old=JSON.stringify({version:3,byProject:{},latestKey:'v3'});
  writeFileSync(file,old);
  await expect(saveManualHandoff(stateDir,handoff('test'))).rejects.toThrow();
  expect(readFileSync(file,'utf8')).toBe(old);
});
it('serializes concurrent append operations including preimage creation',async()=>{
  const cfg=setup(),path='progress.md';
  await writeVaultNote(cfg,{path,content:'baseline'});
  const steps=['red','green','blue','orange'];
  await Promise.all(steps.map(content=>writeVaultNote(cfg,{path,content,mode:'append'})));
  const note=await readVaultNote(cfg,path);
  for(const step of steps)expect(note.doc.content.split(step)).toHaveLength(2);
  expect(readdirSync(join(cfg.stateDir,'sync-preimages'))).toHaveLength(steps.length);
});
it('rejects outdated metadata writes after another author changes the note',async()=>{
  const cfg=setup(),path='source.md';
  await writeVaultNote(cfg,{path,content:'initial'});
  const prior=await readVaultNote(cfg,path);
  await writeVaultNote(cfg,{path,mode:'append',content:'latest'});
  await expect(writeVaultNote(cfg,{path,content:prior.doc.content,evidenceStatus:'verified'},prior.raw)).rejects.toThrow(/changed/);
  const current=await readVaultNote(cfg,path);
  expect(current.evidenceStatus).toBe('unverified');
  expect(current.doc.content).toContain('latest');
});
it('keeps a pre-existing staging file when filenames collide',()=>{
  const cfg=setup();
  const now=Date.now();
  vi.spyOn(Date,'now').mockReturnValue(now);
  const existing=indexDbPath(cfg)+'.'+process.pid+'.'+now+'.tmp';
  writeFileSync(existing,'preexisting');
  expect(()=>buildLocalIndex(cfg)).toThrow();
  expect(readFileSync(existing,'utf8')).toBe('preexisting');
});
it('fails closed on a corrupt preimage instead of losing the last valid original',async()=>{
  const cfg=setup(),path='progress.md';
  await writeVaultNote(cfg,{path,content:'baseline'});
  const {raw}=await readVaultNote(cfg,path);
  const folder=join(cfg.stateDir,'sync-preimages');mkdirSync(folder,{recursive:true});
  writeFileSync(join(folder,sha256(raw)+'.md'),'damaged');
  await expect(writeVaultNote(cfg,{path,content:'replace'})).rejects.toThrow();
  expect((await readVaultNote(cfg,path)).raw).toBe(raw);
});
it('discards only its failed index build and retains the previous live index',async()=>{
  const cfg=setup();
  buildLocalIndex(cfg);
  const before=sha256(readFileSync(indexDbPath(cfg)));
  const turn={id:'same',convId:'one',convTitle:'one',question:'one',answer:'test',createdAt:'2026-01-01'};
  await writeSnapshotTurns(defaultSnapshotPath(cfg.stateDir),[turn,turn]);
  expect(()=>buildLocalIndex(cfg)).toThrow();
  expect(sha256(readFileSync(indexDbPath(cfg)))).toBe(before);
  expect(readdirSync(cfg.stateDir).filter(f=>f.endsWith('.tmp'))).toEqual([]);
});
it('removes partial staging files when disk sync fails',async()=>{
  const {stateDir}=setup(),target=join(stateDir,'record.json');
  writeFileSync(target,'previous');
  const h=await open(target,'r');
  const proto=Object.getPrototypeOf(h);await h.close();
  vi.spyOn(proto,'sync').mockRejectedValueOnce(Error('disk full'));
  await expect(atomicWrite(target,'new')).rejects.toThrow('disk full');
  expect(readFileSync(target,'utf8')).toBe('previous');
  expect(readdirSync(stateDir)).toEqual(['record.json']);
});
