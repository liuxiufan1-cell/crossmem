import { inspectRanked, policyFor, modelKey, splitQuery, wantsHistory, type RecallDetails, type Inspection } from './retrieval-policy.js';
import { evidenceReader } from './evidence.js';
import { topicSupport } from '../handoff/topics.js';
import { transferDirection } from '../handoff/task-match.js';
import { matchingTasks } from '../handoff/task-cards.js';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { activeModel, localWorker } from './component.js';
type FeatureExtractionPipeline = {
  (input:string, options:{pooling:'mean'|'cls';normalize:boolean}):Promise<{data:Float32Array}>;
  dispose():Promise<void>;
};
export async function releaseModel(dir:string) {
  const existing=modelLoads.get(dir);
  fingerprintCache.delete(dir);
  modelLoads.delete(dir);
  if(existing) await (await existing).dispose();
}
import type { CrossmemConfig } from '../config/schema.js';
import { extractTerms, STOP_CHITCHAT, GENERIC_NOISE_TERMS } from './ranker.js';

export interface Source {
  kind: 'memory' | 'note';
  id: string;
  project: string;
  title: string;
  body: string;
  groupName: string;
  status: string;
  sourceType?:string;
  pending?:string;
  completedEvidence?:string;
}
const modelLoads = new Map<string, Promise<FeatureExtractionPipeline>>();
const fingerprintCache = new Map<string,string>();
function fingerprint(dir: string): string {
  let key = fingerprintCache.get(dir);
  if (!key) {
    const h = createHash('sha256');
    for (const p of ['config.json','tokenizer.json','tokenizer_config.json','onnx/model_quantized.onnx']) h.update(readFileSync(join(dir,p)));
    key=h.digest('hex'); fingerprintCache.set(dir,key);
  }
  return key;
}
async function encoder(dir: string) {
  let loading = modelLoads.get(dir);
  if (!loading) {
    loading=(async()=>{
      const modulePath=join(dir,'runtime/node_modules/@huggingface/transformers/dist/transformers.node.mjs');
      const legacyRuntime=resolve(dir,'../../node_modules/@huggingface/transformers/dist/transformers.node.mjs');
      const shared=resolve(dir,'../crossmem-minilm-v1/runtime/node_modules/@huggingface/transformers/dist/transformers.node.mjs');
      const specifier=existsSync(modulePath)?pathToFileURL(modulePath).href:
        existsSync(shared)?pathToFileURL(shared).href:
        existsSync(legacyRuntime)?pathToFileURL(legacyRuntime).href:'@huggingface/transformers';
      const {pipeline}=await import(specifier);
      return pipeline('feature-extraction',dir,{device:'cpu',dtype:'q8',local_files_only:true,
        session_options:{intraOpNumThreads:2,interOpNumThreads:1}});
    })();
    modelLoads.set(dir,loading);
    loading.catch(()=>modelLoads.delete(dir));
  }
  return loading;
}

function readRows(state:string,file:string,sql:string) {
  const path=join(state,file);
  if(!existsSync(path)) return [];
  const db=new DatabaseSync(path,{readOnly:true});
  try {return db.prepare(sql).all();} finally {db.close();}
}
export type RecallScope = 'mixed'|'tasks'|'notes';
function sources(state:string,scope:RecallScope='mixed'): Source[] {
  const notes=scope==='tasks'?[]:readRows(state,'kb-index.db',"SELECT rel_path,title,summary,evidence_status,source_type FROM docs WHERE evidence_status <> 'archived'");
  const memories=scope==='notes'?[]:readRows(state,'session-memories.db',
    scope==='tasks'
      ? `SELECT m.id,m.title,m.project_key,m.project_name,substr(t.pending,1,400) AS pending,substr(t.evidence,1,400) AS completed_evidence,
          substr(t.evidence,1,400)||' | '||substr(t.pending,1,400) AS summary
          FROM task_origins t JOIN memories m ON t.source=m.id WHERE t.pending<>''`
      : 'SELECT id,title,summary,project_key,project_name FROM memories');
  return [
    ...notes.map(row=>({kind:'note' as const,id:String(row.rel_path),title:String(row.title),body:String(row.summary),
      status:String(row.evidence_status),sourceType:String(row.source_type),project:'',groupName:'note:'+String(row.rel_path).split('/').slice(0,-1).join('/')+':'+String(row.title).split(/\s+[·|]\s+/)[0]})),
    ...memories.map(row=>({kind:'memory' as const,id:String(row.id),title:String(row.title),body:String(row.summary),
      pending:row.pending?String(row.pending):undefined,completedEvidence:row.completed_evidence?String(row.completed_evidence):undefined,
      status:'',project:String(row.project_name),groupName:'project:'+String(row.project_key)})),
  ];
}

