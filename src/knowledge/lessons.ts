import {existsSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {z} from 'zod';
import type {CrossmemConfig} from '../config/schema.js';
import {revisionPath} from '../handoff/outcome-path.js';
import {history,preview,taskView} from '../handoff/task-cards.js';
import {redactCredentials} from '../memory/store.js';
import {sha256} from '../storage/fs-utils.js';
import {indexDbPath,searchLocalKnowledge} from '../storage/index-db.js';
import {extractFacts} from './extract.js';

const clean=(s:string)=>redactCredentials(s).trim();
const field=(max:number)=>z.string().max(max).transform(clean).refine(s=>!s.includes('[已脱敏]'),'Remove private details.');
export const lessonInput=z.object({
  title:field(160).pipe(z.string().min(2)),category:z.string().trim().max(100).optional(),
  conditions:field(800).default(''),cause:field(800).default(''),failed:field(1200).default(''),
  solution:field(2000).pipe(z.string().min(4)),verification:field(1000).pipe(z.string().min(2)),
  references:field(600).default(''),
}).strict();
export const proposalInput=z.object({
  source:z.number().int().positive(),revision:z.number().int().nonnegative(),
  quote:field(600).pipe(z.string().min(8)),lesson:lessonInput,
}).strict();
type Draft=z.output<typeof lessonInput>;
export type Lesson=Draft & {category:string};
export type Reference={kind?:'memory';source:number;revision:number;client:string;mode:'agent'|'local';quote:string;path:string};
export type Entry={
  id:string;version:number;status:'pending'|'approved'|'dismissed'|'merged'|'replaced'|'outdated';
  lesson:Lesson;refs:Reference[];path:string;reason:string;updated:string;
};
const file=(cfg:CrossmemConfig)=>join(cfg.stateDir,'knowledge-review.db');
export function openReview(cfg:CrossmemConfig){
  mkdirSync(cfg.stateDir,{recursive:true});
  const db=new DatabaseSync(file(cfg));
  db.exec("PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS lessons("+
    "id TEXT PRIMARY KEY,version INTEGER NOT NULL,status TEXT NOT NULL,lesson TEXT NOT NULL,refs TEXT NOT NULL,"+
    "path TEXT NOT NULL DEFAULT '',reason TEXT NOT NULL DEFAULT '',updated TEXT NOT NULL);"+
    'CREATE TABLE IF NOT EXISTS decisions(id TEXT,version INTEGER,snapshot TEXT,PRIMARY KEY(id,version));'+
    'CREATE TABLE IF NOT EXISTS exports(path TEXT PRIMARY KEY, digest TEXT, dirty INTEGER NOT NULL DEFAULT 1)');
  return db;
}
function unpack(r:Record<string,unknown>):Entry{
  return {...r,lesson:JSON.parse(String(r.lesson)),refs:JSON.parse(String(r.refs))} as Entry;
}
export function entries(db:DatabaseSync){
  return db.prepare('SELECT * FROM lessons ORDER BY updated DESC,id').all().map(unpack);
}
export function updateEntry(db:DatabaseSync,row:Entry){
  db.prepare(`INSERT OR IGNORE INTO decisions SELECT id,version,
    json_object('status',status,'lesson',json(lesson),'refs',json(refs),'path',path,'reason',reason,'updated',updated)
    FROM lessons WHERE id=?`).run(row.id);
  const result=db.prepare('UPDATE lessons SET version=version+1,status=?,lesson=?,refs=?,path=?,reason=?,updated=? WHERE id=? AND version=?')
    .run(row.status,JSON.stringify(row.lesson),JSON.stringify(row.refs),row.path,row.reason,new Date().toISOString(),row.id,row.version);
  if(!result.changes)throw Error('Review changed. Refresh before saving.');
  db.prepare('INSERT INTO decisions SELECT id,version,json_object(\'status\',status,\'lesson\',json(lesson),\'refs\',json(refs),\'path\',path,\'reason\',reason,\'updated\',updated) FROM lessons WHERE id=?')
    .run(row.id);
}

const rules:[string,RegExp][]=[
  ['grammar',/语法|助词|文法|grammar/i],['vocabulary',/词汇|读音|単語|vocabulary/i],
  ['language',/日语|日本語|假名|日文|语法|助词|敬语|词汇|读音|単語|grammar|vocabulary/i],
  ['debugging',/报错|异常|调试|崩溃|\b(?:error|exception|debug)\b/i],
  ['architecture',/架构|模块设计|architecture/i],
  ['programming',/代码|类库|编译|脚本|报错|接口|程序|继承|数组|C#|Unity|TypeScript|Python|JavaScript|SQLite/i],
  ['life',/银行|学校|手续|出勤|通院|在留|生活|签证|请假/],
  ['technology',/Windows|网络|模型|系统|安装|设备|配置|缓存|驱动|索引|部署/i]
];
export function categorize(cfg:CrossmemConfig,draft:Draft):Lesson{
  const text=[draft.title,draft.conditions,draft.solution].join(' ');
  const categories=cfg.categories;
  if(draft.category&&!categories.includes(draft.category)&&draft.category!=='candidate')throw Error('Unknown category');
  const existing=categories.find(c=>c.length>1&&c!=='general'&&text.toLowerCase().includes(c.toLowerCase()));
  const match=rules.find(([c,r])=>categories.includes(c)&&r.test(text));
  return {...draft,category:draft.category||existing||match?.[0]||'candidate'};
}

const normalize=(s:string)=>s.normalize('NFC').trim().replace(/\s+/g,' ').replace(/[。.!！]+$/,'');
function key(d:Lesson){
  // Do not fold identifiers, versions, units or negations.
  return sha256(JSON.stringify([d.title,d.conditions,d.cause,d.solution].map(normalize)));
}
function add(db:DatabaseSync,lesson:Lesson,refs:Reference[]){
  const fingerprint=key(lesson);
  // A reviewer can change the conclusion without changing the stable ID.
  // Compare the reviewed content, not the ID of the initial proposal.
  const all=entries(db);
  const row=all.find(e=>key(e.lesson)===fingerprint);
  if(row){
    const id=row.id;
    const added=refs.filter(r=>!row.refs.some(e=>e.source===r.source&&e.revision===r.revision&&e.mode===r.mode&&e.quote===r.quote));
    if(added.length){
      if(row.status==='outdated'){
        row.status='pending';row.reason='';row.lesson=lesson;row.refs=refs;
      }else row.refs.push(...added);
      updateEntry(db,row);
    }
    return {id,status:row.status,duplicate:true};
  }
  const id=all.some(e=>e.id===fingerprint)?sha256(fingerprint+JSON.stringify(refs)):fingerprint;
  db.prepare("INSERT INTO lessons(id,version,status,lesson,refs,updated) VALUES(?,1,'pending',?,?,?)")
    .run(id,JSON.stringify(lesson),JSON.stringify(refs),new Date().toISOString());
  return {id,status:'pending',duplicate:false};
}

function transaction<T>(cfg:CrossmemConfig,fn:(db:DatabaseSync)=>T){
  const db=openReview(cfg);
  try{db.exec('BEGIN IMMEDIATE');const result=fn(db);db.exec('COMMIT');return result;}
  finally{db.close();}
}

export const handbookPath=(cfg:CrossmemConfig)=>cfg.layout.handbooks+'/任务经验/目录.md';
export function queueExport(db:DatabaseSync,cfg:CrossmemConfig,path:string){
  const queue=db.prepare('INSERT INTO exports(path) VALUES(?) ON CONFLICT(path) DO UPDATE SET dirty=1');
  queue.run(path);queue.run(handbookPath(cfg));
}

const compact=(s:string,n:number)=>preview(clean(s).replace(/\s+/g,' '),n);
function durableLesson(cfg:CrossmemConfig,active:ReturnType<typeof history>,fallback:string,revision:number,stage:boolean){
  const facts=extractFacts(active);
  const values=(k:string)=>[...(facts.get(k)?.entries()??[])];
  const latest=(k:string)=>values(k).at(-1);
  const solution=latest('解决方案')??latest('关键决定');
  const verification=latest('验证与结果');
  const conditions=latest('环境与适用条件'),cause=latest('原因'),failed=latest('失败尝试');
  const relevant=solution&&verification&&verification[1]>=solution[1] &&
    (!conditions||conditions[1]<=verification[1]) &&
    (!stage || solution[1]===revision || verification[1]===revision) &&
    (conditions||cause||failed) && solution[0].length>=6 &&
    !/(?:仅本次|一次性|临时(?:方案|处理|跳过|使用)|稍后|^(?:准备|打算|计划(?:先|再|在|于|将|尝试|明天|下周|下次|以后|后续|稍后|今年|本周|今天|过几天)|明天|建议尝试)|未验证|temporary workaround|^(?:todo|try |plan to |will |we plan|i plan)|仮対応|する予定)/i.test(solution[0]) &&
    /通过|成功|正常|一致|恢复|修复|解决|无误|passed|verified|succeeded|works correctly|as expected|合格|問題なし|確認済み/i.test(verification[0]) &&
    !/未通过|没通过|不通过|失败|不一致|未解决|未完成|未测试|预计|预期|可能|计划|假如|打算|应该|待测|待复核|需验证|需要验证|如果|才能|未执行|未进行|没有|并未|不正常|仍有|仍然|尚未|未验证|待验证|不合格|无法|不成功|未成功|未修复|未恢复|未确认|未解決|未確認|不明|unverified|not |failed|pending|would |should |might |never |失敗|予定|未実施|[?？]|^(?:如果|假设|待|计划|预计|期望|if )/i.test(verification[0]);
  if(!relevant||!solution||!verification)return;
  const title=latest('目标与现象')?.[0]||fallback;
  const parsed=lessonInput.safeParse({title:compact(title,160),conditions:compact(conditions?.[0]??'',800),
    cause:compact(cause?.[0]??'',800),failed:compact(values('失败尝试').slice(-3).map(([t])=>t).join('；'),1200),
    solution:compact(solution[0],2000),verification:compact(verification[0],1000),
    references:compact(values('来源资料').slice(-4).map(([t])=>t).join('；'),600)});
  if(!parsed.success)return;
  return {lesson:categorize(cfg,parsed.data),revisions:new Set([...facts.values()].flatMap(m=>[...m.values()]))};
}

// A saved non-task turn may also contain a reproducible fix or a teacher's
// correction. The excerpt is retained alongside the originating memory ID.
export function captureTurn(cfg:CrossmemConfig,source:number,client:string,title:string,request:string,reply:string){
  const evidence=clean(reply);
  const reported=durableLesson(cfg,[{revision:0,evidence}],title,0,false);
  let lesson=reported?.lesson;
  const teacher=clean(request).match(/^(?:[^。！？?\n]{0,80})?(?:老师(?:纠正|明确指出|指出|批改|说)|先生(?:に直された|の訂正|の指摘)|teacher corrected)\s*[:：]\s*([^\n]{6,500})/i);
  if(!lesson&&teacher&&!/[?？]|假设|如果|已脱敏|可能|也许|是否|不确定|举例|例如|假如|模板|示例/.test(teacher[0])){
    const draft=lessonInput.safeParse({title:compact(title,160),solution:teacher[1],conditions:'课堂纠错',verification:'用户转述，需核对老师原文'});
    if(draft.success)lesson=categorize(cfg,draft.data);
  }
  if(!lesson)return;
  const result=lesson;
  const quote=compact(reported?evidence:teacher?.[0]??request,600);
  return transaction(cfg,db=>add(db,result,[{source,revision:0,client,mode:'local',quote,path:'',kind:'memory'}]));
}

// Only an explicit correction to evidence can invalidate earlier claims.
// A change to priority or next steps alone is not a correction to knowledge.
export function captureLesson(cfg:CrossmemConfig,source:number,revision:number){
  const row=taskView(cfg.stateDir,source,true);
  if(!row||row.revision!==revision)return;
  const events=history(cfg.stateDir,source).reverse();
  const last=events.at(-1);
  if(!last||last.revision!==revision)return;
  const correction=events.findLastIndex((e,i)=>!!e.corrected&&e.evidence!==events[i-1]?.evidence);
  const recent=events.slice(Math.max(0,correction));
  // A newly stated objective starts its own evidence window.
  const objective=recent.findLastIndex(e=>extractFacts([e]).has('目标与现象'));
  const active=recent.slice(Math.max(0,objective));
  const extracted=durableLesson(cfg,active,String(row.title),revision,!!row.pending);
  if(!extracted && (correction<0||!existsSync(file(cfg))))return;
  return transaction(cfg,db=>{
    if(correction>=0){
      const boundary=Number(events[correction].revision);
      for(const old of entries(db)){
        if(!['pending','approved','dismissed'].includes(old.status))continue;
        if(!old.refs.some(r=>r.source===source&&r.revision<boundary))continue;
        const reason='来源已修订 · #'+source+' r'+boundary;
        if(old.status==='approved')queueExport(db,cfg,old.path);
        const refs=old.refs.filter(r=>r.source!==source||r.revision>=boundary);
        if(refs.length)updateEntry(db,{...old,status:old.status==='dismissed'?'dismissed':'pending',refs,reason});
        else updateEntry(db,{...old,status:'outdated',reason});
      }
    }
    if(!extracted)return;
    const refs:Reference[]=[];
    const {lesson,revisions}=extracted;
    for(const e of active){
      const v=Number(e.revision);
      if(!revisions.has(v))continue;
      refs.push({source,revision:v,client:String(e.client),mode:'local',quote:compact(String(e.evidence),600),
        path:v===0?'':revisionPath(cfg,String(row.card),e)});
    }
    return add(db,lesson,refs);
  });
}

export function proposeLesson(cfg:CrossmemConfig,input:unknown){
  const {source,revision,quote,lesson}=proposalInput.parse(input);
  const row=taskView(cfg.stateDir,source,true);
  if(!row||row.revision!==revision)throw Error('Source revision changed. Read task_history first.');
  if(!String(row.evidence).includes(quote))throw Error('Quote must occur verbatim in the cited task revision.');
  const event=history(cfg.stateDir,source).find(e=>e.revision===revision);
  if(!event)throw Error('Missing evidence.');
  const path=revision===0?'':revisionPath(cfg,String(row.card),event);
  return transaction(cfg,db=>add(db,categorize(cfg,lesson),[{source,revision,quote,path,mode:'agent',client:String(event.client)}]));
}

function similarity(a:string,b:string){
  const terms=(s:string)=>{
    const text=normalize(s).toLowerCase().replace(/\s/g,'');
    return new Set(Array.from(text,(_,i)=>text.slice(i,i+2)).filter(t=>t.length===2));
  };
  const x=terms(a),y=terms(b);
  let overlap=0;for(const t of x)if(y.has(t))overlap++;
  return 2*overlap/Math.max(1,x.size+y.size);
}
export function relation(a:Lesson,b:Lesson){
  if(key(a)===key(b))return 'duplicate';
  const title=similarity(a.title,b.title),solution=similarity(a.solution,b.solution);
  if(title<.56&&solution<.78)return;
  if(title>=.72&&normalize(a.conditions)===normalize(b.conditions)&&normalize(a.solution)!==normalize(b.solution))return 'conflict';
  return 'similar';
}

function existing(cfg:CrossmemConfig,lesson:Lesson){
  if(!existsSync(indexDbPath(cfg)))return [];
  const db=new DatabaseSync(indexDbPath(cfg),{readOnly:true});
  try{
    const title=normalize(lesson.title);
    const exact=db.prepare("SELECT title,rel_path,evidence_status FROM docs WHERE evidence_status<>'archived' AND (title=? OR instr(body,?)>0) AND instr(rel_path,?)=0 AND instr(rel_path,?)=0 LIMIT 5")
      .all(title,lesson.solution,cfg.layout.notes+'/任务成果/',cfg.layout.knowledge+'/已核验经验/')
      .map(r=>({title:clean(String(r.title)),path:clean(String(r.rel_path)),status:String(r.evidence_status)}));
    const related=searchLocalKnowledge(cfg,title,{limit:12,allowShortQuery:true}).filter(hit=>
      !hit.relPath.startsWith(cfg.layout.notes+'/任务成果/')&&!hit.relPath.startsWith(cfg.layout.knowledge+'/已核验经验/')&&
      similarity(title,hit.title)>=.55).map(hit=>({title:clean(hit.title),path:clean(hit.relPath),status:hit.evidenceStatus}));
    return [...new Map([...exact,...related].map(hit=>[hit.path,hit])).values()].slice(0,5);
  }finally{db.close();}
}
export function reviewPage(cfg:CrossmemConfig,status='pending',offset=0,limit=10,query=''){
  type Related=Pick<Entry,'id'|'version'|'status'|'lesson'> & {match:ReturnType<typeof relation>};
  type Item=Entry & {related:Related[];existing:ReturnType<typeof existing>};
  const data={categories:cfg.categories,counts:{pending:0,approved:0,history:0},total:0,dirty:0,items:[] as Item[]};
  if(!existsSync(file(cfg)))return data;
  const db=new DatabaseSync(file(cfg),{readOnly:true});
  try{
    const all=entries(db);
    data.dirty=Number(db.prepare('SELECT count(*) AS n FROM exports WHERE dirty=1').get()?.n);
    const filtered=all.filter(row=>{
      const group=row.status==='pending'||row.status==='approved'?row.status:'history';
      data.counts[group]++;
      if(group!==status)return false;
      if(/^#\d+$/.test(query))return row.refs.some(r=>r.source===Number(query.slice(1)));
      return !query||Object.values(row.lesson).join(' ').toLowerCase().includes(query.toLowerCase());
    });
    data.total=filtered.length;
    data.items=filtered.slice(offset,offset+limit).map(row=>{
      const related=all.filter(b=>b.id!==row.id&&(b.status==='pending'||b.status==='approved'))
        .map((b):Related=>({id:b.id,version:b.version,status:b.status,lesson:b.lesson,match:relation(row.lesson,b.lesson)}))
        .filter(b=>b.match).sort((a,b)=>Number(b.status==='approved')-Number(a.status==='approved')).slice(0,5);
      return {...row,related,existing:status==='pending'?existing(cfg,row.lesson):[]};
    });
    return data;
  }finally{db.close();}
}
