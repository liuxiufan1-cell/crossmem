import {existsSync} from 'node:fs';
import {basename,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import type {CrossmemConfig} from '../config/schema.js';
import {matchingTasks,preview} from '../handoff/task-cards.js';
import {taskReference} from '../handoff/task-match.js';
import {redactCredentials,searchSessionMemories} from '../memory/store.js';
import {defaultSnapshotPath,readSnapshotTurns} from '../storage/snapshot.js';
import {indexDbPath,searchLocalHistory,searchLocalKnowledge} from '../storage/index-db.js';
import {listVaultNotes,readVaultNote} from '../storage/vault.js';
import {extractTerms,QUERY_STOPWORDS,GENERIC_NOISE_TERMS,STOP_CHITCHAT} from './ranker.js';
import {activePolicy} from './component.js';

const clean=(s:unknown)=>redactCredentials(String(s??'')).trim();
function termsFor(queries:string[]){
  const words=queries.flatMap(q=>[
    ...extractTerms(q),...(q.toLowerCase().match(/[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}_-]{2,}/gu)??[])
  ]);
  return [...new Set(words)].filter(w=>!QUERY_STOPWORDS.has(w)&&!GENERIC_NOISE_TERMS.has(w)&&
    !STOP_CHITCHAT.has(w)&&!/^(?:continue|resume|check|test|again|review|上次|之前|继续|任务|记录|检查|测试|接续|进行|项目|前回|再開|続き)$/.test(w))
    .slice(0,40);
}
function match(value:string,terms:string[]){
  const text=value.toLowerCase();
  const hits=terms.filter(t=>text.includes(t));
  const strongest=hits.sort((a,b)=>b.length-a.length)[0];
  const offset=strongest?Math.max(0,text.indexOf(strongest)-45):0;
  return {score:hits.reduce((v,t)=>v+Math.min(t.length,12),0),offset,
    excerpt:preview(value.slice(offset,offset+150),150)};
}

export type TaskLead={
  source:number; revision:number; project:string; title:string; pending:string;
  match?:{revision:number;field:'evidence'|'pending';offset:number;excerpt:string};
};

// Rewrites are search terms only. Scope, identity and eligibility always use the original request.
export function recoverTasks(config:CrossmemConfig,query:string,variants:string[]=[],seeds:number[]=[],limit=3,offset=0):TaskLead[]{
  const {allowed}=matchingTasks(config.stateDir,query);
  if(!allowed.size)return [];
  const exact=taskReference(query).present;
  const terms=termsFor(recoveryQueries(query,variants));
  if(!terms.length&&!exact&&!seeds.length)return [];
  const db=new DatabaseSync(join(config.stateDir,'session-memories.db'),{readOnly:true});
  try {
    db.exec('BEGIN');
    const current=db.prepare("SELECT * FROM task_origins WHERE source=? AND pending<>''");
    const past=db.prepare('SELECT revision,evidence,pending FROM task_events WHERE source=? AND revision<? ORDER BY revision DESC');
    const results:{score:number;lead:TaskLead}[]=[];
    for(const id of allowed){
      const row=current.get(id);
      if(!row)continue;
      const title=clean(row.title);
      const lead:TaskLead={source:id,revision:Number(row.revision),title:preview(title,90),
        project:preview(clean(basename(String(row.cwd))),70),pending:preview(clean(row.pending),110)};
      let best=0;
      function consider(event:Record<string,unknown>){
        for(const field of ['evidence','pending'] as const){
          const hit=match(clean(event[field]),terms);
          if(hit.score>best){
            best=hit.score;
            lead.match={revision:Number(event.revision),field,offset:hit.offset,excerpt:hit.excerpt};
          }
        }
      }
      consider(row);
      for(const event of past.iterate(id,lead.revision))consider(event);
      const evidenceScore=match(title,terms).score*2+best;
      // A seed is a tie breaker, never stronger than an actual term match.
      if(evidenceScore||exact||seeds.includes(id)){
        const score=evidenceScore+(seeds.includes(id)?.25:0);
        results.push({score,lead});
      }
    }
    const sorted=results.sort((a,b)=>b.score-a.score||a.lead.source-b.lead.source);
    // With a rewritten query, do not echo unrelated old suggestions if nothing corroborates them.
    return sorted.filter(x=>!variants.length||exact||x.score>=1).slice(offset,offset+limit).map(x=>x.lead);
  }finally{db.close();}
}

export function recoveryQueries(query:string,variants:string[]){
  return [...new Set([query,...variants].map(q=>clean(q).normalize('NFKC')).filter(q=>q.length>=2&&q!=='[已脱敏]'))].slice(0,4);
}

