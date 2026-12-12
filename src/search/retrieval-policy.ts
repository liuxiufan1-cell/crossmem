import type { Tier } from './model-catalog.js';

// Stored model identifiers are stable across upgrades. The UI groups them by retrieval cost.
export const primaryModels = ['legacy','base','bge'] as const;
export const policies = {
  low:    { initial:10, expanded:20, alwaysCompare:false, lookback:1, clauses:1, evidence:2, review:2 },
  medium: { initial:20, expanded:40, alwaysCompare:false, lookback:3, clauses:2, evidence:4, review:3 },
  high:   { initial:30, expanded:60, alwaysCompare:true, lookback:6, clauses:4, evidence:6, review:3 },
} as const;
export type Level = keyof typeof policies;
export type Policy = typeof policies[Level];
export const levelByModel:Record<Tier,Level> = {
  legacy:'low',small:'low',base:'medium',large:'high',bge:'high',
};
const names:Record<string,Tier> = {
  'paraphrase-multilingual-minilm-l12-v2':'legacy',
  'multilingual-e5-small':'small','multilingual-e5-base':'base',
  'multilingual-e5-large':'large','bge-m3':'bge',
};
export function modelKey(name:string) {
  const family=name.toLowerCase().split('/').at(-1)??'';
  return Object.hasOwn(names,family)?names[family]:'unknown';
}
export function policyFor(key:Tier|'unknown') {
  return policies[key==='unknown'?'low':levelByModel[key]];
}

export function wantsHistory(query:string) {
  return /历史|上次|之前|旧版|以前|前回|履歴|旧バージョン|\b(?:previous|history|earlier|older|ancienne|anterior|vorherige|r\d+)\b/iu.test(query);
}

export function splitQuery(query:string,limit:number) {
  const parts=query.split(/[，,;；、？?！!\n]|以及|それから|\s+(?:and|und|et|y|e|و)\s+/iu)
    .map(s=>s.trim()).filter(s=>s.length>=3);
  return [...new Set(parts)].slice(0,limit);
}

export type Ranked<T>={r:T;score:number};
export type Inspection = {initial:number; examined:number; expanded:boolean; history:number; documents:number; clauses:number};
export interface RecallDetails {
  inspection?:Inspection;
  review?:Review;
  degraded?:boolean;
}
export interface Review {
  reason:'ambiguous'|'insufficient'|'conflict';
  candidates:{source:number;title:string;project:string;revision?:number;pending?:string}[];
}

// A wider inspection can find more supporting evidence, never relax eligibility or confidence.
export function inspectRanked<T>(
  ranked:Ranked<T>[], policy:Policy, minimum:number, margin:number,
  inspect:(row:Ranked<T>,depth:number)=>number,
  options:{multi:boolean;historical:boolean;tasks:boolean;eligible:(r:T)=>boolean}
) {
  const eligible=ranked.filter(x=>options.eligible(x.r));
  const first=eligible.slice(0,policy.initial);
  const weak=!first[0] || first[0].score<minimum ||
    (first[1] && first[0].score-first[1].score<margin*2);
  const extended=Boolean(weak || options.multi || options.historical);
  const depth=extended || policy.alwaysCompare ? policy.lookback : 0;
  const pool=extended ? eligible.slice(0,policy.expanded) : first;
  const evaluated=pool.map((x,i)=>{
    const extra=inspect(x,depth||(!options.tasks && i<policy.evidence ? 1:0));
    return {...x,score:x.score+extra,original:x.score};
  }).sort((a,b)=>b.score-a.score);
  return {evaluated,extended,initial:first.length};
}
