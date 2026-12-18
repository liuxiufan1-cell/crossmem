import { existsSync } from 'node:fs';
import { mkdir, link, unlink, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {extractFacts,factLabels} from '../knowledge/extract.js';
import {flushCorrections} from '../knowledge/review.js';
import {captureLesson} from '../knowledge/lessons.js';
import type { TaskEdit } from './task-cards.js';
import { acknowledgeNote, history, pendingNotes, preview, recordWork, taskView } from './task-cards.js';
import { atomicWrite } from '../storage/fs-utils.js';
import { checkDevelopmentWrite, parseMarkdownNote, renderMarkdownNote, resolveSafeVaultPath } from '../storage/vault.js';
import { indexOutcome } from '../storage/index-db.js';
import type { CrossmemConfig } from '../config/schema.js';

import {revisionPath} from './outcome-path.js';
export {outcomePath,revisionPath} from './outcome-path.js';

type Events = ReturnType<typeof history>;
const excerpt=(text:string,max=400)=>preview(text.replace(/\s+/g,' ').trim(),max)
  .replace(/([\\`*_[\]<>|])/g,'\\$1');

// Extract only attributed statements. Never infer a root cause or success from silence.
function knowledge(events:Events) {
  const groups=extractFacts(events);
  const lines:string[]=[];
  for(const label of factLabels){
    const facts=groups.get(label);
    if(!facts)continue;
    lines.push('## '+label,'');
    for(const [value,revision] of [...facts].slice(-6))lines.push('- '+excerpt(value,300)+' · r'+revision);
    lines.push('');
  }
  return lines;
}

async function writeRevision(config:CrossmemConfig,source:number,revision:number) {
  const row=taskView(config.stateDir,source);
  const events=history(config.stateDir,source).filter(e=>Number(e.revision)<=revision).reverse();
  const current=events.at(-1);
  if(!row || !current || current.revision!==revision)throw new Error('Task revision unavailable.');
  const stage=Boolean(current.pending);
  const card=String(row.card);
  const path=revisionPath(config,card,current);
  const {relPath,fullPath}=await resolveSafeVaultPath(config.vaultDir,path);
  checkDevelopmentWrite(config,fullPath);
  const result=excerpt(String(current.evidence),800);
  const lines=[stage?'## 阶段进展':'## 完成结果','',result,''];
  if(stage)lines.push('## 尚待完成','',excerpt(String(current.pending)),'');
  if(current.reason)lines.push('## 修订说明','',excerpt(String(current.reason)),'');
  const corrected=events.findLastIndex(e=>!!e.corrected);
  if(corrected>=0)lines.push('已在 r'+events[corrected].revision+' 修订，之前的记录只作历史参考。','');
  lines.push(...knowledge(stage ? [current] : events.slice(Math.max(0,corrected))));
  if(!stage){
    const facts=new Map<string,typeof current>();
    for(const event of events.slice(Math.max(0,corrected))){
      const fact=String(event.evidence).trim();
      if(fact && fact!==current.evidence)facts.set(fact,event);
    }
    if(facts.size)lines.push('## 过程证据','');
    for(const [fact,event] of [...facts].slice(-16)){
      lines.push('- '+event.client+' · r'+event.revision+' — '+excerpt(fact));
    }
  }
  lines.push('','## 来源','', '- 项目目录 '+excerpt(String(row.cwd)), '- 任务卡 '+card+' · #'+source,
    '- 记录 r'+revision+' · '+current.updated+' · '+current.client,
    '- 查看完整记录请打开任务卡的进度历史。');
  const markdown=renderMarkdownNote({knowledge_id:stage||current.reclosed?randomUUID():card,evidence_status:'unverified',
    task_card:card,task_revision:revision,task_source:source,task_stage:stage?'progress':'completed'},
    {title:excerpt(String(row.title),160)+(stage?' · 阶段 r'+revision:''),
      summary:preview(result,240),tags:[stage?'阶段进展':'任务成果','待核验'],content:lines.join('\n')});
  await mkdir(dirname(fullPath),{recursive:true});
  const temp=fullPath+'.'+randomUUID()+'.tmp';
  await atomicWrite(temp,markdown);
  try {
    await link(temp,fullPath);
  } catch (error) {
    if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;
    const existing=parseMarkdownNote(await readFile(fullPath,'utf8'),relPath);
    if(existing.meta.task_card!==card || Number(existing.meta.task_revision)!==revision)
      throw new Error('Note path occupied');
  } finally {await unlink(temp);}
  indexOutcome(config,fullPath);
  captureLesson(config,source,revision);
  if(current.corrected)await flushCorrections(config);
  acknowledgeNote(config.stateDir,source,revision);
  return relPath;
}

// Retry each version independently. An occupied stage path must not block the final outcome.
export async function retryNotes(config:CrossmemConfig,source:number) {
  const revisions=pendingNotes(config.stateDir,source);
  for(const revision of revisions) {
    try {await writeRevision(config,source,revision);}
    catch { /* The durable queue keeps this revision available for another attempt. */ }
  }
  return pendingNotes(config.stateDir,source);
}

export async function saveOutcome(config:CrossmemConfig,source:number) {
  const row=taskView(config.stateDir,source);
  if(!row || row.pending)throw new Error('Only completed tasks can be saved.');
  return writeRevision(config,source,Number(row.revision));
}

export async function saveProgress(config:CrossmemConfig,client:string,cwd:string,source:number,revision:number,evidence:string,next:string,edit?:TaskEdit) {
  const receipt=recordWork(config.stateDir,client,cwd,source,revision,evidence,next,edit);
  let remaining:number[];
  try {remaining=await retryNotes(config,source);}
  catch {return {...receipt,notePending:true,message:'Progress saved. Check the task panel for outstanding notes.'};}
  const event=history(config.stateDir,source).find(e=>e.revision===receipt.revision)!;
  const note=revisionPath(config,String(receipt.card),event);
  if(receipt.replayed && !remaining.length && !existsSync(join(config.vaultDir,note))){
    return {...receipt,noteMissing:true,message:'Saved revision exists. No note was found at its original path.'};
  }
  if(remaining.length)return {...receipt,notePending:true,pendingRevisions:remaining,
    message:'Progress saved. Retry outstanding notes in the task panel.'};
  return {...receipt,note};
}
