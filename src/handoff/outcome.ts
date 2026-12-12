import { existsSync } from 'node:fs';
import { mkdir, link, unlink, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { acknowledgeNote, history, pendingNotes, preview, recordWork, taskView } from './task-cards.js';
import { atomicWrite } from '../storage/fs-utils.js';
import { parseMarkdownNote, renderMarkdownNote, resolveSafeVaultPath } from '../storage/vault.js';
import { indexOutcome } from '../storage/index-db.js';
import type { CrossmemConfig } from '../config/schema.js';

export function outcomePath(config:CrossmemConfig, card:string, stageRevision?:number) {
  const name=stageRevision===undefined ? card : '阶段/'+card+'-r'+stageRevision;
  return config.layout.notes + '/任务成果/' + name + '.md';
}

const fields: [string, RegExp][] = [
  ['目标与现象',/^(目标|现象|问题描述|goal|symptom|目的|現象)\s*[:：]\s*/i],
  ['环境与适用条件',/^(环境|版本|适用条件|前提|environment|version|環境|条件)\s*[:：]\s*/i],
  ['原因',/^(根因|原因|root cause|cause)\s*[:：]\s*/i],
  ['失败尝试',/^(失败尝试|失败原因|无效尝试|failed attempt|失敗した試み|失敗)\s*[:：]\s*/i],
  ['解决方案',/^(最终方案|方案|解决方法|修复|solution|fix|解決策|対策)\s*[:：]\s*/i],
  ['验证与结果',/^(验证方法|验证结果|验证|测试|结果|verification|test|result|検証|結果)\s*[:：]\s*/i],
  ['来源资料',/^(文件|证据|来源|日志|source|file|evidence|出典|ファイル)\s*[:：]\s*/i],
];

// Keep complete sentences (including qualifications and negatives) when labels are absent.
const sentences: [string, RegExp][] = [
  ['原因',/^(?:根因是|原因是|已确认原因|问题由|原因は|原因が|the (?:root )?cause (?:was|is)\b)/i],
  ['失败尝试',/^(?:尝试|试过|已尝试|tried |試した).*(?:无效|失败|没解决|未解决|failed|did not work|改善せず|失敗)/i],
  ['解决方案',/^(?:最终通过|最终采用|解决办法是|修复方法是|最終的に|fixed by |resolved by )/i],
  ['验证与结果',/^(?:实测|经验证|回归测试|已通过|测试通过|検証済み|verified (?:by|with)|tests? passed)/i],
];
type Events = ReturnType<typeof history>;
const excerpt=(text:string,max=400)=>preview(text.replace(/\s+/g,' ').trim(),max)
  .replace(/([\\`*_[\]<>|])/g,'\\$1');

// Extract only attributed statements. Never infer a root cause or success from silence.
function knowledge(events:Events) {
  const groups=new Map<string,Map<string,number>>();
  for(const event of events){
    let code=false;
    for(const raw of String(event.evidence).split('\n')){
      if(/^\s*(```|~~~)/.test(raw)){code=!code;continue;}
      if(code)continue;
      for(const line of raw.split(/[；;]|(?<=[。！？])|(?<=[.!?])\s+/)){
        const text=line.replace(/^\s*(?:[-*•]\s+)?/,'').replaceAll('**','');
        const field=fields.find(([,pattern])=>pattern.test(text));
        const label=field?.[0] ?? sentences.find(([,pattern])=>pattern.test(text))?.[0];
        if(!label)continue;
        const value=field ? text.replace(field[1],'').trim() : text;
        if(value && value!=='[已脱敏]'){
          if(!groups.has(label))groups.set(label,new Map());
          groups.get(label)!.set(value,Number(event.revision));
        }
      }
    }
  }
  const lines:string[]=[];
  for(const [label] of fields){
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
  const path=outcomePath(config,card,stage ? revision : undefined);
  const {relPath,fullPath}=await resolveSafeVaultPath(config.vaultDir,path);
  const result=excerpt(String(current.evidence),800);
  const lines=[stage?'## 阶段进展':'## 完成结果','',result,''];
  if(stage)lines.push('## 尚待完成','',excerpt(String(current.pending)),'');
  lines.push(...knowledge(stage ? [current] : events));
  if(!stage){
    const facts=new Map<string,typeof current>();
    for(const event of events){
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
  const markdown=renderMarkdownNote({knowledge_id:stage?randomUUID():card,evidence_status:'unverified',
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

export async function saveProgress(config:CrossmemConfig,client:string,cwd:string,source:number,revision:number,evidence:string,next:string) {
  const receipt=recordWork(config.stateDir,client,cwd,source,revision,evidence,next);
  let remaining:number[];
  try {remaining=await retryNotes(config,source);}
  catch {return {...receipt,notePending:true,message:'Progress saved. Check the task panel for outstanding notes.'};}
  const note=outcomePath(config,String(receipt.card),next.trim()?Number(receipt.revision):undefined);
  if(receipt.replayed && !remaining.length && !existsSync(join(config.vaultDir,note))){
    return {...receipt,noteMissing:true,message:'Saved revision exists. No note was found at its original path.'};
  }
  if(remaining.length)return {...receipt,notePending:true,pendingRevisions:remaining,
    message:'Progress saved. Retry outstanding notes in the task panel.'};
  return {...receipt,note};
}
