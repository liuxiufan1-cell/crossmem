import {existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import { splitQuery, wantsHistory, type Policy, type RecallDetails } from '../../search/retrieval-policy.js';
import {activeModel,activePolicy} from '../../search/component.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { CrossmemConfig } from '../../config/schema.js';
import type { CloudSyncAdapter } from '../../storage/cloud.js';
import { indexDbPath,searchLocalHistory,searchLocalKnowledge } from '../../storage/index-db.js';
import { LEGACY_SOURCES, searchLegacyHistory } from '../../storage/legacy-history.js';
import { errorResult, READ_ONLY_ANNOTATIONS, textResult } from '../helpers.js';

type Hit=ReturnType<typeof searchLocalKnowledge>[number];
export function mergeKnowledge(query:string,lexical:Hit[],semantic:Hit[],limit:number) {
  const combined=new Map<string,{hit:Hit;weight:number}>();
  for(const list of [lexical,semantic])list.forEach((hit,i)=>{
    const key=JSON.stringify([hit.relPath,hit.title]);
    const entry=combined.get(key)??{hit,weight:0};
    entry.weight+=(list===semantic?1.15:1)/(3+i);
    combined.set(key,entry);
  });
  for(const entry of combined.values()){
    if(entry.hit.evidenceStatus==='verified')entry.weight+=.5;
    if(entry.hit.title.length>1&&query.toLowerCase().includes(entry.hit.title.toLowerCase()))entry.weight+=1;
  }
  return [...combined.values()].sort((a,b)=>b.weight-a.weight).slice(0,limit).map(x=>x.hit);
}

// Only group known CrossMem task outcomes. Equal titles in unrelated projects are independent.
const outcomeIdentity=(hit:Hit)=>hit.relPath.match(/\/任务成果\/(?:阶段\/)?([\w-]+?)(?:-r(\d+))?\.md$/);

// The most relevant stage may be the only version whose summary matched.
// Resolve its siblings by the immutable task card ID, never by a similar title.
function withRelatedVersions(config:CrossmemConfig,hits:Hit[],query:string,policy:Policy,maxChars:number){
  const matches=hits.filter(outcomeIdentity).slice(0,policy.evidence);
  if(!matches.length||!existsSync(indexDbPath(config)))return hits;
  const db=new DatabaseSync(indexDbPath(config),{readOnly:true});
  try{
    const related=[...hits],seen=new Set(hits.map(h=>h.relPath));
    const requested=query.match(/\br(\d+)\b/i)?.[1];
    const previous=wantsHistory(query);
    const root=config.layout.notes+'/任务成果/';
    const find=db.prepare(`SELECT title,rel_path,summary,evidence_status,source_type FROM docs
      WHERE evidence_status<>'archived' AND (rel_path=? OR rel_path=? OR rel_path GLOB ?)
      ORDER BY rel_path=? DESC, rel_path=? DESC,CAST(substr(rel_path,?) AS INTEGER) DESC LIMIT ?`);
    for(const match of matches){
      const id=outcomeIdentity(match)![1];
      const final=root+id+'.md', prefix=root+'阶段/'+id+'-r';
      const exact=requested?prefix+requested+'.md':final;
      for(const r of find.all(exact,final,prefix+'[0-9]*.md',exact,final,[...prefix].length+1,previous?policy.lookback+1:1)){
        const relPath=String(r.rel_path);
        if(seen.has(relPath))continue;
        related.push({title:String(r.title),relPath,summary:String(r.summary).slice(0,maxChars),
          evidenceStatus:r.evidence_status==='verified'?'verified':'unverified',sourceType:String(r.source_type),score:match.score});
        seen.add(relPath);
      }
    }
    return related;
  }finally{db.close();}
}
export function selectVersions(hits:Hit[],query:string,policy:Policy,limit:number){
  const versions=new Map<string,{hit:Hit;revision:number}[]>();
  for(const hit of hits){
    const match=outcomeIdentity(hit);
    if(!match)continue;
    const group=versions.get(match[1])??[];
    group.push({hit,revision:match[2]?Number(match[2]):Infinity});
    versions.set(match[1],group);
  }
  const ordered:Hit[]=[],previous:Hit[]=[];
  const requested=query.match(/\br(\d+)\b/i);
  for(const hit of hits){
    const id=outcomeIdentity(hit)?.[1];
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

export function registerSearchTools(
  server: McpServer,
  config: CrossmemConfig,
  cloud: CloudSyncAdapter
): void {
  server.registerTool(
    'search_knowledge',
    {
      description: 'Search local FTS5 + synonym-expanded knowledge cards (verified > handbook > unverified). Falls back to cloud if enabled.',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        query: z.string().min(1).describe('Search query'),
        limit: z.number().int().min(1).max(30).optional().describe('Max results. Default follows the local retrieval tier and config cap.'),
        max_chars: z.number().int().min(100).max(2000).optional().describe('Max excerpt chars per item'),
        include_cloud: z.boolean().optional().describe('Also query cloud adapter if enabled'),
      },
    },
    async ({ query, limit, max_chars, include_cloud = false }) => {
      try {
        const policy=activePolicy(config);
        const maxChars=max_chars??config.search.maxCharsPerItem;
        const output=limit??Math.min(config.search.defaultLimit,policy.evidence);
        let indexError=false;
        const lookup=(q:string,size:number)=>{
          try{return searchLocalKnowledge(config,q,{limit:size,maxChars,allowShortQuery:true});}
          catch{indexError=true;return [];}
        };
        let lexical=lookup(query,Math.max(output,policy.initial));
        const semantic:Hit[]=[];
        const details:RecallDetails={};
        if(activeModel(config)){
          try {
            const {semanticRecall}=await import('../../search/local-semantic.js');
            await semanticRecall(config,query,undefined,(note,score)=>{
              semantic.push({title:note.title,relPath:note.id,summary:note.body.slice(0,maxChars),
                sourceType:note.sourceType??'note',evidenceStatus:note.status==='verified'?'verified':'unverified',score});
            },'notes',details);
          }catch{details.degraded=true;}
        }
        const clauses=splitQuery(query,policy.clauses);
        const expand=details.inspection?.expanded || wantsHistory(query) || clauses.length>1 ||
          (semantic.length+lexical.length<output);
        const budget=Math.max(output,expand?policy.expanded:policy.initial);
        if(expand){
          lexical=lookup(query,budget);
          if(clauses.length>1)for(const part of clauses){
            const hit=lookup(part,1)[0];
            if(hit&&!lexical.some(x=>x.title===hit.title&&x.relPath===hit.relPath))lexical.push(hit);
          }
        }
        const merged=mergeKnowledge(query,lexical,semantic,budget);
        let linked=merged;
        try{linked=withRelatedVersions(config,merged,query,policy,maxChars);}
        catch{indexError=true;}
        const localHits=selectVersions(linked,query,policy,output);
        let cloudHits: unknown[] = [];
        if (include_cloud && cloud.enabled) {
          cloudHits = await cloud.searchKnowledge(query, output).catch(() => []);
        }
        return textResult(JSON.stringify({
          source: cloudHits.length ? 'local+cloud' : 'local',
          query,
          count: localHits.length,
          notice: 'Items marked unverified have not been manually confirmed; use verify_note after confirmation.',
          items: localHits,
          ...(!localHits.length||indexError||details.degraded?{
            recovery:{reason:indexError?'index_error':details.degraded?'model_error':'no_match',
              next:'If needed use recover_context(scope=knowledge) with alternate keywords and verify original sources.'},
          }:{}),
          ...(cloudHits.length ? { cloudItems: cloudHits } : {}),
        }));
      } catch (err) {
        return errorResult(`Search failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'search_history',
    {
      description: 'Offline search across compressed historical conversation turns (conv-turns.jsonl.gz).',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        query: z.string().min(2).describe('Search query'),
        limit: z.number().int().min(1).max(30).optional().describe('Max results, default 5'),
        max_chars: z.number().int().min(100).max(2000).optional().describe('Max answer chars per turn, default 600'),
      },
    },
    async ({ query, limit = 5, max_chars = 600 }) => {
      try {
        const items = searchLocalHistory(config, query, limit, max_chars);
        return textResult({ source: 'local_snapshot', query, count: items.length, items });
      } catch (err) {
        return errorResult(`History search failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'search_legacy_history',
    {
      description: 'Find records in the locally migrated Claude Mem archive. Returns record and session IDs, record types, and timestamps.',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        query: z.string().trim().min(2).max(160).optional().describe('Literal text from the redacted index; tool calls are indexed by name and project'),
        kind: z.enum(Object.keys(LEGACY_SOURCES) as Array<keyof typeof LEGACY_SOURCES>).optional(),
        record_id: z.number().int().positive().optional().describe('Original row ID within the record type'),
        session_id: z.number().int().positive().optional().describe('Original numeric session ID'),
        limit: z.number().int().min(1).max(30).optional(),
      },
    },
    async ({ query, kind, record_id, session_id, limit = 5 }) => {
      try {
        const items = searchLegacyHistory(config.stateDir, { query, kind, recordId: record_id, sessionId: session_id, limit });
        return textResult({ source: 'legacy_history', count: items.length, items });
      } catch {
        return errorResult('Legacy history search failed');
      }
    }
  );
}
