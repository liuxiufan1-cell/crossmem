import { existsSync, realpathSync, statSync } from 'node:fs';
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
export function checkpoint(state: string, who: string, cwd: string, title: string, evidence: string, next: string) {
  const origin = knownClient(who);
  const root = projectDir(cwd);
  const now = new Date().toISOString();
  title=redactCredentials(title).trim();
  evidence=redactCredentials(evidence).trim();
  next=redactCredentials(next).trim();
  if (!title || !evidence || !next) throw new Error('An unfinished checkpoint needs a title, evidence and a next step.');
  const db=openTasks(state);
  try {
    db.exec('BEGIN IMMEDIATE');
    const same=db.prepare('SELECT source FROM task_origins WHERE cwd=? AND title=? AND pending=? AND evidence=? LIMIT 1')
      .get(root,title,next,evidence);
    if(same) {
      db.exec('COMMIT');
      return {source:Number(same.source)};
    }
    // A repeated initial message can arrive after progress, or start a new run after closure.
    const initial=db.prepare(`SELECT o.source,o.pending FROM task_origins o
      JOIN task_events e ON e.source=o.source AND e.revision=0
      WHERE o.cwd=? AND o.title=? AND e.evidence=? AND e.pending=?
      ORDER BY o.source DESC LIMIT 1`).get(root,title,evidence,next);
    if(initial?.pending){
      db.exec('COMMIT');
      return {source:Number(initial.source)};
    }
    const original=JSON.stringify([root,title,evidence,next]);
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
    db.exec('COMMIT');
    return {source};
  } finally {db.close();}
}
export function taskView(state: string, source: number, full=false) {
  if (!existsSync(database(state))) return null;
  const db = new DatabaseSync(database(state), {readOnly:true});
  try {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_origins'").get()) return null;
    const row=db.prepare('SELECT * FROM task_origins WHERE source=?').get(source);
    if(!row)return null;
    row.card ??= 'local-'+source;
    return full ? row : compact(row);
  } finally { db.close(); }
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

export function openSources(state: string, cwd: string) {
  const db = readTasks(state);
  if (!db) return [];
  try {
    return db.prepare("SELECT source FROM task_origins WHERE cwd=? AND pending<>''").all(projectDir(cwd));
  } finally { db.close(); }
}

export function history(state: string, source: number) {
  const db = readTasks(state);
  if (!db) return [];
  try {
    return db.prepare(`SELECT revision,client,updated,evidence,pending FROM task_events WHERE source=?
      UNION ALL SELECT revision,origin,updated,evidence,pending FROM task_origins o WHERE source=?
        AND NOT EXISTS (SELECT 1 FROM task_events WHERE source=o.source AND revision=o.revision)
      ORDER BY revision DESC`).all(source,source);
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
    const rows=db.prepare(`SELECT source,substr(pending,1,1) AS unfinished,updated FROM task_origins o
      WHERE ?='' OR cast(source as text)=? OR instr(lower(title || ' ' || cwd || ' ' || coalesce(card,'local-'||source) || ' ' || evidence || ' ' || pending),?)>0
        OR EXISTS(SELECT 1 FROM task_events e WHERE e.source=o.source AND instr(lower(e.evidence||' '||e.pending),?)>0)
      ORDER BY (pending<>'') DESC,updated DESC,source DESC`).all(search,search.replace(/^#/,''),search,search);
    const filtered=rows.filter(row=>{
      const current=taskStage(String(row.unfinished),String(row.updated),now);
      counts[current]++;
      return stage==='all'||current===stage;
    });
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
      return {...compact(card),notePending:Number(queued?.get(row.source)?.n??0),stage:taskStage(String(card.pending),String(card.updated),now)} as Record<string,any>;
    });
    return {cards,counts,total,offset:start};
  } finally {db.close();}
}

export function listCards(state:string) {
  return cardPage(state,'all',0,100).cards;
}
export function recordWork(state: string, who: string, cwd: string, source: number, revision: number, evidence: string, next: string) {
  const client = knownClient(who);
  const actual = projectDir(cwd);
  if(typeof next!=='string')throw new Error('Explicit pending text required.');
  evidence=redactCredentials(evidence).trim(); next=redactCredentials(next).trim();
  if (!evidence || !Number.isSafeInteger(revision) || revision < 0) throw new Error('Expected evidence and an observed revision.');
  const db = openTasks(state);
  try {
    db.exec('BEGIN IMMEDIATE');
    const row=db.prepare('SELECT * FROM task_origins WHERE source=?').get(source);
    if (!row || actual !== projectDir(String(row.cwd))) throw new Error('Execution directory does not match checkpoint.');
    const key=createHash('sha256').update(JSON.stringify([revision,evidence,next])).digest('hex');
    const duplicate=db.prepare('SELECT revision FROM task_events WHERE source=? AND client=? AND event_key=?').get(source,client,key);
    if (duplicate || (Number(row.revision)>0 && row.evidence===evidence && row.pending===next && revision===row.revision)) {
      db.exec('COMMIT');
      return {source,card:row.card ?? "local-"+source,revision:duplicate?.revision??row.revision,replayed:true};
    }
    if (!row.pending || revision !== row.revision) throw new Error('Task already finished or changed. Read the latest checkpoint.');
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
