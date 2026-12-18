import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {localDate,isUsageClient} from './client-usage.js';
import {textResult} from '../mcp/helpers.js';

let encoder:Promise<import('js-tiktoken').Tiktoken>|undefined;
export const tokenizer=()=>encoder??=import('js-tiktoken').then(m=>m.getEncoding('o200k_base'));

type HookKind='start'|'prompt';
type UsageKind=HookKind|'query'|'record'|'write';
type Reason='safety'|'identity'|'tokenizer';
const usageFile=(state:string)=>join(state,'token-usage.db');


// Global wire estimates include the writing tools below. Never add task_usage
// (the legacy project-filtered receipt comparison) to this independent series.
function record(state:string,kind:UsageKind,sent:number,received:number,saved=0,duplicates=0,reason?:Reason,client=''){
  if(![sent,received,saved,duplicates].every(n=>Number.isSafeInteger(n)&&n>=0))return;
  try{
    const db=new DatabaseSync(usageFile(state));
    try{
      db.exec(`PRAGMA busy_timeout=100;
        CREATE TABLE IF NOT EXISTS daily_usage(
          date TEXT, kind TEXT CHECK(kind IN ('start','prompt','query','record','write')),
          calls INTEGER, sent INTEGER, received INTEGER, saved INTEGER, duplicates INTEGER,
          safety INTEGER, identity INTEGER, tokenizer INTEGER, PRIMARY KEY(date,kind));
        CREATE TABLE IF NOT EXISTS client_traffic(day TEXT,client TEXT,mcp INTEGER,sent INTEGER,received INTEGER,
          saved INTEGER,duplicates INTEGER,PRIMARY KEY(day,client));
        BEGIN IMMEDIATE`);
      const day=localDate();
      db.prepare(`INSERT INTO daily_usage VALUES(?,?,1,?,?,?,?,?,?,?)
        ON CONFLICT(date,kind) DO UPDATE SET calls=calls+1,sent=sent+excluded.sent,
          received=received+excluded.received,saved=saved+excluded.saved,duplicates=duplicates+excluded.duplicates,
          safety=safety+excluded.safety,identity=identity+excluded.identity,tokenizer=tokenizer+excluded.tokenizer`)
        .run(day,kind,sent,received,saved,duplicates,Number(reason==='safety'),Number(reason==='identity'),Number(reason==='tokenizer'));
      if(isUsageClient(client)){
        db.prepare(`INSERT INTO client_traffic VALUES(?,?,?,?,?,?,?)
          ON CONFLICT(day,client) DO UPDATE SET mcp=mcp+excluded.mcp,sent=sent+excluded.sent,
            received=received+excluded.received,saved=saved+excluded.saved,duplicates=duplicates+excluded.duplicates`)
          .run(day,client,Number(kind!=='start'&&kind!=='prompt'),sent,received,saved,duplicates);
      }
      db.exec('COMMIT');
    }finally{db.close();}
  }catch{/* Accounting must not change a read or the outcome of a completed write. */}
}

export function recordHookUsage(state:string,kind:HookKind,received:number,saved:number,duplicates:number,reason?:Reason,client?:string):void{
  record(state,kind,0,received,saved,duplicates,reason,client);
}

export function recordToolUsage(state:string,kind:Exclude<UsageKind,HookKind>,sent:number,received:number,client?:string){
  record(state,kind,sent,received,0,0,undefined,client);
}

export function tokenUsage(state:string,from:string){
  const file=usageFile(state);
  const daily:{date:string;kind:UsageKind;calls:number;sent:number;received:number;saved:number;
    duplicates:number;safety:number;identity:number;tokenizer:number}[]=[];
  if(existsSync(file)){
    try{
      const db=new DatabaseSync(file,{readOnly:true});
      try{
        daily.push(...db.prepare(`SELECT date,kind,calls,sent,received,saved,duplicates,safety,identity,tokenizer
          FROM daily_usage WHERE date BETWEEN ? AND ? ORDER BY date,kind`).all(from,localDate()) as typeof daily);
      }finally{db.close();}
    }catch{/* Legacy task accounting remains available without global measurements. */}
  }
  return {scope:'global',encoding:'o200k_base',daily};
}

// Only numeric measurements and their task reference are persisted. A failed measurement must never invalidate a receipt.
function append(state:string,source:number,kind:string,sent:number,received:number,saved:number){
  const db=new DatabaseSync(join(state,'session-memories.db'));
  try{
    db.exec('PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS task_usage('+
      'source INTEGER NOT NULL, time INTEGER NOT NULL, kind TEXT NOT NULL, sent INTEGER NOT NULL,'+
      'received INTEGER NOT NULL, saved INTEGER NOT NULL)');
    db.prepare('INSERT INTO task_usage VALUES(?,?,?,?,?,?)').run(source,Date.now(),kind,sent,received,saved);
  }finally{db.close();}
}

export function localReceipt(state:string,source:number){
  try{append(state,source,'local',0,0,0);}catch{/* non-critical accounting */}
}

export async function agentReceipt(state:string,source:number,args:unknown,full:unknown,compact?:unknown){
  const original=JSON.stringify(full,null,2);
  const body=compact===undefined?original:JSON.stringify(compact);
  try{
    const enc=await tokenizer();
    const count=(s:string)=>enc.encode(s,[],[]).length;
    const received=count(body);
    append(state,source,'agent',count(JSON.stringify(args)),received,Math.max(0,count(original)-received));
  }catch{/* The task is already durable. */}
  return textResult(body);
}
