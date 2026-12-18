import { existsSync, realpathSync, statSync } from 'node:fs';
import { autoPriority,checkPlan,hasPlans,planGraph,planSchema,planView,type PlanInput } from './task-plan.js';
import { taskFilter } from './task-match.js';
import { join, isAbsolute, basename } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite';
import { saveExplicitMemory, redactCredentials, openMemoryDb } from '../memory/store.js';

type Client = 'antigravity' | 'claude' | 'codex' | 'hermes';
export function knownClient(value: string): Client {
  if (value === 'antigravity' || value === 'claude' || value === 'codex' || value === 'hermes') return value;
  throw new Error('CrossMem client identity is missing.');
}
function projectDir(cwd: string) {
  if (!isAbsolute(cwd) || !statSync(cwd).isDirectory()) throw new Error('Expected an existing absolute project directory.');
  return realpathSync.native(cwd);
}
const database = (state: string) => join(state, 'session-memories.db');
function openTasks(state: string) {
  const db = openMemoryDb(state);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS task_origins(
      source INTEGER PRIMARY KEY REFERENCES memories(id), cwd TEXT NOT NULL, origin TEXT NOT NULL,
      title TEXT NOT NULL, evidence TEXT NOT NULL, pending TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
      card TEXT UNIQUE, updated TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS task_events(
      source INTEGER NOT NULL REFERENCES task_origins(source), revision INTEGER NOT NULL,
      client TEXT NOT NULL, event_key TEXT NOT NULL, evidence TEXT NOT NULL, pending TEXT NOT NULL,
      updated TEXT NOT NULL, PRIMARY KEY(source,revision), UNIQUE(source,client,event_key));
    CREATE TABLE IF NOT EXISTS task_note_queue(
      source INTEGER NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY(source,revision),
      FOREIGN KEY(source,revision) REFERENCES task_events(source,revision));`);
  db.exec(planSchema);
  return db;
}
// Only previews are shortened. The journal retains the redacted text.
export function preview(value:string,max=400) {
  if(value.length<=max)return value;
  const cut=max-1;
  return value.slice(0,/^[\uD800-\uDBFF]$/.test(value[cut-1]) ? cut-1 : cut)+'…';
}
function compact(row:Record<string,SQLOutputValue>) {
  row.title=preview(String(row.title),160);
  row.evidence=preview(String(row.evidence));
  row.pending=preview(String(row.pending));
  return row;
}
export function checkpoint(state: string, who: string, cwd: string, title: string, evidence: string, next: string, plan?:PlanInput) {
  const origin = who==='settings'?who:knownClient(who);
  const root = projectDir(cwd);
  const now = new Date().toISOString();
  title=redactCredentials(title).trim();
  evidence=redactCredentials(evidence).trim();
  next=redactCredentials(next).trim();
  if (!title || !evidence || !next) throw new Error('An unfinished checkpoint needs a title, evidence and a next step.');
  const db=openTasks(state);
  try {
    db.exec('BEGIN IMMEDIATE');
    // Identical steps can belong to different parents. Use the original parent for retries.
    const parent=plan?.parent??null;
    const scope=" AND (SELECT json_extract(plan,'$.parent') FROM task_plans WHERE source=o.source AND revision=0) IS ?";
    const same=db.prepare('SELECT source FROM task_origins o WHERE cwd=? AND title=? AND pending=? AND evidence=?'+scope+' LIMIT 1')
      .get(root,title,next,evidence,parent);
    if(same) {
      db.exec('COMMIT');
      return {source:Number(same.source)};
    }
    // A repeated initial message can arrive after progress, or start a new run after closure.
    const initial=db.prepare(`SELECT o.source,o.pending FROM task_origins o
      JOIN task_events e ON e.source=o.source AND e.revision=0
      WHERE o.cwd=? AND o.title=? AND e.evidence=? AND e.pending=?
      ${scope} ORDER BY o.source DESC LIMIT 1`).get(root,title,evidence,next,parent);
    if(initial?.pending){
      db.exec('COMMIT');
      return {source:Number(initial.source)};
    }
    const original=JSON.stringify(parent?[root,title,evidence,next,parent]:[root,title,evidence,next]);
    const key=initial?JSON.stringify([original,Number(initial.source)]):original;
    const memory=saveExplicitMemory(state,{client:origin,cwd:root,title,
      summary:preview(evidence,230)+' | '+preview(next,180),sourceKey:key},db);
    const source=Number(memory.id ?? db.prepare('SELECT id FROM memories WHERE source_hash=?').get(
      createHash('sha256').update(key).digest('hex').slice(0,24))?.id);
    if (!source) throw new Error('Checkpoint memory unavailable.');
    const created=db.prepare('INSERT OR IGNORE INTO task_origins(source,cwd,origin,title,evidence,pending,updated,card) VALUES(?,?,?,?,?,?,?,?)')
      .run(source,root,origin,title,evidence,next,now,randomUUID());
    if(created.changes)db.prepare('INSERT INTO task_events VALUES(?,?,?,?,?,?,?)')
      .run(source,0,origin,'initial',evidence,next,now);
    if(created.changes && plan){
      const checked=checkPlan(db,root,source,true,plan);
      db.prepare('INSERT INTO task_plans VALUES(?,?,?,?,?)').run(source,0,JSON.stringify(checked),'',0);
    }
    db.exec('COMMIT');
    return {source};
  } finally {db.close();}
}
function currentRow(db:DatabaseSync,source:number){
  const row=db.prepare('SELECT * FROM task_origins WHERE source=?').get(source);
  if(row)row.card??='local-'+source;
  return row;
}

export function taskView(state:string,source:number,full=false){
  const db=readTasks(state);
  if(!db)return null;
  try{
    db.exec('BEGIN');
    const row=currentRow(db,source);
    if(!row)return null;
    const plan=planView(planGraph(db,String(row.cwd)),source,String(row.title),String(row.pending),String(row.evidence));
    return Object.assign(full?row:compact(row),{plan});
  }finally{db.close();}
}

// During short follow-up matching only load the graph for the selected card.
export function taskPreview(state:string,source:number){
  const db=readTasks(state);
  if(!db)return null;
  try{
    const row=currentRow(db,source);
    return row?compact(row):null;
  }finally{db.close();}
}
export const stages = ['active', 'sleeping', 'completed', 'archived'] as const;
export type Stage = typeof stages[number];
const day = 86_400_000;

export function taskStage(pending: string, updated: string, now = Date.now()): Stage {
  const age = now - Date.parse(updated);
  return pending ? (age >= 7 * day ? 'sleeping' : 'active')
    : (age >= 3 * day ? 'archived' : 'completed');
}

function readTasks(state: string) {
  if (!existsSync(database(state))) return null;
  const db = new DatabaseSync(database(state), {readOnly:true});
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_origins'").get()) return db;
  db.close();
  return null;
}

// Include closed sources so that a completed card cannot leak back as an open task.
export function matchingTasks(state:string,query:string) {
  const db=readTasks(state);
  const all=new Set<number>(), allowed=new Set<number>();
  if(!db)return {all,allowed};
  try {
    const rows=db.prepare('SELECT source,card,cwd,title,evidence,pending FROM task_origins').all();
    const match=taskFilter(query,rows.map(r=>basename(String(r.cwd))));
    for(const row of rows){
      const source=Number(row.source);
      all.add(source);
      if(row.pending && match({source,card:String(row.card??'local-'+source),cwd:String(row.cwd),
        title:String(row.title),evidence:String(row.evidence),pending:String(row.pending)}))allowed.add(source);
    }
    return {all,allowed};
  } finally {db.close();}
}

export function openSources(state:string,cwd?:string,fullPending=false) {
  const db = readTasks(state);
  if (!db) return [];
  try {
    const scope=cwd?' AND cwd=?':'';
    const pending=fullPending?'pending':'substr(pending,1,100)';
    return db.prepare("SELECT source,cwd,title,revision,"+pending+" AS pending FROM task_origins WHERE pending<>''"+scope+" ORDER BY updated DESC,source DESC")
      .all(...(cwd?[projectDir(cwd)]:[]));
  } finally { db.close(); }
}

export function history(state: string, source: number) {
  const db = readTasks(state);
  if (!db) return [];
  try {
    const edits=hasPlans(db)?db.prepare('SELECT * FROM task_plans WHERE source=?').all(source):[];
    const changes=new Map(edits.map(e=>[e.revision,e]));
    const events=db.prepare(`SELECT revision,client,updated,evidence,pending FROM task_events WHERE source=?
      UNION ALL SELECT revision,origin,updated,evidence,pending FROM task_origins o WHERE source=?
        AND NOT EXISTS (SELECT 1 FROM task_events WHERE source=o.source AND revision=o.revision)
      ORDER BY revision DESC`).all(source,source);
    let firstClosed:number|undefined;
    for(const e of [...events].reverse()){
      const change=changes.get(e.revision);
      if(change)Object.assign(e,{plan:change.plan,reason:change.reason,corrected:change.corrected});
      if(!e.pending){
        firstClosed??=Number(e.revision);
        if(e.revision!==firstClosed)e.reclosed=1;
      }
    }
    return events;
  } finally { db.close(); }
}

export function cardPage(state:string, stage:'all'|Stage='all', offset=0, limit=10, query='') {
  const counts = {active:0, sleeping:0, completed:0, archived:0};
  const empty = {cards:[], counts, total:0, offset:0};
  const db=readTasks(state);
  if(!db) return empty;
  try {
    const now=Date.now();
    const search=query.trim().toLowerCase();
    db.exec('BEGIN');
    const rows=db.prepare(`SELECT source,substr(pending,1,1) AS unfinished,updated,title,substr(pending,1,400) AS hint FROM task_origins o
      WHERE ?='' OR cast(source as text)=? OR instr(lower(title || ' ' || cwd || ' ' || coalesce(card,'local-'||source) || ' ' || evidence || ' ' || pending),?)>0
        OR EXISTS(SELECT 1 FROM task_events e WHERE e.source=o.source AND instr(lower(e.evidence||' '||e.pending),?)>0)
      ORDER BY (pending<>'') DESC,updated DESC,source DESC`).all(search,search.replace(/^#/,''),search,search);
    const filtered=rows.filter(row=>{
      const current=taskStage(String(row.unfinished),String(row.updated),now);
      counts[current]++;
      return stage==='all'||current===stage;
    });
    const graph=planGraph(db);
    const rank={high:0,normal:1,low:2};
    const order=(r:typeof rows[number])=>{
      if(!r.unfinished)return 3;
      const priority=graph.get(Number(r.source))!.plan.priority;
      return rank[priority==='auto'?autoPriority(r.hint+'\n'+r.title):priority];
    };
    const ranks=new Map(filtered.map(row=>[row.source,order(row)]));
    filtered.sort((a,b)=>ranks.get(a.source)!-ranks.get(b.source)!);
    const total=filtered.length;
    const start=offset>=0 && offset<total ? offset : 0;
    const select=db.prepare(`SELECT o.*, (SELECT group_concat(client, ',') FROM
      (SELECT client FROM task_events WHERE source=o.source GROUP BY client ORDER BY min(revision))) AS participants
      FROM task_origins o WHERE source=?`);
    const queued=db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_note_queue'").get()
      ? db.prepare('SELECT count(*) AS n FROM task_note_queue WHERE source=?') : null;
    const cards=filtered.slice(start,start+limit).map(row=>{
      const card=select.get(row.source)!;
      card.card ??= 'local-'+Number(row.source);
      const plan=planView(graph,Number(card.source),String(card.title),String(card.pending),String(card.evidence));
      const reclosed=!card.pending && !!db.prepare("SELECT 1 FROM task_events WHERE source=? AND revision<? AND pending=''").get(card.source,card.revision);
      return {...compact(card),plan,reclosed,notePending:Number(queued?.get(row.source)?.n??0),stage:taskStage(String(card.pending),String(card.updated),now)} as Record<string,any>;
    });
    return {cards,counts,total,offset:start};
  } finally {db.close();}
}

export function listCards(state:string) {
  return cardPage(state,'all',0,100).cards;
}
export type TaskEdit={plan?:PlanInput;reason:string};
export function recordWork(state: string, who: string, cwd: string, source: number, revision: number, evidence: string, next: string, edit?:TaskEdit) {
  const client = edit && who==='settings' ? who : knownClient(who);
  const reason=edit?redactCredentials(edit.reason).trim():'';
  if(edit&&!reason)throw new Error('Supply an edit reason.');
  const actual = projectDir(cwd);
  if(typeof next!=='string')throw new Error('Explicit pending text required.');
  evidence=redactCredentials(evidence).trim(); next=redactCredentials(next).trim();
  if (!evidence || !Number.isSafeInteger(revision) || revision < 0) throw new Error('Expected evidence and an observed revision.');
  const db = openTasks(state);
  try {
    db.exec('BEGIN IMMEDIATE');
    const row=db.prepare('SELECT * FROM task_origins WHERE source=?').get(source);
    if (!row || actual !== projectDir(String(row.cwd))) throw new Error('Execution directory does not match checkpoint.');
    const key=createHash('sha256').update(JSON.stringify(edit?[revision,evidence,next,edit.plan,reason]:[revision,evidence,next])).digest('hex');
    const duplicate=db.prepare('SELECT revision FROM task_events WHERE source=? AND client=? AND event_key=?').get(source,client,key);
    if (duplicate || (!edit && Number(row.revision)>0 && row.evidence===evidence && row.pending===next && revision===row.revision)) {
      db.exec('COMMIT');
      return {source,card:row.card ?? "local-"+source,revision:duplicate?.revision??row.revision,replayed:true};
    }
    if ((!row.pending && !edit) || revision !== row.revision) throw new Error('Task already finished or changed. Read the latest checkpoint.');
    if(edit || !next){
      const plan=checkPlan(db,actual,source,!!next,edit?.plan);
      if(edit)db.prepare('INSERT INTO task_plans VALUES(?,?,?,?,?)').run(source,revision+1,JSON.stringify(plan),reason,
        Number(row.evidence!==evidence||row.pending!==next));
    }
    const card=row.card ?? 'local-'+source;
    const now=new Date().toISOString();
    if (revision===0) {
      db.prepare('INSERT OR IGNORE INTO task_events VALUES(?,?,?,?,?,?,?)')
        .run(source,0,row.origin,'initial',row.evidence,row.pending,row.updated);
    }
    db.prepare('INSERT INTO task_events VALUES(?,?,?,?,?,?,?)').run(source,revision+1,client,key,evidence,next,now);
    db.prepare('UPDATE task_origins SET card=?,revision=?,evidence=?,pending=?,updated=? WHERE source=?')
      .run(card,revision+1,evidence,next,now,source);
    db.prepare('INSERT INTO task_note_queue VALUES(?,?)').run(source,revision+1);
    const summary=next ? preview(evidence,230)+' | '+preview(next,180) : '已完成 · '+preview(evidence);
    db.prepare('UPDATE memories SET summary=?, created_at=?, created_epoch=? WHERE id=?')
      .run(summary,now,Date.parse(now),source);
    db.exec('COMMIT');
    return {source,card,revision:revision+1,replayed:false};
  } catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error;} finally{db.close();}
}
export function pendingNotes(state:string,source:number):number[] {
  const db=readTasks(state);
  if(!db)return [];
  try {
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_note_queue'").get())return [];
    return db.prepare('SELECT revision FROM task_note_queue WHERE source=? ORDER BY revision').all(source).map(r=>Number(r.revision));
  } finally {db.close();}
}

export function acknowledgeNote(state:string,source:number,revision:number) {
  const db=openTasks(state);
  try {db.prepare('DELETE FROM task_note_queue WHERE source=? AND revision=?').run(source,revision);}
  finally {db.close();}
}
