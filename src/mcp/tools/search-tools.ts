import { splitQuery, wantsHistory, type RecallDetails } from '../../search/retrieval-policy.js';
import {selectVersions,semanticHit,withRelatedVersions,type Hit} from '../../search/outcome-versions.js';
import {activeModel,activePolicy} from '../../search/component.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { CrossmemConfig } from '../../config/schema.js';
import type { CloudSyncAdapter } from '../../storage/cloud.js';
import {collapseHits} from '../../storage/identity.js';
import { searchLocalHistory,searchLocalKnowledge } from '../../storage/index-db.js';
import { LEGACY_SOURCES, searchLegacyHistory } from '../../storage/legacy-history.js';
import { errorResult, READ_ONLY_ANNOTATIONS, textResult } from '../helpers.js';

export {selectVersions};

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
        const semantic:Hit[]=[];
        const details:RecallDetails={};
        if(activeModel(config)){
          try {
            const {semanticRecall}=await import('../../search/local-semantic.js');
            await semanticRecall(config,query,undefined,(note,score)=>{
              semantic.push(semanticHit(note,score,maxChars));
            },'notes',details);
          }catch{details.degraded=true;}
        }
        const clauses=splitQuery(query,policy.clauses);
        const expand=details.inspection?.expanded || wantsHistory(query) || clauses.length>1;
        let budget=Math.max(output,expand?policy.expanded:policy.initial);
        let lexical=lookup(query,budget);
        if(!expand && semantic.length+lexical.length<output && budget<policy.expanded){
          budget=policy.expanded;
          lexical=lookup(query,budget);
        }
        if(clauses.length>1){
          for(const part of clauses){
            const hit=lookup(part,1)[0];
            if(hit&&!lexical.some(x=>x.title===hit.title&&x.relPath===hit.relPath))lexical.push(hit);
          }
        }
        const merged=mergeKnowledge(query,lexical,semantic,budget);
        let linked=merged;
        try{linked=withRelatedVersions(config,merged,query,policy,maxChars);}
        catch{indexError=true;}
        const localHits=selectVersions(collapseHits(config,linked),query,policy,output);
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
