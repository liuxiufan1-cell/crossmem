import {existsSync} from 'node:fs';
import {basename,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import type {CrossmemConfig} from '../config/schema.js';
import {revisionPath} from '../handoff/outcome.js';
import {preview,taskStage,type Stage} from '../handoff/task-cards.js';
import {taskSummary} from '../handoff/task-context.js';
import {redactCredentials} from '../memory/store.js';

import {usageSample} from './usage-sample.js';
import {clientUsage} from '../handoff/client-usage.js';
import {tokenizer,tokenUsage} from '../handoff/usage.js';
const dateKey=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');

export async function dashboard(config:CrossmemConfig,days:number,project:string){
  if(![7,30,90].includes(days))throw new Error('Unknown range');
  const dates=new Map<string,number>();
  for(let i=days-1;i>=0;i--){
    const d=new Date();d.setDate(d.getDate()-i);dates.set(dateKey(d),0);
  }
  const usage=Array.from(dates.keys(),date=>({date,agent:0,local:0,sent:0,received:0,saved:0,history:0}));
  const daysByDate=new Map(usage.map(day=>[day.date,day]));
  const projects=new Set<string>(),clients=new Map<string,number>();
  const cards:{source:number;title:string;project:string;cwd:string;updated:string;revision:number;
    pending:string;stage:Stage;notes:number;full:number;compact:number;gaps:number}[]=[];
  const file=join(config.stateDir,'session-memories.db');
  const result=()=>({days,usage,observed:clientUsage(config.stateDir,usage[0].date),sample:usageSample(config),tokenUsage:tokenUsage(config.stateDir,usage[0].date),
    projects:[...projects],cards,clients:[...clients],daily:[...dates]});
  if(!existsSync(file))return result();
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_origins'").get())return result();
    const enc=await tokenizer();
    const tokens=(v:unknown)=>enc.encode(JSON.stringify(v),[],[]).length;
    db.exec('BEGIN');
    if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_usage'").get()){
      const from=new Date();from.setHours(0,0,0,0);from.setDate(from.getDate()-days+1);
      for(const r of db.prepare(`SELECT u.* FROM task_usage u JOIN task_origins o ON o.source=u.source
          WHERE u.time>=? AND (?='' OR o.cwd=?)`).iterate(from.getTime(),project,project)){
        const day=daysByDate.get(dateKey(new Date(Number(r.time))));
        if(!day)continue;
        if(r.kind==='local')day.local++;else day.agent++;
        day.sent+=Number(r.sent);day.received+=Number(r.received);day.saved+=Number(r.saved);
      }
    }
    const revisions=db.prepare('SELECT revision,client,updated,evidence,pending FROM task_events WHERE source=? ORDER BY revision');
    for(const row of db.prepare('SELECT * FROM task_origins ORDER BY updated DESC,source DESC').iterate()){
      const cwd=String(row.cwd),source=Number(row.source);
      projects.add(cwd);
      if(project&&cwd!==project)continue;
      const events=revisions.all(source);
      if(!events.some(e=>e.revision===row.revision))events.push({
        revision:row.revision,client:row.origin,updated:row.updated,evidence:row.evidence,pending:row.pending
      });
      let notes=0,closed=false;
      // Once per active day and card: history that could be omitted at the final update.
      let prior=0;
      const byDay=new Map<string,number>();
      for(const event of events){
        const day=dateKey(new Date(String(event.updated)));
        if(dates.has(day)){
          byDay.set(day,prior);
          dates.set(day,dates.get(day)!+1);
          const who=String(event.client);clients.set(who,(clients.get(who)??0)+1);
        }
        prior+=tokens(event);
        const path=revisionPath(config,String(row.card??'local-'+source),{pending:event.pending,revision:event.revision,reclosed:!event.pending&&closed});
        if(!event.pending)closed=true;
        if(existsSync(join(config.vaultDir,path)))notes++;
      }
      for(const [date,amount] of byDay)daysByDate.get(date)!.history+=amount;
      // Compare a single current task response with the same response plus earlier revisions.
      // Only stored evidence is counted. Never extrapolate missing events or charge this as usage.
      const compact=taskSummary(row);
      const past=events.filter(e=>e.revision!==row.revision);
      const full={...compact,title:row.title,evidence:row.evidence,pending:row.pending,...(past.length?{history:past}:{})};
      cards.push({source,title:preview(redactCredentials(String(row.title)),140),project:basename(cwd),cwd,
        updated:String(row.updated),revision:Number(row.revision),pending:preview(redactCredentials(String(row.pending||row.evidence)),150),
        stage:taskStage(String(row.pending),String(row.updated)),notes,full:tokens({task:full}),compact:tokens({task:compact}),
        gaps:Math.max(0,Number(row.revision)+1-events.length)});
    }
    return result();
  }finally{db.close();}
}
