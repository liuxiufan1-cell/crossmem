import {DatabaseSync} from 'node:sqlite';
import {existsSync,mkdirSync} from 'node:fs';
import {readFile,mkdir,link,unlink} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {CrossmemConfig} from '../config/schema.js';
import {atomicWrite,backupPreimage,sha256,withLock} from '../storage/fs-utils.js';
import {checkDevelopmentWrite,renderMarkdownNote,resolveSafeVaultPath} from '../storage/vault.js';
import {history} from '../handoff/task-cards.js';
import {indexOutcome} from '../storage/index-db.js';
import {redactCredentials} from '../memory/store.js';
import {categorize,entries,handbookPath,lessonInput,openReview,queueExport,relation,updateEntry,type Entry} from './lessons.js';

const id=z.string().regex(/^[a-f0-9]{64}$/);
const version=z.number().int().positive();
const decision=z.object({
  id,version,action:z.enum(['approve','dismiss','merge','replace','withdraw','restore']),
  target:z.object({id,version}).optional(),lesson:lessonInput.optional(),
  reason:z.string().trim().min(1).max(500).transform(redactCredentials),
}).strict();

export {handbookPath};
const escape=(value:string)=>value.replace(/[\r\n]+/g,' ').replace(/([\\\x60*_[\]<>|])/g,'\\$1');
const lines=(title:string,text:string)=>text?['## '+title,'',escape(text),'']:[];
function renderEntry(entry:Entry,archived=false){
  const d=entry.lesson;
  const refs=entry.refs.map(r=>'- '+(r.kind==='memory'?'会话 #'+r.source:'任务 #'+r.source+' · r'+r.revision)+' · '+r.client+
    (r.path?' · [['+r.path.replace(/\.md$/,'')+'|查看任务成果]]':'')+'\n  > '+escape(r.quote));
  const content=[
    ...lines('适用条件',d.conditions),...lines('原因',d.cause),...lines('无效尝试',d.failed),
    ...lines('可复用做法',d.solution),...lines('验证结果',d.verification),...lines('参考资料',d.references),
    ...lines('核验说明',entry.reason),'## 来源与证据','',...refs,
  ].join('\n');
  return renderMarkdownNote({knowledge_id:entry.id,evidence_status:archived?'archived':'verified',category:d.category,verified_at:entry.updated},
    {title:escape(d.title),summary:[d.conditions,d.solution].filter(Boolean).join(' · '),tags:['已核验经验',d.category],content});
}

function renderBook(all:Entry[]){
  const groups=new Map<string,Entry[]>();
  for(const row of all){
    if(row.status!=='approved')continue;
    const category=row.lesson.category;
    if(!groups.has(category))groups.set(category,[]);
    groups.get(category)!.push(row);
  }
  const content:string[]=[];
  for(const category of [...groups.keys()].sort()){
    const labels:Record<string,string>={programming:'编程',language:'语言学习',life:'生活',technology:'技术',
      debugging:'排错',architecture:'架构',grammar:'语法',vocabulary:'词汇',general:'综合'};
    content.push('## '+escape(Object.hasOwn(labels,category)?labels[category]:category),'');
    for(const entry of groups.get(category)!){
      const d=entry.lesson;
      content.push('### [['+entry.path.replace(/\.md$/,'')+'|'+escape(d.title)+']]','');
      if(d.conditions)content.push('- 条件 · '+escape(d.conditions));
      content.push('- 做法 · '+escape(d.solution));
      if(d.failed)content.push('- 避坑 · '+escape(d.failed));
      content.push('- 验证 · '+escape(d.verification),'');
    }
  }
  return renderMarkdownNote({evidence_status:'verified',crossmem_handbook:true},
    {title:'任务经验手册',summary:'按类别整理的已核验任务经验。',tags:['任务经验'],content:content.join('\n')});
}

// Persist the review and export queue together. A retry repairs an interrupted
// Markdown write or index update without changing the user's decision.
async function flush(cfg:CrossmemConfig){
  const db=openReview(cfg);
  try{
    const all=entries(db),book=handbookPath(cfg);
    const pending=db.prepare('SELECT path,digest FROM exports WHERE dirty=1 ORDER BY path=?').all(book);
    for(const row of pending){
      const path=String(row.path),isBook=path===book;
      const entry=all.find(e=>e.path===path&&e.status==='approved')??all.find(e=>e.path===path&&e.reason);
      const archived=!!entry&&entry.status!=='approved';
      if(!isBook&&!entry)throw Error('Unknown managed export.');
      const {fullPath}=await resolveSafeVaultPath(cfg.vaultDir,path);
      checkDevelopmentWrite(cfg,fullPath);
      const content=isBook?renderBook(all):renderEntry(entry!,archived);
      if(!isBook&&Buffer.byteLength(content)>512*1024)throw Error('Knowledge note exceeds index limit.');
      const digest=sha256(content);
      if(existsSync(fullPath)){
        const raw=await readFile(fullPath,'utf8');
        if(sha256(raw)!==digest){
          if(sha256(raw)!==row.digest)throw Error('Manual change detected. Existing file preserved: '+path);
          await backupPreimage(join(cfg.stateDir,'sync-preimages'),raw);
          if(await readFile(fullPath,'utf8')!==raw)throw Error('File changed during review.');
          await atomicWrite(fullPath,content);
        }
      }else{
        await mkdir(dirname(fullPath),{recursive:true});
        const tmp=fullPath+'.'+randomUUID()+'.tmp';
        await atomicWrite(tmp,content);
        try{await link(tmp,fullPath);}finally{await unlink(tmp);}
      }
      if(!isBook)indexOutcome(cfg,fullPath,archived);
      db.prepare('UPDATE exports SET digest=?,dirty=0 WHERE path=?').run(digest,path);
    }
  }finally{db.close();}
}

