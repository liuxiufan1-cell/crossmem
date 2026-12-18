import {existsSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import type {CrossmemConfig} from '../config/schema.js';
import {indexDbPath,type SearchHit as Hit} from '../storage/index-db.js';
import {collapseHits} from '../storage/identity.js';
import {parseMarkdownNote} from '../storage/vault.js';
import {activePolicy} from './component.js';
import type {Source} from './local-semantic.js';
import {wantsHistory,type Policy} from './retrieval-policy.js';

export type {Hit};

export function semanticHit(note:Source,score:number,maxChars:number):Hit {
  return {title:note.title,relPath:note.id,summary:note.body.slice(0,maxChars),
    sourceType:note.sourceType??'note',evidenceStatus:note.status==='verified'?'verified':'unverified',score};
}

// Only group known CrossMem task outcomes. Equal titles in unrelated projects are independent.
const outcomeIdentity=({relPath}:Pick<Hit,'relPath'>,config?:CrossmemConfig)=>{
  const match=relPath.match(/\/任务成果\/(?:阶段\/)?([\w-]+?)(?:-r(\d+))?\.md$/);
  return config && match && relPath.slice(0,match.index)!==config.layout.notes ? null : match;
};

// Only the first completion has an unnumbered path. A reopened card may have
// newer stages and numbered completions, so consult its original front matter.
function firstRevision(config:CrossmemConfig,hit:Hit,card:string){
  try{
    const path=join(config.vaultDir,hit.relPath);
    if(statSync(path).size>512*1024)return Infinity;
    const {meta}=parseMarkdownNote(readFileSync(path,'utf8'),hit.relPath);
    const revision=Number(meta.task_revision);
    if(meta.task_card===card && Number.isSafeInteger(revision) && revision>=0)return revision;
  }catch{ /* Legacy notes and index-only snapshots follow the original final-first rule. */ }
  return Infinity;
}

// The most relevant stage may be the only version whose summary matched.
// Resolve its siblings by the immutable task card ID, never by a similar title.
export function withRelatedVersions(config:CrossmemConfig,hits:Hit[],query:string,policy:Policy,maxChars:number,automatic=false){
  const matches=new Map<string,Hit>();
  for(const hit of automatic?hits:hits.filter(h=>outcomeIdentity(h)).slice(0,policy.evidence)){
    const id=outcomeIdentity(hit,automatic?config:undefined)?.[1];
    if(id&&!matches.has(id))matches.set(id,hit);
  }
  if(!matches.size||!existsSync(indexDbPath(config)))return hits;
  const db=new DatabaseSync(indexDbPath(config),{readOnly:true});
  try{
    const related=[...hits],seen=new Set(hits.map(h=>h.relPath));
    const requested=query.match(/\br(\d+)\b/i)?.[1];
    const previous=wantsHistory(query);
    const root=config.layout.notes+'/任务成果/';
    const find=db.prepare(`SELECT title,rel_path,summary,evidence_status,source_type FROM docs
      WHERE evidence_status<>'archived' AND (rel_path=? OR rel_path=? OR rel_path GLOB ?)
      ORDER BY rel_path=? DESC, rel_path=? DESC,CAST(substr(rel_path,?) AS INTEGER) DESC LIMIT ?`);
    const count=(previous?policy.lookback+1:1)+(automatic?1:0);
    for(const [id,match] of matches){
      const final=root+id+'.md', prefixes=[root+'阶段/'+id+'-r'];
      if(automatic)prefixes.push(root+id+'-r');
      for(const prefix of prefixes){
        const exact=requested?prefix+requested+'.md':final;
        for(const r of find.all(exact,final,prefix+'[0-9]*.md',exact,final,[...prefix].length+1,count)){
          const relPath=String(r.rel_path);
          if(seen.has(relPath) || (automatic && outcomeIdentity({relPath},config)?.[1]!==id))continue;
          related.push({title:String(r.title),relPath,summary:String(r.summary).slice(0,maxChars),
            evidenceStatus:r.evidence_status==='verified'?'verified':'unverified',sourceType:String(r.source_type),score:match.score});
          seen.add(relPath);
        }
      }
    }
    return related;
  }finally{db.close();}
}
export function selectVersions(hits:Hit[],query:string,policy:Policy,limit:number,config?:CrossmemConfig){
  const versions=new Map<string,{hit:Hit;revision:number}[]>();
  for(const hit of hits){
    const match=outcomeIdentity(hit,config);
    if(!match)continue;
    const group=versions.get(match[1])??[];
    group.push({hit,revision:match[2]?Number(match[2]):config?firstRevision(config,hit,match[1]):Infinity});
    versions.set(match[1],group);
  }
  const ordered:Hit[]=[],previous:Hit[]=[];
  const requested=query.match(/\br(\d+)\b/i);
  for(const hit of hits){
    const id=outcomeIdentity(hit,config)?.[1];
    if(!id){ordered.push(hit);continue;}
    const group=versions.get(id);
    if(!group)continue;
    versions.delete(id);
    group.sort((a,b)=>b.revision-a.revision);
    const preferred=(requested&&group.find(x=>x.revision===Number(requested[1])))||group[0];
    ordered.push(preferred.hit);
    if(wantsHistory(query))previous.push(...group.filter(x=>x!==preferred).slice(0,policy.lookback).map(x=>x.hit));
  }
  if(previous.length)ordered.splice(1,0,...previous.slice(0,Math.max(0,limit-1)));
  return ordered.slice(0,limit);
}

export function outcomeVersions(config:CrossmemConfig,hits:Hit[],query:string,limit:number):Hit[]{
  if(!hits.length||limit<=0)return [];
  const policy=activePolicy(config);
  const active=hits.filter(hit=>hit.evidenceStatus!=='archived');
  let linked=active;
  try{linked=withRelatedVersions(config,active,query,policy,config.search.maxCharsPerItem,true);}
  catch{ /* Keep the ranked results when the local index is unavailable. */ }
  return selectVersions(collapseHits(config,linked),query,policy,limit,config);
}
