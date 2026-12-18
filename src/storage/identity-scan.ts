import {existsSync,mkdirSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {join,basename,relative,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {development} from '../config/loader.js';
import type {CrossmemConfig} from '../config/schema.js';
import {redactCredentials} from '../memory/store.js';
import {parseMarkdownNote,resolveSafeVaultPath} from './vault.js';
import {digest,writer,writeIdentities,type Writer,type RecordInput} from './identity-db.js';
import {sha256,withLock} from './fs-utils.js';
import {defaultSnapshotPath,readSnapshotTurns} from './snapshot.js';
import {LEGACY_ARCHIVE_DIR,LEGACY_INDEX} from './legacy-history.js';

const label=(v:unknown)=>redactCredentials(String(v??'')).replace(/\s+/g,' ').trim().slice(0,180);
const projectKey=(s:string)=>process.platform==='win32'?resolve(s).toLowerCase():resolve(s);
function readDatabase(path:string,run:(db:DatabaseSync)=>void){
  if(!existsSync(path))return;
  const db=new DatabaseSync(path,{readOnly:true});
  try{db.exec('PRAGMA busy_timeout=5000; BEGIN');run(db);}finally{db.close();}
}
function scanSessions(cfg:CrossmemConfig,w:Writer){
  const projects=new Map<string,string>(),tasks=new Map<number,string>(),memories=new Map<number,string>();
  function project(cwd:string,name:string){
    const key=cwd?projectKey(cwd):'named:'+name;
    let id=projects.get(key);
    if(!id){
      id=w.put({kind:'project',locator:key,name:label(name||basename(cwd)),digest:digest(['project',key])});
      projects.set(key,id);
    }
    return id;
  }
  readDatabase(join(cfg.stateDir,'session-memories.db'),db=>{
    const has=(table:string)=>db.prepare("SELECT 1 FROM sqlite_master WHERE name=?").get(table);
    if(!has('memories'))return;
    const origins=has('memory_origins')?db.prepare('SELECT * FROM memory_origins WHERE memory_id=?'):null;
    for(const m of db.prepare('SELECT * FROM memories').iterate()){
      const local=Number(m.id),space=project(String(m.project_key),String(m.project_name));
      const id=w.put({kind:'memory',locator:String(local),name:label(m.title),scope:space,
        origin:m.source_hash?digest(['memory',m.source_hash]):'',
        digest:digest([m.title,m.summary,m.files_mentioned]),raw:digest([m.source_hash,m.title,m.summary,m.files_mentioned])});
      memories.set(local,id);w.link(id,space,'project');
      w.source(id,label(m.client),m.session_id?sha256(String(m.session_id)):'',String(m.created_at));
      for(const o of origins?.all(local)??[])w.source(id,label(o.client),String(o.session_hash),String(o.first_seen));
    }
    if(!has('task_origins'))return;
    const events=db.prepare('SELECT revision,client,evidence,pending,updated FROM task_events WHERE source=? ORDER BY revision');
    const plan=has('task_plans')?db.prepare('SELECT plan,reason FROM task_plans WHERE source=? AND revision=?'):null;
    const edges:[string,number,string][]=[];
    for(const t of db.prepare('SELECT * FROM task_origins').iterate()){
      const n=Number(t.source),scope=project(String(t.cwd),basename(String(t.cwd)));
      const native=String(t.card??'');
      const origin=native&&!/^local-\d+$/.test(native)?digest(['task',native]):'';
      const id=w.put({kind:'task',locator:String(n),name:label(t.title),scope,origin,
        digest:digest([t.title,t.evidence,t.pending]),raw:digest([t.card,t.revision,t.evidence,t.pending])});
      tasks.set(n,id);w.link(id,scope,'project');w.link(id,memories.get(n),'memory');
      w.source(id,label(t.origin));
      let latest:{parent?:number;dependsOn?:number[];related?:number[]}={};
      const revisions=events.all(n);
      if(!revisions.some(e=>e.revision===t.revision))revisions.push({...t,client:t.origin});
      for(const event of revisions){
        const change=plan?.get(n,event.revision);
        if(change)latest=JSON.parse(String(change.plan));
        const rev=w.put({kind:'revision',locator:n+':'+event.revision,scope,name:'#'+n+' · r'+event.revision,
          origin:origin?digest([origin,event.revision]):'',digest:digest([event.evidence,event.pending,change?.plan??null,change?.reason??null])});
        w.link(rev,id,'task');w.source(rev,label(event.client),'',String(event.updated));w.source(id,label(event.client),'',String(event.updated));
      }
      if(latest.parent)edges.push([id,latest.parent,'parent']);
      for(const ref of latest.dependsOn??[])edges.push([id,ref,'dependency']);
      for(const ref of latest.related??[])edges.push([id,ref,'related']);
    }
    for(const [id,n,role] of edges)w.link(id,tasks.get(n),role);
  });
  return {tasks,memories};
}

function scanConversations(cfg:CrossmemConfig,w:Writer){
  const conversations=new Map<string,string>();
  for(const t of readSnapshotTurns(defaultSnapshotPath(cfg.stateDir))){
    if(!t.convId)continue;
    const key=digest(['snapshot',t.convId]);
    if(!conversations.has(key)){
      conversations.set(key,w.put({kind:'conversation',locator:key,name:label(t.convTitle),digest:key,origin:key}));
    }
    const origin=digest([key,t.id]);
    const id=w.put({kind:'turn',locator:origin,name:label(t.convTitle),origin,scope:conversations.get(key),digest:digest([t.question,t.answer])});
    w.link(id,conversations.get(key),'conversation');w.source(id,'ChatGPT','',t.createdAt||'');
  }
  readDatabase(join(cfg.stateDir,LEGACY_ARCHIVE_DIR,LEGACY_INDEX),db=>{
    for(const r of db.prepare('SELECT r.*,s.text FROM records r JOIN searchable s ON r.rowid=s.rowid ORDER BY r.rowid').iterate()){
      const key=r.kind+':'+r.record_id;
      const id=w.put({kind:'legacy',locator:key,name:key,digest:digest(r.text)});
      w.source(id,'legacy',r.session_id?digest(r.session_id):'',String(r.created_epoch??''));
      if(r.session_id)w.link(id,String(w.byKey.get('legacy','sessions:'+r.session_id)?.id??''),'session');
    }
  });
}

type Note=RecordInput&{origin:string;source?:number;revision?:number;refs:string[]};
async function scanNotes(cfg:CrossmemConfig){
  const partition=development&&resolve(cfg.vaultDir)===resolve(development.vaultDir)?development.partition:'';
  const base=partition?join(cfg.vaultDir,partition):cfg.vaultDir;
  if(partition)await resolveSafeVaultPath(cfg.vaultDir,partition+'/check.md');
  if(!existsSync(cfg.vaultDir))throw Error('Vault unavailable. Catalog retained.');
  const notes:Note[]=[];
  let skipped=0;
  function walk(dir:string){
    for(const e of readdirSync(dir,{withFileTypes:true})){
      if(e.isSymbolicLink()||e.name.startsWith('.'))continue;
      const path=join(dir,e.name);
      if(e.isDirectory()){walk(path);continue;}
      if(!e.isFile()||!e.name.toLowerCase().endsWith('.md'))continue;
      if(statSync(path).size>512*1024){skipped++;continue;}
      const rel=relative(cfg.vaultDir,path).replaceAll('\\','/');
      const raw=readFileSync(path,'utf8');
      try{
        const {doc,meta,evidenceStatus,suffix}=parseMarkdownNote(raw,rel);
        const {knowledge_id,id,content_hash,title,...context}=meta;
        const native=knowledge_id??id;
        const refs=Array.from(doc.content.matchAll(/\[\[([^|\]#\n]+)/g),m=>m[1].trim());
        notes.push({kind:'note',locator:rel,name:label(doc.title),origin:native?digest(['note',native]):'',
          raw:sha256(raw),digest:digest([context,doc.content,suffix,evidenceStatus]),refs,
          scope:meta.task_card?'evidence':evidenceStatus,source:Number(meta.task_source),revision:Number(meta.task_revision)});
      }catch{skipped++;}
    }
  }
  if(existsSync(base))walk(base);
  return {notes,skipped};
}

export async function refreshCatalog(cfg:CrossmemConfig){
  mkdirSync(cfg.stateDir,{recursive:true});
  return withLock(cfg.stateDir,async()=>{
    const {notes,skipped}=await scanNotes(cfg);
    return writeIdentities(cfg,db=>{
      const w=writer(db),now=new Date().toISOString();
      db.exec("UPDATE objects SET live=0 WHERE kind NOT IN ('attachment','original'); DELETE FROM links WHERE role NOT IN ('attached','original');");
      const {tasks,memories}=scanSessions(cfg,w);
      scanConversations(cfg,w);
      const paths=new Set(notes.map(n=>n.locator));
      // Prefer an explicit source ID. An unchanged, uniquely moved legacy file
      // may follow its old catalog entry without editing its Markdown.
      const originCount=new Map<string,number>();
      for(const n of notes){
        const key=n.origin||n.raw!;
        originCount.set(key,(originCount.get(key)??0)+1);
      }
      const oldFile=db.prepare("SELECT locator FROM objects WHERE kind='note' AND origin='' AND raw=? AND live=0");
      const old=db.prepare("SELECT locator FROM objects WHERE kind='note' AND origin=? AND live=0");
      const byPath=new Map<string,string>();
      for(const note of notes){
        const key=note.origin||note.raw!;
        const previous=originCount.get(key)===1?(note.origin?old:oldFile).all(key).filter(r=>!paths.has(String(r.locator))):[];
        const id=w.put(note,previous.length===1?String(previous[0].locator):undefined);
        byPath.set(note.locator,id);
        if(note.source){
          w.link(id,tasks.get(note.source),'task');
          if(Number.isSafeInteger(note.revision))w.link(id,String(w.byKey.get('revision',note.source+':'+note.revision)?.id??''),'evidence');
        }
      }
      // Originals may be saved before the first catalog scan.
      db.exec("INSERT OR IGNORE INTO links(a,b,role) SELECT a.id,n.id,'original' FROM objects a JOIN objects n ON n.kind='note' AND n.live=1 AND n.locator=a.locator AND n.raw=a.digest WHERE a.kind='original' AND a.live=1");
      for(const note of notes)for(const ref of note.refs){
        w.link(byPath.get(note.locator)!,byPath.get(ref)??byPath.get(ref+'.md')??String(w.byKey.get('attachment',ref)?.id??''),'reference');
      }
      readDatabase(join(cfg.stateDir,'knowledge-review.db'),knowledge=>{
        for(const row of knowledge.prepare('SELECT * FROM lessons').iterate()){
          const lesson=JSON.parse(String(row.lesson));
          const id=w.put({kind:'lesson',locator:String(row.id),name:label(lesson.title),scope:String(row.status),
            origin:digest(['lesson',row.id]),digest:digest(lesson),raw:digest([row.status,row.version,row.lesson,row.refs])});
          if(row.status==='approved')w.link(id,byPath.get(String(row.path)),'published');
          for(const r of JSON.parse(String(row.refs))){
            const rev=w.byKey.get('revision',r.source+':'+r.revision);
            w.link(id,r.kind==='memory'?memories.get(r.source):rev?String(rev.id):tasks.get(r.source),'evidence');
            w.source(id,label(r.client));
          }
        }
      });
      db.prepare("UPDATE folds SET undone=? WHERE undone IS NULL AND (keep IN (SELECT id FROM objects WHERE live=0) OR other IN (SELECT id FROM objects WHERE live=0))").run(now);
      db.prepare("INSERT OR REPLACE INTO meta VALUES('refreshed',?)").run(now);
      db.prepare("INSERT OR REPLACE INTO meta VALUES('skipped',?)").run(String(skipped));
      return {refreshed:now,skipped,total:Number(db.prepare('SELECT count(*) AS n FROM objects WHERE live=1').get()?.n)};
    });
  },'identities.lock');
}