export async function decideLesson(cfg:CrossmemConfig,input:unknown){
  const d=decision.parse(input);
  mkdirSync(cfg.stateDir,{recursive:true});
  return withLock(cfg.stateDir,async()=>{
    const db=openReview(cfg);
    let path='';
    try{
      db.exec('BEGIN IMMEDIATE');
      const all=entries(db);
      const current=all.find(e=>e.id===d.id);
      const status=d.action==='withdraw'?'approved':d.action==='restore'?'dismissed':'pending';
      if(!current||current.status!==status||current.version!==d.version)throw Error('Review changed. Refresh before saving.');
      const target=all.find(e=>e.id===d.target?.id);
      if(d.action==='withdraw'){
        path=current.path;
        updateEntry(db,{...current,status:'pending',reason:d.reason});
        queueExport(db,cfg,path);
      }else if(d.action==='restore'){
        updateEntry(db,{...current,status:'pending',reason:d.reason});
      }else if(d.action==='dismiss'){
        updateEntry(db,{...current,status:'dismissed',reason:d.reason});
      }else{
        for(const source of new Set(current.refs.filter(r=>r.kind!=='memory').map(r=>r.source))){
          const events=history(cfg.stateDir,source);
          const change=events.find((e,i)=>e.corrected&&e.evidence!==events[i+1]?.evidence);
          if(current.refs.some(ref=>ref.source===source&&(!events.some(e=>e.revision===ref.revision)||
              (change&&ref.revision<Number(change.revision)))))throw Error('Source was revised. Review the task again.');
        }
        const lesson=d.lesson?categorize(cfg,d.lesson):current.lesson;
        if(lesson.category==='candidate')throw Error('Select a configured category.');
        const combine=d.action==='merge'||d.action==='replace';
        if(combine&&(!target||target.version!==d.target?.version||target.status!=='approved'||!relation(current.lesson,target.lesson))){
          throw Error('Related knowledge changed. Refresh before saving.');
        }
        const other=all.find(e=>e.status==='approved'&&(!combine||e.id!==target?.id)&&
          ['conflict','duplicate'].includes(relation(lesson,e.lesson)??''));
        if(other)throw Error('Resolve the conflicting or duplicate knowledge first.');
        if(db.prepare('SELECT 1 FROM exports WHERE dirty=1').get())throw Error('Retry pending exports first.');
        path=combine?target!.path:current.path||cfg.layout.knowledge+'/已核验经验/'+current.id+'.md';
        const refs=combine&&d.action==='merge'?[...target!.refs,...current.refs]:current.refs;
        if(combine)updateEntry(db,{...target!,status:d.action==='merge'?'merged':'replaced',reason:d.reason});
        updateEntry(db,{...current,lesson,status:'approved',path,reason:d.reason,refs});
        queueExport(db,cfg,path);
      }
      db.exec('COMMIT');
    }finally{db.close();}
    if(path){
      try{await flush(cfg);}
      catch(err){return {ok:true,path,exportPending:true,message:(err as Error).message};}
    }
    return {ok:true,path};
  },'knowledge-review.lock');
}

export async function flushCorrections(cfg:CrossmemConfig){
  const file=join(cfg.stateDir,'knowledge-review.db');
  if(!existsSync(file))return;
  const db=new DatabaseSync(file,{readOnly:true});
  try{if(!db.prepare('SELECT 1 FROM exports WHERE dirty=1').get())return;}
  finally{db.close();}
  // Review exports have their own retry indicator. They must not block task notes.
  try{await retryLessons(cfg);}catch{/* Show the retained queue on the review page. */}
}

export async function retryLessons(cfg:CrossmemConfig){
  mkdirSync(cfg.stateDir,{recursive:true});
  return withLock(cfg.stateDir,async()=>{await flush(cfg);return {ok:true};},'knowledge-review.lock');
}
