import {existsSync,readFileSync,lstatSync,constants} from 'node:fs';
import {copyFile,mkdir,link,unlink} from 'node:fs/promises';
import {basename,join,resolve,relative,sep,dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {development} from '../config/loader.js';
import type {CrossmemConfig} from '../config/schema.js';
import {assertSafeArchiveFile} from './cloud-drive/guard.js';
import {fileSha256,sha256,withLock} from './fs-utils.js';
import {readIdentities,writeIdentities,writer,kinds} from './identity-db.js';

const uid=z.string().uuid();
const hash=z.string().regex(/^[0-9a-f]{64}$/);
const manifest=z.object({format:z.literal(1),device:uid,
  records:z.array(z.object({id:uid,kind:z.enum(kinds),origin:z.union([hash,z.literal('')]),digest:hash}).strict()).max(1000000)}).strict();
export const inspectInput=z.object({id:uid.optional(),query:z.string().trim().max(180).default(''),
  originalsOnly:z.boolean().optional(),
  versionOffset:z.number().int().nonnegative().optional(),
  offset:z.number().int().nonnegative().default(0),limit:z.number().int().min(1).max(50).default(12)});
const stamp=()=>new Date().toISOString();
export function inspectCatalog(cfg:CrossmemConfig,input:unknown={}){
  const {id,query,offset,limit,originalsOnly,versionOffset=0}=inspectInput.parse(input);
  const db=readIdentities(cfg);
  if(!db)return {ready:false};
  try{
    db.exec('BEGIN');
    if(id){
      const item=db.prepare('SELECT * FROM objects WHERE id=?').get(id);
      if(!item)throw Error('Unknown ID');
      const links=db.prepare('SELECT l.role,o.id,o.name,o.kind,o.live FROM links l JOIN objects o ON o.id=CASE WHEN l.a=? THEN l.b ELSE l.a END WHERE l.a=? OR l.b=? LIMIT 100').all(id,id,id);
      const retention=db.prepare("SELECT 1 FROM sqlite_master WHERE name='retention'").get()
        ?db.prepare('SELECT version,level,review FROM retention WHERE id=?').get(id):undefined;
      const versions=db.prepare('SELECT version,name,locator,seen,digest FROM versions WHERE id=? ORDER BY version DESC LIMIT 101 OFFSET ?').all(id,versionOffset);
      return {ready:true,item,links,retention,nextVersionOffset:versions.length>100?versionOffset+100:null,
        sources:db.prepare('SELECT client,seen FROM provenance WHERE id=? ORDER BY seen DESC LIMIT 100').all(id),
        versions:versions.slice(0,100)};
    }
    const byNumber=!originalsOnly&&/^#\d+$/.test(query);
    const scope=byNumber?"live=1 AND kind='task' AND locator=?":
      "live=1 AND (?='' OR instr(lower(name),lower(?)) OR id=?)"+(originalsOnly?" AND kind='original'":"");
    const args=byNumber?[query.slice(1)]:[query,query,query];
    const total=Number(db.prepare('SELECT count(*) AS n FROM objects WHERE '+scope).get(...args)?.n);
    const items=db.prepare('SELECT id,name,kind,version FROM objects WHERE '+scope+' ORDER BY kind,name,id LIMIT ? OFFSET ?').all(...args,limit,offset);
    const groups=db.prepare("SELECT kind,count(*) AS n FROM objects WHERE live=1 GROUP BY kind").all();
    const duplicates=db.prepare("SELECT count(*) AS n FROM (SELECT kind,digest FROM objects WHERE live=1 AND kind NOT IN ('project','conversation') GROUP BY kind,digest HAVING count(*)>1)").get()?.n;
    const remote=db.prepare('SELECT count(DISTINCT o.id) AS n FROM objects o JOIN remote r ON o.kind=r.kind AND o.digest=r.digest WHERE o.live=1').get()?.n;
    const conflicts=db.prepare("SELECT count(DISTINCT o.id) AS n FROM objects o JOIN remote r ON o.kind=r.kind AND o.origin=r.origin WHERE o.live=1 AND o.origin<>'' AND o.digest<>r.digest").get()?.n;
    const blobs=db.prepare('SELECT count(*) AS n,coalesce(sum(bytes),0) AS bytes FROM blobs').get();
    const meta=Object.fromEntries(db.prepare('SELECT name,value FROM meta').all().map(r=>[String(r.name),r.value]));
    return {ready:true,meta,total,items,groups,duplicates,remote,conflicts,blobs,offset};
  }finally{db.close();}
}

// Candidate generation is bounded. The index is used only to suggest neighbors,
// never to rewrite the notes or automatically fold a similarity match.
export function duplicatePage(cfg:CrossmemConfig,mode:string,offset=0){
  const db=readIdentities(cfg);
  if(!db)return {rows:[],more:false};
  try{
    const pairs={
      exact:"SELECT a.id,a.name,a.kind,a.version,a.locator,b.id AS other,b.name AS otherName,b.locator AS otherLocator,b.version AS otherVersion,a.scope=b.scope AND a.kind='note' AND a.scope IN ('verified','unverified') AS allowed FROM objects a JOIN objects b ON a.kind=b.kind AND a.digest=b.digest AND a.id<>b.id WHERE a.live=1 AND b.live=1 AND a.kind NOT IN ('project','conversation') AND a.id=(SELECT x.id FROM objects x WHERE x.kind=b.kind AND x.live=1 AND x.digest=b.digest AND NOT EXISTS(SELECT 1 FROM folds WHERE undone IS NULL AND other=x.id) ORDER BY x.id LIMIT 1) AND NOT EXISTS(SELECT 1 FROM folds WHERE undone IS NULL AND other=b.id) ORDER BY allowed DESC,a.kind,a.id,b.id",
      folded:"SELECT f.id AS action,a.id,a.name,a.kind,b.id AS other,b.name AS otherName FROM folds f JOIN objects a ON a.id=f.keep JOIN objects b ON b.id=f.other WHERE f.undone IS NULL ORDER BY f.id DESC",
      remote:"SELECT a.id,a.name,a.kind,b.id AS other,b.device AS otherName,a.digest<>b.digest AS conflict FROM objects a JOIN remote b ON a.kind=b.kind AND (a.digest=b.digest OR (a.origin<>'' AND a.origin=b.origin)) WHERE a.live=1 ORDER BY conflict DESC,a.id,b.id",
      client:"SELECT a.id,a.name,a.kind,group_concat(DISTINCT p.client) AS otherName FROM objects a JOIN provenance p ON p.id=a.id WHERE a.live=1 AND a.kind='memory' GROUP BY a.id HAVING count(DISTINCT p.client)>1 ORDER BY a.id",
      similar:"SELECT a.id,a.name,a.kind,b.id AS other,b.name AS otherName FROM objects a JOIN objects b ON a.kind=b.kind AND a.id<b.id AND a.digest<>b.digest WHERE a.live=1 AND b.live=1 AND a.kind IN ('lesson','note') AND a.scope<>'evidence' AND b.scope<>'evidence' AND length(a.name)>=4 AND length(b.name)>=4 AND lower(substr(a.name,1,4))=lower(substr(b.name,1,4)) AND (instr(lower(b.name),lower(a.name)) OR instr(lower(a.name),lower(b.name)) OR lower(substr(a.name,1,6))=lower(substr(b.name,1,6))) ORDER BY a.id,b.id"
    };
    if(!Object.hasOwn(pairs,mode))throw Error('Unknown group');
    const rows=db.prepare(pairs[mode as keyof typeof pairs]+' LIMIT 13 OFFSET ?').all(offset);
    return {rows:rows.slice(0,12),more:rows.length>12};
  }finally{db.close();}
}

function unmodified(cfg:CrossmemConfig,key:unknown,raw:unknown){
  try{
    const path=storagePath(cfg,String(key));
    return sha256(readFileSync(path))===raw;
  }catch{return false;}
}
export function foldNotes(cfg:CrossmemConfig,input:unknown){
  const data=z.union([z.object({undo:z.number().int().positive()}).strict(),
    z.object({keep:uid,other:uid,keepVer:z.number().int().positive(),otherVer:z.number().int().positive()}).strict()]).parse(input);
  return writeIdentities(cfg,db=>{
    if('undo' in data){
      if(!db.prepare('UPDATE folds SET undone=? WHERE id=? AND undone IS NULL').run(stamp(),data.undo).changes)throw Error('Already undone.');
      return {undone:true};
    }
    const {keep,other,keepVer,otherVer}=data;
    const select=db.prepare("SELECT * FROM objects WHERE id=? AND version=? AND kind='note' AND live=1");
    const a=select.get(keep,keepVer),b=select.get(other,otherVer);
    if(!a||!b||keep===other||a.digest!==b.digest||a.scope!==b.scope||!['verified','unverified'].includes(String(a.scope))
       ||!unmodified(cfg,a.locator,a.raw)||!unmodified(cfg,b.locator,b.raw))throw Error('Different or changed sources. Refresh first.');
    if(db.prepare('SELECT 1 FROM folds WHERE undone IS NULL AND (other IN (?,?) OR keep=?)').get(keep,other,other))throw Error('Already grouped. Refresh first.');
    return {action:Number(db.prepare('INSERT INTO folds(keep,other,keepVer,otherVer,created) VALUES(?,?,?,?,?)').run(keep,other,keepVer,otherVer,stamp()).lastInsertRowid)};
  });
}
export function collapseHits<T extends {relPath:string}>(cfg:CrossmemConfig,hits:T[]){
  if(hits.length<2)return hits;
  let db;
  try{
    db=readIdentities(cfg);if(!db)return hits;
    const paths=new Set(hits.map(h=>h.relPath)),hide=new Set<string>();
    const pairs=db.prepare("SELECT a.locator AS a,b.locator AS b,a.raw AS x,b.raw AS y FROM folds f JOIN objects a ON a.id=f.keep AND a.version=f.keepVer JOIN objects b ON b.id=f.other AND b.version=f.otherVer WHERE f.undone IS NULL AND a.live=1 AND b.live=1");
    for(const pair of pairs.iterate()){
      if(paths.has(String(pair.a))&&paths.has(String(pair.b))&&unmodified(cfg,pair.a,pair.x)&&unmodified(cfg,pair.b,pair.y))hide.add(String(pair.b));
    }
    return hits.filter(h=>!hide.has(h.relPath));
  }catch{return hits;}finally{db?.close();}
}

export function exportIdentities(cfg:CrossmemConfig){
  const db=readIdentities(cfg);if(!db)throw Error('Refresh the catalog first.');
  try{
    return {format:1,device:db.prepare("SELECT value FROM meta WHERE name='device'").get()?.value,
      records:db.prepare("SELECT id,kind,origin,digest FROM objects WHERE live=1 AND kind NOT IN ('project','conversation','original') ORDER BY id").all()};
  }finally{db.close();}
}
export function importIdentities(cfg:CrossmemConfig,input:unknown){
  const data=manifest.parse(input);
  return writeIdentities(cfg,db=>{
    if(data.device===db.prepare("SELECT value FROM meta WHERE name='device'").get()?.value)throw Error('This manifest is from the current device.');
    db.prepare('DELETE FROM remote WHERE device=?').run(data.device);
    const add=db.prepare('INSERT INTO remote VALUES(?,?,?,?,?)');
    for(const row of data.records)add.run(data.device,row.id,row.kind,row.origin,row.digest);
    return {device:data.device,records:data.records.length};
  });
}

export function storagePath(cfg:CrossmemConfig,path:string){
  const root=resolve(cfg.vaultDir);
  const parts=path.replaceAll('\\','/').split('/');
  if(parts.some(s=>!s||s.startsWith('.')||/[:*?"<>|\x00-\x1f]|[. ]$/.test(s)))throw Error('Expected a relative vault file.');
  const final=resolve(root,...parts);
  const partition=development&&resolve(development.vaultDir)===root?resolve(root,development.partition):root;
  if(!final.startsWith(partition+sep))throw Error('Outside the permitted vault area.');
  let current=root;
  for(const part of parts){
    current=join(current,part);
    if(existsSync(current)&&lstatSync(current).isSymbolicLink())throw Error('Linked path not allowed.');
  }
  return final;
}

async function verifiedCopy(from:string,to:string,expected:string,allowExisting:boolean){
  if(!existsSync(to)){
    await mkdir(dirname(to),{recursive:true});
    const tmp=to+'.'+randomUUID()+'.tmp';
    await copyFile(from,tmp,constants.COPYFILE_EXCL);
    try{
      if(await fileSha256(tmp)!==expected)throw Error('File changed during copy.');
      await link(tmp,to);
    }finally{await unlink(tmp);}
  }else if(!allowExisting)throw Error('Destination exists. Choose a new name.');
  if(await fileSha256(to)!==expected)throw Error('Stored copy failed verification.');
}
const objectPath=(cfg:CrossmemConfig,d:string)=>join(cfg.stateDir,'attachment-objects',d.slice(0,2),d);
export async function saveAttachment(cfg:CrossmemConfig,input:unknown){
  const {path,parent}=z.object({path:z.string().min(1),parent:uid.optional()}).parse(input);
  const src=storagePath(cfg,path);
  const file=await assertSafeArchiveFile(src);
  await mkdir(cfg.stateDir,{recursive:true});
  return withLock(cfg.stateDir,async()=>{
    if(parent){
      const catalog=readIdentities(cfg);
      try{if(!catalog?.prepare('SELECT 1 FROM objects WHERE id=? AND live=1').get(parent))throw Error('Invalid parent.');}
      finally{catalog?.close();}
    }
    const to=objectPath(cfg,file.sha256),reused=existsSync(to);
    await verifiedCopy(src,to,file.sha256,true);
    return writeIdentities(cfg,db=>{
      if(parent&&!db.prepare("SELECT 1 FROM objects WHERE id=? AND live=1").get(parent))throw Error('Invalid parent.');
      db.prepare('INSERT OR IGNORE INTO blobs VALUES(?,?)').run(file.sha256,file.bytes);
      const w=writer(db);
      const id=w.put({kind:'attachment',locator:relative(cfg.vaultDir,src).replaceAll('\\','/'),name:basename(src),digest:file.sha256});
      w.link(id,parent,'attached');
      return {id,reused,bytes:file.bytes};
    });
  },'identities.lock');
}
export async function restoreAttachment(cfg:CrossmemConfig,input:unknown){
  const {id,version,path}=z.object({id:uid,version:z.number().int().positive(),path:z.string().min(1)}).parse(input);
  const db=readIdentities(cfg);
  if(!db)throw Error('No catalog');
  try{
    const row=db.prepare("SELECT v.digest FROM versions v JOIN objects o ON o.id=v.id WHERE o.kind='attachment' AND v.id=? AND v.version=?").get(id,version);
    if(!row)throw Error('Attachment version unavailable');
    const d=hash.parse(row.digest);
    await verifiedCopy(objectPath(cfg,d),storagePath(cfg,path),d,false);
    return {restored:true};
  }finally{db.close();}
}