// Only self-contained transformations. Personal/contextual qualifiers must be allowed through.
function selfContained(query:string) {
  const q=query.trim().toLowerCase();
  if (STOP_CHITCHAT.has(q.replace(/[。！？.!?]+$/, '')) || /^(早上好|上午好|下午好|晚上好|早安|晚安|こんにちは|おはようございます|good (morning|afternoon|evening))[!！。.]*$/.test(q)) return true;
  if (/上次|之前|笔记|我的|プロジェクト|前回|our |last |my /.test(q)) return false;
  const numeric = q.replace(/\s+/g, '');
  return /^(?:把|将)?\d+(?:\.\d+)?(?:换算成|写成|转换成)百分数[。？！.?]?$/.test(numeric)
    || /^(?:计算|请计算|calculate |what is )?[\d\s.,+*/×÷%−()=-]+(?:\s*(?:加|减|乘以?|除以?|と|足す|plus|minus|divided by|times)\s*[\d.]+)+(?:\s*(?:等于多少|等於多少|を足して))?[。？！.?]?$/i.test(q)
    || /^(?:把|将|please )?(?:数字\s*)?[\d\s.、，,和及]+\s*(?:按|从|由)?(?:从小到大|从大到小|升序|降序).{0,5}[。？！.?]?$/.test(q)
    || /^(?:把|将|write |convert )?\s*[a-z]+\s*(?:改为|写成|转换为|in |to )\s*(?:uppercase|lowercase|大写|小写)[。？！.?]?$/.test(q)
    || /^[\d零一二两三四五六七八九十百半.]+\s*(?:小时|分钟|米|千米|克|千克)\s*(?:等于|有|是|合)?\s*(?:几|多少)\s*(?:秒|分钟|小时|米|千米|克|千克)[。？！.?]?$/.test(q)
    ;
}
function dot(a: Float32Array,b: Float32Array) {
  let sum=0;for(let k=0;k<a.length;k++)sum+=a[k]*b[k];return sum;
}
function hash(text:string){return createHash('sha256').update(text).digest('hex');}

