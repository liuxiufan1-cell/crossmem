import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Source } from './local-semantic.js';
import type { Inspection } from './retrieval-policy.js';

// Consult only shortlisted records. Previous work can support a review, not replace the current state.
export function evidenceReader(state:string,terms:string[],trace:Inspection) {
  const dbs=new Map<string,DatabaseSync>();
  function open(name:string) {
    if(!dbs.has(name)){
      const file=join(state,name);
      if(!existsSync(file))return;
      dbs.set(name,new DatabaseSync(file,{readOnly:true}));
    }
    return dbs.get(name);
  }
  const useful=terms.filter(t=>t.length>=3 || /[\u3040-\u9fff]/.test(t));
  return {
    close(){for(const db of dbs.values())db.close();},
    compare(r:Source,depth:number) {
      if(!depth||!useful.length)return 0;
      const present=(r.title+' '+r.body).toLowerCase();
      const missing=useful.filter(t=>!present.includes(t));
      if(!missing.length)return 0;
      let extra='';
      if(r.kind==='memory'){
        const db=open('session-memories.db');
        if(!db?.prepare("SELECT 1 FROM sqlite_master WHERE name='task_events'").get())return 0;
        const events=db.prepare(`SELECT evidence FROM task_events
          WHERE source=? ORDER BY revision DESC LIMIT ? OFFSET 1`).all(Number(r.id),depth);
        trace.history+=events.length;
        extra=events.map(e=>String(e.evidence)).join('\n');
      }else{
        const db=open('kb-index.db');
        if(!db)return 0;
        const rows=db.prepare(`SELECT body FROM docs WHERE rel_path=? AND title=?
          AND evidence_status<>'archived' LIMIT 1`).get(r.id,r.title);
        extra=String(rows?.body??'');
        trace.documents+=Number(Boolean(rows));
      }
      const lower=extra.toLowerCase();
      const hits=missing.filter(t=>lower.includes(t));
      if(!hits.length)return 0;
      if(r.kind==='note'){
        const pos=lower.indexOf(hits[0]);
        const start=Math.max(0,pos-65);
        r.body=(start?'…':'')+extra.slice(start,start+240)+(start+240<extra.length?'…':'');
      }
      return Math.min(.12,hits.length*.045);
    }
  };
}
