import {existsSync} from 'node:fs';
import {basename,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import type {CrossmemConfig} from '../config/schema.js';
import {outcomePath} from '../handoff/outcome.js';
import {preview,taskStage} from '../handoff/task-cards.js';
import {taskSummary} from '../handoff/task-context.js';
import {redactCredentials} from '../memory/store.js';

let encoder:Promise<import('js-tiktoken').Tiktoken>|undefined;
const tokenizer=()=>encoder??=import('js-tiktoken').then(m=>m.getEncoding('o200k_base'));
const dateKey=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');

export async function dashboard(config:CrossmemConfig,days:number,project:string){
  if(![7,30,90].includes(days))throw new Error('Unknown range');
  const dates=new Map<string,number>();
  for(let i=days-1;i>=0;i--){
    const d=new Date();d.setDate(d.getDate()-i);dates.set(dateKey(d),0);
  }
  const projects=new Set<string>(),clients=new Map<string,number>();
  const cards:{source:number;title:string;project:string;cwd:string;updated:string;revision:number;
    pending:string;stage:string;notes:number;full:number;compact:number;gaps:number}[]=[];
  const file=join(config.stateDir,'session-memories.db');
  const result=()=>({days,projects:[...projects],cards,clients:[...clients],daily:[...dates]});
  if(!existsSync(file))return result();
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_origins'").get())return result();
    const enc=await tokenizer();
    const tokens=(v:unknown)=>enc.encode(JSON.stringify(v),[],[]).length;
    db.exec('BEGIN');
    const revisions=db.prepare('SELECT revision,client,updated,evidence,pending FROM task_events WHERE source=? ORDER BY revision');
    for(const row of db.prepare('SELECT * FROM task_origins ORDER BY updated DESC,source DESC').iterate()){
      const cwd=String(row.cwd),source=Number(row.source);
      projects.add(cwd);
      if(project&&cwd!==project)continue;
      const events=revisions.all(source);
      if(!events.some(e=>e.revision===row.revision))events.push({
        revision:row.revision,client:row.origin,updated:row.updated,evidence:row.evidence,pending:row.pending
      });
      let notes=0;
      for(const event of events){
        const day=dateKey(new Date(String(event.updated)));
        if(dates.has(day)){
          dates.set(day,dates.get(day)!+1);
          const who=String(event.client);clients.set(who,(clients.get(who)??0)+1);
        }
        const path=outcomePath(config,String(row.card??'local-'+source),event.pending?Number(event.revision):undefined);
        if(existsSync(join(config.vaultDir,path)))notes++;
      }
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