async function encodeSources(config:CrossmemConfig,dir:string,records:Source[],progress?:(n:number,total:number)=>Promise<void>){
  const model=await encoder(dir);
  const info=JSON.parse(readFileSync(join(dir,'config.json'),'utf8'));
  const name=String(info._name_or_path).toLowerCase();
  const isE5=name.includes('multilingual-e5-');
  const profile=modelKey(name);
  const dim=Number(info.hidden_size);
  if(![384,768,1024].includes(dim))throw new Error('Unexpected embedding dimension');
  const isBge=profile==='bge';
  const pooling=isBge?'cls' as const:'mean' as const;
  const revision=(isBge?'cls-v1:':'')+fingerprint(dir);
  const db=new DatabaseSync(join(existsSync(join(dir,'.crossmem-owner'))?dir:config.stateDir,'semantic-v1.db'));
  const vectors:Float32Array[]=[];
  try {
    db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS embeddings (key TEXT PRIMARY KEY, vec BLOB NOT NULL)');
    const lookup=db.prepare('SELECT vec FROM embeddings WHERE key=?');
    const insert=db.prepare('INSERT OR IGNORE INTO embeddings VALUES (?,?)');
    const inputs=records.map(r=>(isE5?'passage: ':'')+r.title+' '+r.body);
    const keys=inputs.map(t=>hash('single-passage-v1\0'+revision+t));
    const missing:number[]=[];
    for(const [i,key] of keys.entries()){
      const v=lookup.get(key)?.vec;
      if(v instanceof Uint8Array && v.byteLength===dim*4) vectors[i]=new Float32Array(Uint8Array.from(v).buffer);
      else missing.push(i);
    }
    // Dynamic INT8 quantization depends on other passages in the batch.
    // Encode each source alone so adding a note never changes an existing vector.
    let done=0;
    const seen=new Map<string,Float32Array>();
    for(const i of missing) {
      const cached=seen.get(keys[i]);
      if(cached){vectors[i]=cached;continue;}
      const result=await model(inputs[i],{pooling,normalize:true});
      const data=result.data as Float32Array;
      if(data.length!==dim) throw new Error('Unexpected local embedding size');
      vectors[i]=data;
      seen.set(keys[i],data);
      if (++done%16===0 && progress) await progress(done,missing.length);
      insert.run(keys[i],Buffer.from(data.buffer,data.byteOffset,data.byteLength));
    }
  } finally { db.close(); }
  return {model,vectors,dim,isE5,pooling,profile,policy:policyFor(profile),limits:thresholds[profile]};
}
export async function prepareIndex(config:CrossmemConfig,dir:string,progress:(n:number,total:number)=>Promise<void>){
  const {model,dim,isE5,pooling}=await encodeSources(config,dir,sources(config.stateDir),progress);
  const check=await model(isE5?'query: multilingual search':'multilingual search',{pooling,normalize:true});
  if(check.data.length!==dim) throw new Error('index');
}

// Calibrated on the local Q8 development set. Never infer the family from dimension alone.
// Each pair is [minimum score, minimum lead over the next distinct candidate].
const thresholds={
  legacy:{task:[.325,.10],unscoped:[.68,.75],termWeight:1,general:[.525,.07]},
  small:{task:[.225,.025],unscoped:[.4,.35],termWeight:.25,general:[.30,.035]},
  base:{task:[.20,.04],unscoped:[.30,.28],termWeight:.25,general:[.225,.035]},
  large:{task:[.225,.025],unscoped:[.34,.30],termWeight:.25,general:[.175,.018]},
  bge:{task:[.525,.025],unscoped:[.60,.56],termWeight:.25,general:[.50,.01]},
  unknown:{task:[.45,.018],unscoped:[Infinity,Infinity],termWeight:1,general:[.31,.018]},
} as const;

// Q8 calibration: joint score, title, pending, lead over runner-up, lead over past.
const fieldChecks={
  legacy:{scoped:[.39,.32,.30,.018,.02],open:[.525,.44,.36,.055,.08]},
  base:{scoped:[.135,.08,.13,.012,.025],open:[.19,.16,.12,.025,.065]},
  bge:{scoped:[.48,.39,.51,.008,.04],open:[.565,.50,.49,.04,.10]},
} as const;

export async function semanticRecall(config:CrossmemConfig,query:string,onMemory?: (id:number)=>void, onNote?: (note:Source,score:number)=>void, mode:RecallScope|boolean='mixed',details:RecallDetails={}):Promise<string> {
  return rankRecall(config,query,onMemory,onNote,mode,details);
}

