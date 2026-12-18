import {randomUUID} from 'node:crypto';
import {existsSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import type {CrossmemConfig} from '../config/schema.js';
import {sha256,stableStringify} from './fs-utils.js';

export const kinds=['note','project','task','revision','memory','conversation','turn','lesson','attachment','legacy','original'] as const;
export type Kind=typeof kinds[number];
export const identityFile=(cfg:CrossmemConfig)=>join(cfg.stateDir,'identities.db');
export const digest=(data:unknown)=>sha256(stableStringify(data));
export function readIdentities(cfg:CrossmemConfig){
  if(!existsSync(identityFile(cfg)))return;
  return new DatabaseSync(identityFile(cfg),{readOnly:true});
}

export function writeIdentities<T>(cfg:CrossmemConfig,fn:(db:DatabaseSync)=>T){
  mkdirSync(cfg.stateDir,{recursive:true});
  const db=new DatabaseSync(identityFile(cfg));
  try{
    db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE;');
    db.exec(// The catalog is durable and separate from the rebuildable FTS index.
      "CREATE TABLE IF NOT EXISTS meta(name TEXT PRIMARY KEY,value TEXT);"+
      "CREATE TABLE IF NOT EXISTS objects(id TEXT PRIMARY KEY,kind TEXT,locator TEXT,name TEXT,origin TEXT,digest TEXT,raw TEXT,version INTEGER,live INTEGER,scope TEXT,UNIQUE(kind,locator));"+
      "CREATE INDEX IF NOT EXISTS by_digest ON objects(kind,digest,live);"+
      "CREATE INDEX IF NOT EXISTS raw_identity ON objects(kind,raw);"+
      "CREATE INDEX IF NOT EXISTS by_origin ON objects(kind,origin);"+
      "CREATE TABLE IF NOT EXISTS versions(id TEXT REFERENCES objects,version INTEGER,locator TEXT,name TEXT,digest TEXT,raw TEXT,origin TEXT,seen TEXT,PRIMARY KEY(id,version));"+
      "CREATE TABLE IF NOT EXISTS links(a TEXT REFERENCES objects,b TEXT REFERENCES objects,role TEXT,PRIMARY KEY(a,b,role));"+
      "CREATE INDEX IF NOT EXISTS reverse_link ON links(b);"+
      "CREATE TABLE IF NOT EXISTS provenance(id TEXT REFERENCES objects,client TEXT,session TEXT,seen TEXT,PRIMARY KEY(id,client,session));"+
      "CREATE TABLE IF NOT EXISTS folds(id INTEGER PRIMARY KEY,keep TEXT REFERENCES objects,other TEXT REFERENCES objects,keepVer INTEGER,otherVer INTEGER,created TEXT,undone TEXT);"+
      "CREATE TABLE IF NOT EXISTS blobs(hash TEXT PRIMARY KEY,bytes INTEGER);"+
      "CREATE TABLE IF NOT EXISTS remote(device TEXT,id TEXT,kind TEXT,origin TEXT,digest TEXT,PRIMARY KEY(device,id));"+
      "CREATE INDEX IF NOT EXISTS similar_name ON objects(kind,lower(substr(name,1,4)),live,id);"+
      "CREATE INDEX IF NOT EXISTS remote_origin ON remote(kind,origin);"+
      "CREATE INDEX IF NOT EXISTS remote_digest ON remote(kind,digest);");
    db.prepare("INSERT OR IGNORE INTO meta VALUES('device',?)").run(randomUUID());
    const result=fn(db);
    db.exec('COMMIT');
    return result;
  }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e;}finally{db.close();}
}
export type RecordInput={
  kind:Kind;locator:string;name:string;digest:string;raw?:string;origin?:string;scope?:string;
};
export function writer(db:DatabaseSync){
  const byKey=db.prepare('SELECT * FROM objects WHERE kind=? AND locator=?');
  const insert=db.prepare('INSERT INTO objects VALUES(?,?,?,?,?,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET locator=excluded.locator,name=excluded.name,origin=excluded.origin,digest=excluded.digest,raw=excluded.raw,version=excluded.version,live=1,scope=excluded.scope');
  const version=db.prepare('INSERT INTO versions VALUES(?,?,?,?,?,?,?,?)');
  const addLink=db.prepare('INSERT OR IGNORE INTO links VALUES(?,?,?)');
  const addSource=db.prepare('INSERT OR IGNORE INTO provenance VALUES(?,?,?,?)');
  const seen=new Date().toISOString();
  function put(item:RecordInput,moveFrom?:string){
    const {kind,locator,name,digest:hash,origin='',raw=hash,scope=''}=item;
    let old=byKey.get(kind,locator);
    if(old && old.origin && origin && old.origin!==origin){
      // The same locator can be reused by a genuinely new source. Retain
      // the prior identity and its last observed path in versions.
      db.prepare("UPDATE objects SET live=0,locator='retired:'||id WHERE id=?").run(old.id);
      old=undefined;
    }
    old??=moveFrom?byKey.get(kind,moveFrom):undefined;
    const id=String(old?.id??randomUUID());
    const changed=!old||old.digest!==hash||old.raw!==raw||old.name!==name||old.locator!==locator||old.origin!==origin;
    const rev=Number(old?.version??0)+Number(changed);
    if(changed||!old?.live)insert.run(id,kind,locator,name,origin,hash,raw,rev,scope);
    if(changed){
      version.run(id,rev,locator,name,hash,raw,origin,seen);
      if(old)db.prepare('UPDATE folds SET undone=? WHERE undone IS NULL AND (keep=? OR other=?)').run(seen,id,id);
    }
    return id;
  }
  return {put,byKey,
    link(a:string,b:string|undefined,role:string){if(b&&a!==b)addLink.run(a,b,role);},
    source(id:string,client:string,session='',at=seen){addSource.run(id,client,session,at);}
  };
}
export type Writer=ReturnType<typeof writer>;
