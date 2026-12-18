import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {readSessionUsage} from './session-usage.js';

export const usageClients=['codex','claude','antigravity'] as const;
type Client=typeof usageClients[number];
export const isUsageClient=(client:string):client is Client=>usageClients.some(c=>c===client);

export function localDate(d=new Date()){
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}

// Clients can run in folders without project markers, where CrossMem
// intentionally keeps no text checkpoint. Pair these hooks by a digest only.
export function usageStart(state:string,client:string,session:string,project:string,start:boolean){
  if(!isUsageClient(client)||!session||!project)return;
  const file=join(state,'token-usage.db');
  if(!start&&!existsSync(file))return;
  try{
    const id=createHash('sha256').update(JSON.stringify([client,session,project])).digest();
    const db=new DatabaseSync(file);
    try{
      db.exec('PRAGMA busy_timeout=100');
      if(start){
        db.exec('CREATE TABLE IF NOT EXISTS usage_start(digest BLOB PRIMARY KEY,started INTEGER)');
        db.prepare('DELETE FROM usage_start WHERE started<?').run(Date.now()-86400000);
        db.prepare('INSERT OR REPLACE INTO usage_start VALUES(?,?)').run(id,Date.now());
      }else{
        const t=db.prepare('DELETE FROM usage_start WHERE digest=? RETURNING started').get(id);
        if(t)return Number(t.started);
      }
    }finally{db.close();}
  }catch{/* Without a paired hook the measurement stays unknown. */}
}

// Only a short-lived digest prevents a second Stop from counting the same
// response. No session path, transcript, model message or raw ID is stored.
export function captureUsage(state:string,client:string,payload:Record<string,unknown>){
  if(!isUsageClient(client))return;
  try{
    const records=readSessionUsage(client,payload);
    const session=client==='antigravity'?payload.conversationId:payload.session_id;
    if(!records.length||typeof session!=='string'||!session)return;
    const db=new DatabaseSync(join(state,'token-usage.db'));
    try{
      db.exec(`PRAGMA busy_timeout=150;
        CREATE TABLE IF NOT EXISTS response_seen(digest BLOB PRIMARY KEY,day TEXT);
        CREATE TABLE IF NOT EXISTS response_totals(day TEXT,client TEXT,calls INTEGER,input INTEGER,output INTEGER,
          cached INTEGER,cacheWrite INTEGER,PRIMARY KEY(day,client));
        BEGIN IMMEDIATE`);
      const day=localDate();
      const cutoff=new Date();cutoff.setDate(cutoff.getDate()-90);
      db.prepare('DELETE FROM response_seen WHERE day<?').run(localDate(cutoff));
      const once=db.prepare('INSERT OR IGNORE INTO response_seen VALUES(?,?)');
      const add=db.prepare(`INSERT INTO response_totals VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(day,client) DO UPDATE SET calls=calls+excluded.calls,input=input+excluded.input,
          output=output+excluded.output,cached=cached+excluded.cached,cacheWrite=cacheWrite+excluded.cacheWrite`);
      for(const r of records){
        if(!r.id||r.calls<1||![r.calls,r.input,r.output,r.cached??0,r.cacheWrite??0].every(n=>Number.isSafeInteger(n)&&n>=0))continue;
        const digest=createHash('sha256').update(JSON.stringify([client,session,r.id])).digest();
        if(once.run(digest,day).changes)add.run(day,client,r.calls,r.input,r.output,r.cached,r.cacheWrite);
      }
      db.exec('COMMIT');
    }finally{db.close();}
  }catch{/* Usage data must never affect progress capture. */}
}

type ModelCount={calls:number;input:number;output:number;cached:number|null;cacheWrite:number|null};
type Traffic={mcp:number;sent:number;received:number;saved:number;duplicates:number};

// Aggregate independently from daily_usage. Older records have no client key
// and must remain in the global view only.
export function clientUsage(state:string,from:string){
  const clients=usageClients.map(client=>({client,model:null as ModelCount|null,traffic:null as Traffic|null}));
  const file=join(state,'token-usage.db');
  if(!existsSync(file))return {clients,unavailable:false};
  try{
    const db=new DatabaseSync(file,{readOnly:true});
    try{
      db.exec('BEGIN');
      const table=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?");
      const end=localDate();
      if(table.get('response_totals')){
        const q=db.prepare(`SELECT SUM(calls) AS calls,SUM(input) AS input,SUM(output) AS output,
          CASE WHEN COUNT(*)=COUNT(cached) THEN SUM(cached) END AS cached,
          CASE WHEN COUNT(*)=COUNT(cacheWrite) THEN SUM(cacheWrite) END AS cacheWrite
          FROM response_totals WHERE client=? AND day BETWEEN ? AND ? GROUP BY client`);
        for(const row of clients)row.model=(q.get(row.client,from,end) as ModelCount|undefined)??null;
      }
      if(table.get('client_traffic')){
        const q=db.prepare(`SELECT SUM(mcp) AS mcp,SUM(sent) AS sent,SUM(received) AS received,
          SUM(saved) AS saved,SUM(duplicates) AS duplicates FROM client_traffic
          WHERE client=? AND day BETWEEN ? AND ? GROUP BY client`);
        for(const row of clients)row.traffic=(q.get(row.client,from,end) as Traffic|undefined)??null;
      }
      return {clients,unavailable:false};
    }finally{db.close();}
  }catch{return {clients,unavailable:true};}
}