async function rankRecall(config:CrossmemConfig,query:string,onMemory:((id:number)=>void)|undefined,onNote:((note:Source,score:number)=>void)|undefined,mode:RecallScope|boolean,details:RecallDetails,queryVector?:Float32Array):Promise<string> {
  const scope=mode===true?'tasks':mode===false?'mixed':mode;
  const tasksOnly=scope==='tasks';
  if(selfContained(query)) return '';
  const selectedDir=activeModel(config);
  if(!selectedDir) return '';
  if(!config.search.semanticModelDir){
    const result=await localWorker(config.stateDir,query,config.synonyms,scope);
    Object.assign(details,result.details);
    if(result.source)onMemory?.(result.source);
    for(const hit of result.notes??[])onNote?.(hit.note,hit.score);
    return result.text??'';
  }
  const dir=resolve(selectedDir);
  const taskSets=scope==='notes'?undefined:matchingTasks(config.stateDir,query);
  if(tasksOnly&&!taskSets?.allowed.size)return '';
  const records=sources(config.stateDir,scope).filter(r=>
    scope!=='mixed'||r.kind!=='memory'||!taskSets?.all.has(Number(r.id))||taskSets.allowed.has(Number(r.id)));
  if(!records.length)return '';
  const {model,vectors,dim,isE5,pooling,profile,policy,limits}=await encodeSources(config,dir,records);
  const embedding=queryVector??(await model(isE5?'query: '+query:query,{pooling,normalize:true})).data;
  if(embedding.length!==dim)throw new Error('Query dimension mismatch');
  const terms=extractTerms(query).filter(t=>!GENERIC_NOISE_TERMS.has(t));
  const queryLower=query.toLowerCase();
  const continuation = /(?:再|也|引き続き|もう一度|試して|確認して|check|verify|try|test|again|as well)/i.test(query);
  const technicalAliases = [
    ['constructor','コンストラクタ','构造函数','构造方法'], ['finalizer','ファイナライザ','终结器','析构函数'],
    ['entry point','エントリポイント','入口点','入口函数'], ['startup object','起動オブジェクト','启动对象'],
    ['namespace','名前空間','命名空间'], ['inheritance','継承','继承'], ['polymorphism','ポリモーフィズム','多态'],
    ['cache','キャッシュ','缓存'], ['screen','画面','屏幕','界面'], ['font','文字','フォント','字体'],
    ['scaling','倍率','缩放'], ['menu','メニュー','菜单'], ['settings','設定','设置'],
    ['timeout','タイムアウト','超时'], ['version','バージョン','版本'],
    ['log','ログ','日志'], ['connection','接続','连接'], ['memory','メモリ','内存'],
  ];
  // Match complete English terms: "struct" must not match "constructors".
  function concept(text:string,word:string) {
    const term=word.toLowerCase();
    if(!/^[a-z]+(?: [a-z]+)*$/.test(term)) return text.includes(term);
    return new RegExp('(?:^|[^a-z0-9_])'+term+'s?(?=$|[^a-z0-9_])').test(text);
  }
  const aliases=[...config.synonyms,...technicalAliases].filter(group=>group.some(word=>concept(queryLower,word)));
  const clauses=splitQuery(query,policy.clauses);
  const historical=wantsHistory(query);
  const direction=tasksOnly?transferDirection(query):undefined;
  const support=topicSupport(query);
  const ranked=records.map((r,i)=>{
    const title=r.title.toLowerCase(),body=r.body.toLowerCase();
    const aliasHits=aliases.filter(group=>group.some(word=>concept(title+' '+body,word))).length;
    const termTitle=terms.filter(t=>title.includes(t)).length;
    const termBody=terms.filter(t=>body.includes(t)).length;
    const titleConcepts=aliases.filter(group=>group.some(word=>concept(title,word))).length;
    const lexical=Math.min(.32,.09*termTitle+.045*termBody)+Math.min(.30,aliasHits*.15)
      +Math.min(.32,titleConcepts*.11)+(titleConcepts>=2 && r.kind==='note' ? .09:0);
    const primaryTitle=title.split(/\s+[·|]\s+/)[0];
    const exactTitle=primaryTitle.length>=2 && queryLower.includes(primaryTitle);
    const similarity=dot(embedding,vectors[i]);
    // E5 cosine scores cluster at a higher baseline than MiniLM.
    const semantic=isE5?(similarity-.70)*3:similarity;
    // Continuation language distinguishes task records from notes, not one task from another.
    const directionMatch=direction && transferDirection(r.title)===direction;
    const topic=tasksOnly?support(title+' '+(r.pending??'')):{hits:0,missing:0};
    const subjectBoost=topic.hits>=2&&!topic.missing?.08:0;
    const score=semantic+subjectBoost+(directionMatch?.06:0)+lexical*(tasksOnly?limits.termWeight:1)+(r.status==='verified'?.035:0)
      +(exactTitle && r.status==='verified' ? .60 : exactTitle ? .16 : 0)+(!tasksOnly && continuation && r.kind==='memory'?.12:0);
    return {r,score,index:i,topic};
  }).sort((a,b)=>b.score-a.score);
  // Keep out-of-scope records as negative evidence. A similar but unrelated
  // task cannot become the best match just because the correct project is absent.
  const [minimum,margin]=tasksOnly?limits.task:limits.general;
  // A task surfaced by an automatic hook must pass the same task checks as task_resume.
  if(scope==='mixed' && ranked[0].r.kind==='memory' && taskSets?.allowed.has(Number(ranked[0].r.id))){
    return rankRecall(config,query,onMemory,undefined,'tasks',details,embedding);
  }
  const eligible=(r:Source)=>!tasksOnly||taskSets?.allowed.has(Number(r.id))===true;
  const candidates=tasksOnly ? ranked.filter(x=>eligible(x.r)) : ranked;
  const lead=candidates[0];
  if(!lead)return '';
  // Distinct concepts must agree on a single live record before bypassing
  // a close semantic tie. A shared project name alone never qualifies.
  const uniquelySupported=tasksOnly && lead.topic.hits>=2 && lead.topic.missing===0 &&
    !candidates.slice(1).some(x=>x.topic.missing===0) && lead.score>=minimum;
  const weak=lead.score<minimum || Boolean(candidates[1]&&lead.score-candidates[1].score<2*margin);
  const trace:Inspection={initial:0,examined:0,expanded:false,history:0,documents:0,clauses:0};
  details.inspection=trace;
  const secondary:Float32Array[]=[];
  // Separate clause embeddings for knowledge queries only. Never drop task constraints.
  if(!tasksOnly && clauses.length>1){
    for(const part of clauses){
      const vector=await model((isE5?'query: ':'')+part,{pooling,normalize:true});
      secondary.push(vector.data);
    }
    trace.clauses=secondary.length;
  }
  const reader=evidenceReader(config.stateDir,terms,trace);
  const indices=new Map(ranked.map(x=>[x.r,x.index]));
  const inspect=(row:{r:Source;score:number},depth:number)=>{
    const support=reader.compare(row.r,depth);
    let gain=0;
    for(const v of secondary){
      const sim=dot(v,vectors[indices.get(row.r)!]);
      const score=isE5?(sim-.70)*3:sim;
      gain=Math.max(gain,score-row.score);
    }
    return support+Math.min(.2,gain*.5);
  };
  let result;
  try{
    result=inspectRanked(ranked,policy,minimum,margin,inspect,
      {multi:secondary.length>1,historical,tasks:tasksOnly,eligible});
  }finally{reader.close();}
  const {evaluated}=result;
  Object.assign(trace,{initial:result.initial,expanded:result.extended,examined:evaluated.length});
  const best=evaluated[0];
  const other=tasksOnly?evaluated[1]:evaluated.find(x=>x.r.groupName!==best.r.groupName);
  const conflict=tasksOnly&&ranked[0].score-lead.score>margin;
  const ambiguous=other && best.score-other.score<margin;
  // Validate the subject separately from progress text. A generic next step can
  // otherwise overpower an unrelated title, particularly in a small project.
  let disputed=false;
  let agreement=false;
  const subjects=new Map<Source,number>();
  const projectName=best.r.project.toLowerCase();
  const projectNamed=projectName.length>1 && (/^[a-z0-9_.-]+$/.test(projectName)
    ? (query.match(/[a-z0-9]+(?:[-_.][a-z0-9]+)*/gi)??[]).some(word=>(word.toLowerCase()===projectName||word.toLowerCase().startsWith(projectName+'-'))&&/[A-Z]/.test(word))
    : queryLower.includes(projectName));
  // Confirm a close result against separately encoded fields. A strong title
  // alone can refer to work that was finished before the current request.
  let consensus=false;
  const primary=profile==='base'||profile==='bge'||profile==='legacy';
  const canCompare=primary&&evaluated.length>1 && !conflict && best.r===lead.r;
  const inspectTitle=!projectNamed && best.original>=minimum &&
    (weak || policy.lookback>1 || !terms.some(t=>t.length>=3&&best.r.title.toLowerCase().includes(t)));
  if(tasksOnly && (canCompare||inspectTitle)){
    const shortlist=evaluated.slice(0,canCompare?6:policy.evidence);
    const fields=shortlist.map(({r})=>({...r,body:''}));
    if(canCompare)fields.push(...shortlist.map(({r})=>({...r,title:r.pending??'',body:''})),
      {...best.r,title:best.r.completedEvidence??'',body:''});
    const parts=await encodeSources(config,dir,fields);
    const scores=parts.vectors.map(v=>{
      const sim=dot(embedding,v);
      return isE5?(sim-.70)*3:sim;
    });
    const strengths=scores.slice(0,shortlist.length);
    const titleLead=strengths[0]-Math.max(...strengths.slice(1));
    if(canCompare){
      const pending=scores.slice(shortlist.length,-1);
      const past=scores.at(-1)!;
      const combined=shortlist.map((x,i)=>.45*x.original+.25*strengths[i]+.30*pending[i]);
      const gap=combined[0]-Math.max(...combined.slice(1));
      const pendingLead=pending[0]-Math.max(...pending.slice(1));
      const hasStep=!!best.r.pending && best.r.pending!==best.r.completedEvidence;
      const bounds=fieldChecks[profile][projectNamed?'scoped':'open'];
      const [floor,minTitle,minPending,minGap,progressGap]=bounds;
      consensus=hasStep && combined[0]>=floor && strengths[0]>=minTitle && pending[0]>=minPending &&
        gap>=minGap && pending[0]-past>=progressGap;
      if(!projectNamed && profile==='base' && pending[0]>strengths[0]+.05 && titleLead<.04)consensus=false;
      const base=profile==='base';
      const strong=base?.19:.44,wide=base?.025:.05;
      agreement=inspectTitle && profile!=='bge' && hasStep && strengths[0]>=strong && pending[0]>=strong &&
        titleLead>=wide && pendingLead>=wide && pending[0]>past+wide;
    }
    shortlist.forEach((x,i)=>subjects.set(x.r,strengths[i]));
    if(inspectTitle)disputed=!queryLower.includes(best.r.title.toLowerCase()) &&
      (titleLead < -margin || (strengths[0]<minimum && best.original<minimum+2*margin));
  }
  const action=tasksOnly?transferDirection(best.r.title):undefined;
  const opposite=action&&!direction ? evaluated.find(x=>x.r.project===best.r.project &&
    transferDirection(x.r.title)===(action==='out'?'in':'out') && best.score-x.score<.2) : undefined;
  if(opposite)disputed=true;
  // Cosine similarity alone can rank the wrong project first even with a large lead.
  // Require an explicit project, a title anchor or independent matching terms.
  const heading=best.r.title.toLowerCase();
  const text=heading+' '+best.r.body.toLowerCase();
  const anchors=terms.filter(t=>t.length>=2 && text.includes(t) &&
    !/^(?:windows|linux|android|ios|macos|test|check|verify|next|resume|continue|任务|测试|检查|继续|验证)$/i.test(t));
  // For cross-language requests without lexical overlap, use separately encoded title
  // and current record scores. Require a wider margin than a scoped request.
  const [recordFloor,titleFloor]=limits.unscoped;
  const corroborated=best.original>=recordFloor && (subjects.get(best.r)??-Infinity)>=titleFloor &&
    (!other||best.score-other.score>=1.6*margin);
  // A project name narrows the pool, but a weak topic match still needs review.
  // When both records are Chinese, agreement without a single shared bigram
  // is also too weak to automatically choose a task.
  const sameScript=tasksOnly && /\p{Script=Han}{4}/u.test(query) && /\p{Script=Han}{2}/u.test(heading)
    && !/[\u3040-\u30ff]/.test(query);
  const anyPair=sameScript && Array.from(query.matchAll(/(?=(\p{Script=Han}{2}))/gu))
    .some(m=>text.includes(m[1])&&!GENERIC_NOISE_TERMS.has(m[1]));
  if(tasksOnly && profile==='legacy' && !anchors.length &&
     ((projectNamed && candidates.length>1 && best.original<minimum+margin) ||
       (sameScript && !anyPair && agreement)))disputed=true;
  const ungrounded=tasksOnly && !agreement && !corroborated && !projectNamed && !queryLower.includes(heading) &&
    !anchors.some(t=>t.length>=3 && heading.includes(t)) && anchors.length<2;
  const unreliable=tasksOnly&&(ungrounded || disputed || best.original<minimum || best.r!==lead.r ||
    (!agreement&&weak&&candidates[1]&&lead.score-candidates[1].score<margin));
  const topic=lead.topic;
  const missingSubject=tasksOnly && primary && topic.missing>0 && topic.hits<2 && !queryLower.includes(heading);
  const corroboratedTask=(consensus || (uniquelySupported && best.r===lead.r)) && !opposite && !conflict && (!sameScript||anyPair||uniquelySupported);
  const unclear=scope!=='notes' && ambiguous && (!agreement||!other||best.score-other.score<margin*.6);
  if(!Number.isFinite(best.score)||missingSubject||conflict||(!corroboratedTask&&(best.score<minimum||unreliable||unclear))){
    if(tasksOnly){
      // Never show just one direction for an unresolved import/export pair.
      const options=opposite && !conflict && best.original>=minimum ? [best,opposite] : evaluated.filter(x=>{
        if(opposite)return false;
        const supported=x.score>x.original && x.score>=minimum && x.original>=minimum-margin;
        if(supported)return true;
        if(conflict||x.original<minimum||best.score-x.score>Math.max(.1,margin))return false;
        if(projectNamed || (ungrounded && x===best && !disputed && !ambiguous))return true;
        const title=subjects.get(x.r);
        return title!==undefined && title>=minimum &&
          (title>=minimum+margin || x.original>=minimum+margin);
      }).slice(0,policy.review);
      if(options.length)details.review={
        reason:conflict?'conflict':ambiguous||disputed||best.r!==lead.r?'ambiguous':'insufficient',
        candidates:options.map(({r})=>({source:Number(r.id),title:r.title.slice(0,90),project:r.project})),
      };
    }
    return '';
  }
  const selected=scope==='notes'?evaluated.filter(x=>x.score>=minimum):
    best.r.kind==='memory'?[best]:evaluated.filter(x=>x.r.groupName===best.r.groupName && x.r.status===best.r.status).slice(0,policy.evidence);
  if(best.r.kind==='memory') onMemory?.(Number(best.r.id));
  else for(const hit of selected) onNote?.(hit.r,hit.score);
  return selected.map(({r})=>r.kind==='memory'?`[${r.project} · ${r.title} · #${r.id}] ${r.body}`:`[${r.id} | ${r.status}] ${r.body}`).join('\n');
}
