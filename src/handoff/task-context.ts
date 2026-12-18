import {topicSupport} from './topics.js';
import {createHash} from 'node:crypto';
import {dialogueMatch,followUpRequest,selection,workRequest} from './dialogue.js';
import {extractTerms,GENERIC_NOISE_TERMS} from '../search/ranker.js';
import type {RecallDetails} from '../search/retrieval-policy.js';
import {activeModel,activePolicy,componentStatus} from '../search/component.js';
import {projectKey} from './store.js';
import {continuationSource,isContinuation,type FollowUp} from './continuation.js';
import {basename,isAbsolute} from 'node:path';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolveConfigPath} from '../config/loader.js';
import type {CrossmemConfig} from '../config/schema.js';
import {taskReference} from './task-match.js';
import {openSources,taskView,taskStage,matchingTasks,preview} from './task-cards.js';
import {searchSessionMemories} from '../memory/store.js';

export function taskSummary(row:Record<string,import('node:sqlite').SQLOutputValue>){
  return {
    stage:taskStage(String(row.pending),String(row.updated)), source:row.source, revision:row.revision,
    card:row.card??'local-'+row.source,title:preview(String(row.title),160),cwd:row.cwd,
    evidence:preview(String(row.evidence)),pending:preview(String(row.pending)),origin:row.origin,
  };
}
export function taskContext(config:CrossmemConfig, source:number, client:string, configPath?:string) {
  const row=taskView(config.stateDir,source);
  if (!row) return null;
  return {
    ...taskSummary(row),plan:row.plan,
    record:row.pending && !row.plan.blockedBy.length ? {
      executable:process.execPath, args:[fileURLToPath(new URL('../cli/task-work.js',import.meta.url)),
        'record',configPath || resolveConfigPath(),client],
      stdin:{source:row.source,revision:row.revision,evidence:'<observed result>',pending:'<remaining work, empty if complete>'},
      usage:'After requested work actually succeeds, run in the verified task cwd. Send JSON via stdin. Reading status alone does not claim a card.',
    } : undefined,
  };
}
// A child can change blockedBy without changing its parent's revision. Compare
// the whole client-visible preview, and only after normal task selection.
export function fullTaskPreview(task:NonNullable<ReturnType<typeof taskContext>>){
  const {record,...preview}=task;
  const digest=createHash('sha256').update(JSON.stringify(preview)).digest('base64url').slice(0,22);
  return {...preview,known:digest};
}
export function taskPreviewResult(task:NonNullable<ReturnType<typeof taskContext>>,known?:string){
  const preview=fullTaskPreview(task);
  if(known!==preview.known)return preview;
  const {stage,source,revision,cwd,plan}=preview;
  return {stage,source,revision,cwd,plan:{blockedBy:plan.blockedBy},unchanged:true};
}
// Creating a new task or a related work item never selects the referenced task for execution.
export function taskIntent(text:string){
  const q=text.normalize('NFKC').trim().replace(/^(?:请)?(?:为|给|在)\s*#\d+\s*(?:下|下面)?\s*/,'');
  if(/^(?:请|帮我|请帮我)?(?:新建|另开|创建|新增|单独开|再开|派生).{0,24}(?:子任务|关联任务)|^(?:create |add )?(?:a )?(?:subtask|related task)\b|^(?:サブタスク|関連タスク)を(?:作成|追加)/i.test(q))return 'related';
  if(/^(?:(?:请|帮我|请帮我)?(?:新建|另开|创建|新增|单独开|再开)(?:一[张个项条])?(?:新|独立|并行)?任务|新任务[：: ]|(?:start |create |open )?(?:a )?new task\b|新しいタスク)/i.test(q))return 'new';
  return 'lookup';
}

export function sameTitleReview(state:string,cwd:string|undefined,query:string){
  const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  const text=norm(query);
  const matches=openSources(state,cwd).filter(r=>{
    const title=norm(String(r.title));
    return title.length>=2 && text.includes(title);
  });
  return matches.map(r=>({source:Number(r.source),revision:Number(r.revision),project:basename(String(r.cwd)),
    title:preview(String(r.title),120),pending:String(r.pending)}));
}

export async function findTask(config: CrossmemConfig,query:string,client:string,configPath?:string,details:RecallDetails={},context:FollowUp={}) {
  if(taskIntent(query)!=='lookup')return null;
  // Opening a task by its displayed source number must not depend on the recall model.
  const {allowed}=matchingTasks(config.stateDir,query);
  if(!allowed.size)return null;
  if(isContinuation(query)){
    const source=continuationSource(config.stateDir,client,context,allowed,details,activePolicy(config).review);
    const task=source===undefined?null:taskContext(config,source,client,configPath);
    return task?.pending?task:null;
  }
  if(taskReference(query).present){
    const task=allowed.size===1?taskContext(config,[...allowed][0],client,configPath):null;
    return task?.pending ? task : null;
  }
  if(context.cwd && isAbsolute(context.cwd) && existsSync(context.cwd) && (followUpRequest(query)||workRequest(query))){
    const candidates=openSources(config.stateDir,context.cwd,true).filter(r=>allowed.has(Number(r.source))).map(r=>({
      source:Number(r.source),title:String(r.title),pending:String(r.pending),project:basename(String(r.cwd)),revision:Number(r.revision)
    }));
    const decision=dialogueMatch(query,candidates);
    if(!decision && candidates.length && !/别做|不要|不是|instead of|ではなく/.test(query)){
      const support=topicSupport(query);
      const all=candidates.filter(row=>{
        const t=support(row.title+' '+row.pending);
        return t.hits>=2 && !t.missing;
      });
      if(all.length===1){
        const current=taskContext(config,all[0].source,client,configPath);
        if(current?.stage==='active'&&current.revision===all[0].revision)return current;
      }
    }
    const choices=selection(query);
    if(choices.length && !decision && context.previousSource && candidates.some(c=>c.source===context.previousSource)){
      const row=taskView(config.stateDir,context.previousSource,true);
      const offered=selection(String(row?.evidence??''));
      if(row?.pending && choices.every(label=>offered.includes(label))){
        const current=taskContext(config,context.previousSource,client,configPath);
        if(current?.stage==='active' && current.revision===row.revision)return current;
      }
    }
    if(decision?.review){
      const conflicts=new Set(decision.review);
      details.review={reason:'conflict',candidates:candidates.filter(r=>conflicts.has(r.source))
        .slice(0,activePolicy(config).review).map(r=>({...r,title:preview(r.title,120),pending:preview(r.pending,90)}))};
      return null;
    }
    if(decision?.source){
      const selected=taskContext(config,decision.source,client,configPath);
      if(selected?.stage==='active' && selected.revision===candidates.find(r=>r.source===decision.source)?.revision)return selected;
      return null;
    }
  }
  if(context.dialogueOnly)return null;
  if(!context.cwd || (isAbsolute(context.cwd) && existsSync(context.cwd))){
    const candidates=sameTitleReview(config.stateDir,context.cwd,query).filter(c=>allowed.has(c.source));
    if(candidates.length>1){
      details.review={reason:'conflict',candidates:candidates.slice(0,activePolicy(config).review)};
      return null;
    }
  }
  let id:number|undefined;
  const lexical=(reviewOnly=false)=>{
    // Keep all candidate selection inside the original request scope.
    const policy=activePolicy(config);
    const get=(limit:number)=>{
      try{return searchSessionMemories(config.stateDir,query,{limit}).filter(r=>allowed.has(r.id));}
      catch{details.degraded=true;return [];}
    };
    let hits=get(policy.initial);
    if(!hits.length || (hits[1] && hits[0].score===hits[1].score))hits=get(policy.expanded);
    if(!hits.length)return;
    const title=hits[0].title.toLowerCase();
    if(reviewOnly && hits[0].score<3 && !query.toLowerCase().includes(title))return;
    const exactTitle=title.length>1 && query.toLowerCase().includes(title);
    const words=extractTerms(query).filter(t=>!GENERIC_NOISE_TERMS.has(t));
    const strongTitle=words.some(t=>t.length>=3 && !/^(windows|linux|android|ios|macos|test|check|continue|verify)$/i.test(t) && title.includes(t))
      && words.filter(t=>title.includes(t)).length>=2;
    if((!exactTitle&&!strongTitle) || (hits[1] && hits[0].score===hits[1].score)){
      details.review={reason:'ambiguous',candidates:hits.slice(0,policy.review).map(r=>({
        source:r.id,title:r.title,project:r.projectName,
      }))};
      return;
    }
    return hits[0].id;
  };
  const model=activeModel(config);
  if(model){
    const {semanticRecall}=await import('../search/local-semantic.js');
    try {await semanticRecall(config,query,source=>{id=source;},undefined,'tasks',details);}
    catch {details.degraded=true;id=undefined;}
  }else if(componentStatus(config.stateDir).phase==='failed'){
    details.degraded=true;
  }else{id=lexical();}
  if(!id && !details.review && (details.inspection || details.degraded)){
    // A lexical match after a semantic rejection is only a lead for review.
    const candidate=lexical(true);
    if(candidate){
      const row=taskView(config.stateDir,candidate);
      if(row?.pending)details.review={reason:'insufficient',candidates:[{
        source:candidate,title:String(row.title),project:basename(String(row.cwd)),
      }]};
    }
  }
  if(!id && !details.review){
    const {recoverTasks}=await import('../search/recovery.js');
    const leads=recoverTasks(config,query,[],[],activePolicy(config).review);
    if(leads.length)details.review={reason:'insufficient',candidates:leads.map(({source,title,project})=>({source,title,project}))};
  }
  if(!id && details.review){
    // Give the Agent the latest discriminator, never a working directory or command.
    details.review.candidates=details.review.candidates.flatMap(candidate=>{
      const row=taskView(config.stateDir,candidate.source);
      return row?.pending?[{...candidate,revision:Number(row.revision),pending:preview(String(row.pending),90)}]:[];
    });
  }
  if(!id || !allowed.has(id))return null;
  const task=taskContext(config,id,client,configPath);
  return task?.pending ? task : null;
}
// An Agent can select a reviewed source without replacing the original query with a bare ID.
export function confirmTask(config:CrossmemConfig,query:string,client:string,source:number,revision:number,context:FollowUp={}){
  if(taskIntent(query)!=='lookup')return null;
  const {allowed}=matchingTasks(config.stateDir,query);
  if(!allowed.has(source))return null;
  const task=taskContext(config,source,client);
  if(isContinuation(query)){
    if(context.previousSource!==undefined&&context.previousSource!==source)return null;
    if(context.cwd&&(!isAbsolute(context.cwd)||!existsSync(context.cwd)||
        projectKey(context.cwd)!==projectKey(String(task?.cwd))))return null;
  }
  return task?.pending && task.revision===revision && existsSync(String(task.cwd)) ? task : null;
}