// This path is used only on demand, without model inference, cloud access or index rebuilding.
export async function recoverKnowledge(config:CrossmemConfig,query:string,variants:string[]){
  const queries=recoveryQueries(query,variants);
  const terms=termsFor(queries);
  const notes=new Map<string,{path:string;status:string;title:string;excerpt:string;score:number}>();
  const memories=new Map<number,{id:number;title:string;summary:string}>();
  const history=new Map<string,{id:string;title:string;excerpt:string}>();
  const unavailable=new Set<string>();
  const indexed=existsSync(indexDbPath(config));
  const limit=activePolicy(config).review;
  if(!terms.length)return {notes:[],memories:[],history:[]};
  for(const q of queries){
    if(indexed){
      try{
        for(const h of searchLocalKnowledge(config,q,{allowShortQuery:true,limit:6,maxChars:160})){
          if(!notes.has(h.relPath)||notes.get(h.relPath)!.score<h.score)
            notes.set(h.relPath,{path:h.relPath,status:h.evidenceStatus,title:preview(clean(h.title),90),excerpt:preview(clean(h.summary),150),score:h.score});
        }
      }catch{unavailable.add('note_index');}
      try{
        for(const h of searchLocalHistory(config,q,2,200)){
          if(!history.has(h.id))history.set(h.id,{id:h.id,title:preview(clean(h.convTitle),75),
            excerpt:match(clean(h.question+' '+h.answer),terms).excerpt});
        }
      }catch{unavailable.add('history_index');}
    }else unavailable.add('note_index');
    try{
      for(const h of searchSessionMemories(config.stateDir,q,{limit:3})){
        if(!memories.has(h.id))memories.set(h.id,{id:h.id,title:preview(clean(h.title),75),summary:preview(clean(h.summary),150)});
      }
    }catch{unavailable.add('memories');}
  }
  if(!history.size && terms.length){
    try {
      const source=defaultSnapshotPath(config.stateDir);
      if(!existsSync(source)){
        if(!indexed||unavailable.has('history_index'))unavailable.add('history_snapshot');
      }
      else{
        const best=readSnapshotTurns(source).map(t=>({t,hit:match(clean(t.question+' '+t.answer),terms)}))
          .filter(x=>x.hit.score>0).sort((a,b)=>b.hit.score-a.hit.score).slice(0,2);
        for(const {t,hit} of best)history.set(t.id,{id:t.id,title:preview(clean(t.convTitle),75),excerpt:hit.excerpt});
      }
    }catch{unavailable.add('history_snapshot');}
  }
  // When the derived index is missing or misses, look for local originals. Never traverse links.
  if(!notes.size&&terms.length){
    try{
      if(!existsSync(config.vaultDir))unavailable.add('vault');
      const files=await listVaultNotes(config,'',Number.MAX_SAFE_INTEGER);
      for(const file of files){
        if(file.size>512*1024){unavailable.add('oversize_notes');continue;}
        try{
          const note=await readVaultNote(config,file.path);
          if(note.evidenceStatus==='archived')continue;
          const hit=match(clean(note.doc.content),terms);
          const score=match(clean(note.doc.title),terms).score*2+hit.score;
          if(score)notes.set(file.path,{path:file.path,title:preview(clean(note.doc.title),90),status:note.evidenceStatus,
            excerpt:hit.excerpt,score});
        }catch{unavailable.add('unreadable_notes');}
      }
    }catch{unavailable.add('vault');}
  }
  const items=[...notes.values()].sort((a,b)=>b.score-a.score).slice(0,limit).map(({score,...rest})=>rest);
  return {notes:items,memories:[...memories.values()].slice(0,2),history:[...history.values()].slice(0,2),
    ...(unavailable.size?{unavailable:[...unavailable]}:{})};
}

export function historyPage(config:CrossmemConfig,id:string,field:'question'|'answer',offset:number,limit:number){
  const file=indexDbPath(config);
  if(existsSync(file)){
    let db:DatabaseSync|undefined;
    try{
      db=new DatabaseSync(file,{readOnly:true});
      const row=db.prepare('SELECT question,answer FROM conv_turns WHERE id=?').get(id);
      if(row)return slice(clean(row[field]));
    }catch{ /* The original local snapshot can outlive its index. */ }
    finally{db?.close();}
  }
  const turn=readSnapshotTurns(defaultSnapshotPath(config.stateDir)).find(t=>t.id===id);
  return turn?slice(clean(turn[field])):null;

  function slice(text:string) {
    return {id,field,offset,content:text.slice(offset,offset+limit),
      nextOffset:offset+limit<text.length?offset+limit:null};
  }
}
