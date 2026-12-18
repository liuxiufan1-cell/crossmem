#!/usr/bin/env node
import type {RecallDetails} from '../search/retrieval-policy.js';
import {activeModel} from '../search/component.js';
import {isContinuation,readFocus,saveFocus,continuationSource} from '../handoff/continuation.js';
import {taskReference} from '../handoff/task-match.js';
import {antigravityReply} from './antigravity-stop.js';
import { selection,followUpRequest,progressReport,statusRequest,workRequest,currentStatus,explicitHandoff,checkSubject,matchesCheck } from '../handoff/dialogue.js';
import {captureTurn} from '../knowledge/lessons.js';
import {outcomeVersions,semanticHit,type Hit} from '../search/outcome-versions.js';
import {splitQuery} from '../search/retrieval-policy.js';
import {renderRecall,smallTalk,contextOnly,needsFreshPreview,checkpointExcerpt,labeledExcerpt,type Excerpt} from './recall.js';
import {captureUsage,usageStart} from '../handoff/client-usage.js';
import {localReceipt} from '../handoff/usage.js';
import { saveProgress } from '../handoff/outcome.js';
import { findTask, taskContext, sameTitleReview,taskIntent } from '../handoff/task-context.js';
import { matchingTasks, openSources, preview, checkpoint, taskView, taskStage } from '../handoff/task-cards.js';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, resolveConfigPath } from '../config/loader.js';
import type { CrossmemConfig } from '../config/schema.js';
import {
  repeatedInvocation,
  recallCache,
  unfinishedTurns,
  previousOffer,
  sessionTurn,
  loadManualHandoff,
  projectKey,
  readAutoCheckpoint,
  recordAutoCheckpoint,
} from '../handoff/store.js';
import { detectProject, ensureProjectProfile } from '../knowledge/service.js';
import {
  redactCredentials,
  getRecentProjectMemories,
  normalizeProjectTarget,
  recordTurnMemory,
  searchSessionMemories,
} from '../memory/store.js';
import { buildLocalIndex, searchLocalKnowledge } from '../storage/index-db.js';
import {
  compareSemver,
  inspectGitRepo,
  readPackageVersion,
  readUpdateState,
  resolveRepoDir,
  writeUpdateState,
} from '../updater/service.js';

function getArg(flag: string): string {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : '';
}

function readStdinText(): string {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

export function formatHookOutput(client: string, event: string, text: string): Record<string, unknown> {
  if (!text) return {};
  if (client === 'antigravity' || event === 'pre-invocation') {
    return {
      injectSteps: [{ systemMessage: { systemMessage: text } }],
    };
  }
  return {
    hookSpecificOutput: {
      hookEventName: event === 'session-start' ? 'SessionStart' : 'UserPromptSubmit',
      additionalContext: text,
    },
  };
}

export interface SessionStartUpdateOptions {
  configPath?: string;
  repoDir?: string;
  spawnBackground?: (args: string[]) => void;
}

function defaultSpawnUpdateCli(args: string[], repoDir: string): void {
  if (process.env.CROSSMEM_DISABLE_UPDATE_CHECK === '1') return;
  const cliPath = join(repoDir, 'dist', 'src', 'cli', 'update.js');
  if (!existsSync(cliPath)) return;
  try {
    const child = spawn(process.execPath, [cliPath, ...args], {
      cwd: repoDir,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
  } catch {
    // Best-effort background trigger
  }
}

/**
 * Zero-blocking SessionStart update check & optional background auto-apply.
 * Only reads local update-state.json synchronously; spawns detached CLI when needed.
 */
export async function processSessionStartUpdate(
  config: CrossmemConfig,
  options: SessionStartUpdateOptions = {}
): Promise<string> {
  if (!config.update?.enabled) return '';

  const repoDir = resolveRepoDir(options.repoDir);
  const currentVersion = readPackageVersion(repoDir);
  const state = readUpdateState(config.stateDir);
  const intervalMs = (config.update.checkIntervalHours ?? 24) * 3600 * 1000;
  const launch = options.spawnBackground ?? ((args: string[]) => defaultSpawnUpdateCli(args, repoDir));
  const triggerBg = (args: string[]) =>
    launch([...args, '--config', options.configPath ?? resolveConfigPath()]);

  const lastCheckedMs = state?.lastCheckedAt ? Date.parse(state.lastCheckedAt) : NaN;
  const cacheExpired =
    !state ||
    !Number.isFinite(lastCheckedMs) ||
    Date.now() - lastCheckedMs >= intervalMs ||
    state.currentVersion !== currentVersion;

  if (cacheExpired) {
    triggerBg(['--check', '--quiet']);
  }

  if (
    state?.updateAvailable &&
    state.latestVersion &&
    compareSemver(state.latestVersion, currentVersion) > 0
  ) {
    if (config.update.autoApply) {
      const gitInfo = inspectGitRepo(repoDir);
      const lastAttemptMs = state.lastAutoApplyAttemptAt ? Date.parse(state.lastAutoApplyAttemptAt) : NaN;
      const attemptCooldownOk = !Number.isFinite(lastAttemptMs) || Date.now() - lastAttemptMs >= 3600 * 1000;
      if (gitInfo.isGitRepo && gitInfo.workingTreeClean && attemptCooldownOk) {
        try {
          await writeUpdateState(config.stateDir, {
            ...state,
            lastAutoApplyAttemptAt: new Date().toISOString(),
          });
        } catch {}
        triggerBg(['--apply', '--quiet']);
        return `[CrossMem 自动更新] 发现新版本 v${state.latestVersion}（当前 v${currentVersion}），已在后台启动自动更新；完成后请重启客户端使新版本生效。`;
      }
    }
    return `[CrossMem 发现新版本] 当前 v${currentVersion} → 最新 v${state.latestVersion}（可在设置中心一键更新，或运行 npm run update）。`;
  }

  return '';
}

export async function runHook(
  client: string,
  event: string,
  payload: Record<string, any>,
  config: CrossmemConfig = loadConfig(),
  configPath?: string
): Promise<Record<string, unknown>> {
  const cwd = String(payload.cwd || payload.workspacePaths?.[0] || '');
  const sessionId = String(payload.session_id || payload.conversationId || payload.sessionId || '').trim();
  const projTarget = normalizeProjectTarget(cwd, String(payload.project || ''));

  const scope={state:config.stateDir,project:projectKey(cwd),client,session:sessionId,start:event==='session-start'};
  const send=async(parts:Excerpt[],limit=800,task?:NonNullable<ReturnType<typeof taskContext>>,fresh=false,localStop=false)=>
    formatHookOutput(client,event,await renderRecall({...scope,localStop},parts,limit,task,fresh));

  if(event==='post-compact'){
    // Compaction invalidates visibility, not the identity of the active task.
    recallCache(scope.state,scope.project,client,sessionId,true);
    return {};
  }
  if (event === 'session-start') {
    recallCache(scope.state,scope.project,client,sessionId,true);
    const notices: Excerpt[] = [];
    if (cwd) {
      const ensured = ensureProjectProfile(config, cwd);
      if (ensured?.created) {
        notices.push({text:`[新项目自动建档] 已为项目「${ensured.projectName}」创建档案卡（${ensured.relPath}）。`});
        try {
          buildLocalIndex(config);
        } catch {}
      }

      let available=true;
      try{
        const interrupted=unfinishedTurns(config.stateDir,cwd,config.handoff.autoTtlHours*3600000);
        if(interrupted.length)notices.unshift({safety:true,text:'[可能中断或仍在其他会话执行，请先核对，勿自动运行] '+JSON.stringify(interrupted)});
      }catch{available=false;}
      const handoff = await loadManualHandoff(config.stateDir, {
        cwd,
        project: ensured?.projectName,
        ttlMs: config.handoff.ttlHours * 60 * 60 * 1000,
      });
      if (handoff.active && handoff.handoff) {
        const h = handoff.handoff;
        const heading=`[跨端接力棒] 来自 ${h.fromClient}（项目：${h.project}）：`;
        notices.unshift({safety:true,text:heading+'\n- 卡点：'+preview(h.blockers||'无')+'\n- 下一步：'+preview(h.nextSteps)});
        notices.push({text:'- 进度：'+preview(h.summary)});
      }else if(available && detectProject(cwd)){
        try{
          const auto=readAutoCheckpoint(config.stateDir,scope.project,client,payload,{
            maxAgeMs:config.handoff.autoTtlHours*3600000,
          });
          if(auto)notices.push(checkpointExcerpt(auto));
        }catch{available=false;}
      }
      if(!available)notices.unshift({safety:true,text:'[CrossMem] 自动断点不可用，接续前请核验任务编号与最新状态。'});
    }

    const recentMems = config.search.compactRecall || activeModel(config) ? [] : getRecentProjectMemories(config.stateDir, {
      projectKey: projTarget.projectKey,
      projectName: projTarget.projectName,
      limit: 4,
      excludeSessionId: sessionId,
    }).filter(m=>{
      const task=taskView(config.stateDir,m.id);
      return !task || taskStage(String(task.pending),String(task.updated))==='active';
    });
    if (recentMems.length > 0) {
      for(const m of recentMems){
        const label=`[CrossMem 项目近期记忆（${projTarget.projectName}）] [${m.createdAt.slice(0,10)} | ${m.client}] ${m.title}：`;
        notices.push({...labeledExcerpt('memory:'+m.id,label,m.summary),content:JSON.stringify([m.title,m.summary])});
      }
    }

    try {
      const updateNotice = await processSessionStartUpdate(config, { configPath });
      if (updateNotice) notices.push({text:updateNotice});
    } catch {}

    return send(notices);
  }

  if (event === 'stop') {
    if(client==='antigravity' && sessionId)repeatedInvocation(config.stateDir,projectKey(cwd),sessionId);
    // Reading usage is independent of whether a task can be recorded. An
    // unsuccessful tool request can still have consumed a model response.
    if(cwd&&sessionId&&payload.fullyIdle!==false&&(!payload.rootConversationId||payload.rootConversationId===sessionId)){
      try{
        const active=sessionTurn(scope.state,scope.project,client,sessionId);
        const started=active&&!active.answered?active.updated:usageStart(scope.state,client,sessionId,scope.project,false);
        if(started&&started<=Date.now()&&Date.now()-started<=config.handoff.autoTtlHours*3600000){
          captureUsage(scope.state,client,{...payload,crossmemStartedAt:started});
        }
      }catch{/* Discard unknown measurements; still attempt the ordinary Stop. */}
    }
    if(client==='antigravity'&&(payload.fullyIdle===false || payload.error || payload.continuationActive ||
      (payload.terminationReason&&!['NO_TOOL_CALL','TERMINAL_STEP_TYPE'].includes(payload.terminationReason)) ||
      (payload.rootConversationId&&payload.rootConversationId!==sessionId)))return {};
    try {
      const checkpointTurn=sessionTurn(scope.state,scope.project,client,sessionId);
      const requestText=String(payload.lastUserInput ?? payload.prompt ?? payload.user_prompt ?? checkpointTurn?.request ?? '').trim();
      const paired=Boolean(checkpointTurn&&!checkpointTurn.answered&&checkpointTurn.request===requestText&&checkpointTurn.updated<=Date.now()
        && Date.now()-checkpointTurn.updated<=config.handoff.autoTtlHours*3600000);
      const project=cwd&&detectProject(cwd);
      const direct=payload.last_assistant_message??payload.lastAssistantMessage??payload.assistantMessage??payload.response;
      let replyText=typeof direct==='string'?direct.trim():'';
      if(!replyText&&client==='antigravity'&&project&&sessionId===payload.conversationId&&paired&&checkpointTurn){
        replyText=antigravityReply(payload,requestText,checkpointTurn.updated);
      }
      if(!replyText)return {};
      if(project&&(!checkpointTurn||paired)){
        try{
          recordAutoCheckpoint(scope.state,scope.project,client,{...payload,last_assistant_message:replyText},
            'stop',config.handoff.autoTtlHours*3600000);
        }catch{/* A failed cursor write does not erase the observed answer. */}
      }
      if(project && sessionId && requestText && !statusRequest(requestText)){
        const report=progressReport(replyText);
        const focus=readFocus(config.stateDir,client,cwd,sessionId);
        const ref=taskReference(requestText);
        const check=checkSubject(requestText);
        const action=workRequest(requestText);
        const recheck=Boolean(focus&&check&&check.length>=4);
        // Only pair the observed prompt with this session. A concurrent or explicit
        // receipt always wins. Never turn a guessed completion into an empty pending.
        if(paired && (action||recheck) && focus && report.progress && (!ref.present||ref.source===focus.source||ref.card)){
          const row=taskView(config.stateDir,focus.source,true);
          if(row?.pending && (action||check&&matchesCheck(check,String(row.title),String(row.pending)))
            && (!ref.card||String(row.card).toLowerCase()===ref.card) && !row.plan.blockedBy.length && row.revision===focus.revision && projectKey(String(row.cwd))===projectKey(cwd)
            && (!report.end || report.verified)){
            const pending=report.pending || (report.end?'确认完成':String(row.pending));
            if(row.evidence===redactCredentials(replyText).trim() && row.pending===pending)return {};
            const result=await saveProgress(config,client,cwd,focus.source,focus.revision,replyText,pending);
            if(!result.replayed)localReceipt(config.stateDir,focus.source);
            return {};
          }
        }
        // Unresolved follow-ups must never fork an existing task.
        if((!checkpointTurn||paired) && !focus && !check && !ref.present && !explicitHandoff(requestText) && !followUpRequest(requestText) && taskIntent(requestText)!=='related'
          && report.pending && (report.explicit || (paired && action && report.progress))
          && !sameTitleReview(config.stateDir,cwd,requestText).length){
          const {source}=checkpoint(config.stateDir,client,cwd,requestText,replyText,report.pending);
          const row=taskView(config.stateDir,source);
          if(row?.pending){
            localReceipt(config.stateDir,source);
            saveFocus(config.stateDir,client,cwd,sessionId,{source,revision:Number(row.revision)});
          }
          return {};
        }
      }
      const turn=recordTurnMemory(config.stateDir, {
        cwd,
        projectName: projTarget.projectName,
        client,
        sessionId,
        request: requestText,
        reply: replyText,
      });
      if(turn.id&&turn.title&&requestText&&replyText&&!taskReference(requestText).present
        && !readFocus(config.stateDir,client,cwd,sessionId)){
        captureTurn(config,turn.id,client,turn.title,requestText,replyText);
      }
    } catch {}

    return {};
  }

  const query = String(payload.lastUserInput ?? payload.prompt ?? payload.user_prompt ?? '').trim();
  if (!query) return {};
  if (event === 'pre-invocation') {
    const convId = String(payload.conversationId || '');
    if (repeatedInvocation(config.stateDir,projectKey(cwd),convId||sessionId,query))return {};
  }

  const proj = cwd ? detectProject(cwd) : null;
  let previous = '';
  let reuseAnswer=false;
  let checkpointed=false;
  const choices=selection(query);
  let offer:ReturnType<typeof previousOffer>;
  if (proj) {
    if (/^(继续上次|接着上次|接手上次|继续之前)/.test(query)) {
      try{previous=readAutoCheckpoint(config.stateDir,scope.project,client,payload,{force:true});}
      catch{/* A verified task can still be selected independently. */}
    }
    try {
      if(sessionId&&contextOnly(query)&&payload.context_lost!==true){
        reuseAnswer=Boolean(sessionTurn(config.stateDir,scope.project,client,sessionId)?.answered);
      }
      if(choices.length)offer=previousOffer(config.stateDir,projectKey(cwd),client,sessionId,config.handoff.autoTtlHours*3600000);
      recordAutoCheckpoint(
        config.stateDir,
        projectKey(cwd),
        client,
        payload,
        event,
        config.handoff.autoTtlHours * 60 * 60 * 1000
      );
      checkpointed=Boolean(sessionId);
    } catch {}
  }

  if(!checkpointed&&sessionId&&cwd&&(payload.transcript_path||payload.transcriptPath)){
    usageStart(scope.state,client,sessionId,scope.project,true);
  }
  if(smallTalk(query)||reuseAnswer)return {};
  const fresh=needsFreshPreview(query)||payload.context_lost===true;
  const reviewOutput=(message:object)=>send([{safety:true,text:JSON.stringify(message)}]);
  // Only hook events with a real session ID can retain an explicit task across turns.
  const focused=(source?:number,revision?:number)=>{
    try{
      saveFocus(config.stateDir,client,cwd,sessionId,
        source!==undefined&&revision!==undefined?{source,revision}:undefined);
    }catch{ /* Cursor failure must not discard a valid retrieval. */ }
  };
  const subject=checkSubject(query);
  const taskOutput=(task:NonNullable<ReturnType<typeof taskContext>>,recheck=false)=>{
    focused(Number(task.source),Number(task.revision));
    let localStop=false;
    if(checkpointed&&task.stage==='active'&&(workRequest(query)||recheck)&&!task.plan.blockedBy.length
      &&scope.project===projectKey(String(task.cwd))){
      try{
        const turn=sessionTurn(scope.state,scope.project,client,sessionId);
        const focus=readFocus(scope.state,client,cwd,sessionId);
        localStop=Boolean(turn&&!turn.answered&&turn.request===query&&focus?.source===task.source&&focus?.revision===task.revision);
      }catch{/* No reliable pairing: never advertise local capture. */}
    }
    return send([],800,task,fresh,localStop);
  };
  if(currentStatus(query)&&proj){
    const details:RecallDetails={};
    try{
      const {allowed}=matchingTasks(scope.state,query);
      const source=continuationSource(scope.state,client,{cwd,session:sessionId},allowed,details,3);
      const task=source===undefined?null:taskContext(config,source,client,configPath);
      if(task?.stage==='active'&&projectKey(String(task.cwd))===scope.project){
        return send([],800,task,fresh);
      }
      if(details.review)return reviewOutput({review:details.review,next:'Read-only. Do not choose a candidate.'});
    }catch{return reviewOutput({degraded:true,next:'Verify current task before reporting status.'});}
    return {};
  }
  if(explicitHandoff(query)){
    focused();
    try{
      const {active,handoff}=await loadManualHandoff(scope.state,{cwd,ttlMs:config.handoff.ttlHours*3600000});
      if(active&&handoff?.taskSource&&Date.parse(handoff.createdAt)<=Date.now()&&scope.project&&projectKey(handoff.cwd)===scope.project){
        const task=taskContext(config,handoff.taskSource,client,configPath);
        if(task?.stage==='active'&&projectKey(String(task.cwd))===scope.project&&!handoff.blockers.trim()){
          return taskOutput(task);
        }
      }
    }catch{/* Never fall back to a different task on an invalid handoff. */}
    return reviewOutput({review:{reason:'insufficient',candidates:[]},next:'Verify handoff and blockers before resuming.'});
  }
  if(taskIntent(query)!=='lookup'){
    focused();
    return reviewOutput({intent:taskIntent(query),next:'Keep new work separate. Verify any relationship before saving.'});
  }
  // Never break a tie using recency. Scoped rechecks also require a
  // matching, current session cursor and the normal project/feature filters.
  if(subject&&subject.length>=4&&proj&&sessionId&&!taskReference(query).present){
    try{
      const focus=readFocus(scope.state,client,cwd,sessionId);
      if(focus){
        const matches=openSources(scope.state,cwd,true).filter(r=>matchesCheck(subject,String(r.title),String(r.pending)));
        if(matches.length>1){
          focused();
          const candidates=matches.slice(0,3).map(r=>({source:r.source,revision:r.revision,title:preview(String(r.title),100),pending:preview(String(r.pending),100)}));
          return reviewOutput({review:{reason:'ambiguous',candidates},next:'Verify the intended task. Never infer a choice from recency.'});
        }
        if(matches.length===1&&matches[0].source===focus.source&&matchingTasks(scope.state,query).allowed.has(focus.source)){
          const task=taskContext(config,focus.source,client,configPath);
          if(task?.stage==='active'&&task.revision===focus.revision)return taskOutput(task,true);
        }
      }
    }catch{/* Fall through to ordinary retrieval. */}
  }
  const offered=offer?selection(String(offer.reply)):[];
  if(offer && !taskReference(query).present && choices.every(label=>offered.includes(label))){
    const source=Number(offer.source);
    const task=taskContext(config,source,client,configPath);
    if(task?.stage==='active' && task.revision===offer.revision && projectKey(String(task.cwd))===projectKey(cwd)
      && matchingTasks(config.stateDir,query).allowed.has(source)){
      return taskOutput(task);
    }
  }
  const followUp=followUpRequest(query);
  if(taskReference(query).present||(proj && (followUp||workRequest(query)))||isContinuation(query)){
    if(!isContinuation(query))focused();
    const details:RecallDetails={};
    let task;
    try{
      task=await findTask(config,query,client,configPath,details,{cwd,session:sessionId,dialogueOnly:!followUp});
    }catch{
      return reviewOutput({degraded:true,next:'Task selection unavailable. Verify the task source and current state before resuming.'});
    }
    if(task){
      return taskOutput(task);
    }
    if(taskReference(query).present)focused();
    else if(previous&&!details.review&&!readFocus(config.stateDir,client,cwd,sessionId)){
      return send([checkpointExcerpt(previous)]);
    }
    if(details.review)return reviewOutput({review:details.review,next:'Verify the task before continuing.'});
    if(isContinuation(query)||taskReference(query).present)return {};
  }
  focused();
  if(proj){
    const same=sameTitleReview(config.stateDir,cwd,query);
    if(same.length>1)return reviewOutput({review:{reason:'conflict',candidates:same.slice(0,3).map(r=>({...r,pending:preview(r.pending,110)}))}});
  }
  const complex=splitQuery(query,2).length>1;
  const knowledgeOutput=(hits:Hit[],memories:Excerpt[])=>{
    const notes=outcomeVersions(config,hits,query,Math.max(hits.length,3));
    const parts=notes.map(h=>labeledExcerpt('note:'+h.relPath,
      `[CrossMem 知识召回] [${h.relPath} | ${h.evidenceStatus}] `,h.summary));
    if(previous)parts.unshift(checkpointExcerpt(previous));
    return send([...parts,...memories],previous?800:complex?600:300,undefined,fresh);
  };
  const compact = config.search.compactRecall || Boolean(activeModel(config));
  if (compact && activeModel(config)) {
    try {
    const { semanticRecall } = await import('../search/local-semantic.js');
    let sourceId: number | undefined;
    const details:RecallDetails={};
    const notes:Hit[]=[];
    const recall = await semanticRecall(config, query, id => { sourceId = id; },
      (note,score)=>notes.push(semanticHit(note,score,config.search.maxCharsPerItem)),'mixed',details);
    if(!recall && details.review){
      return reviewOutput({review:details.review,next:'Verify only relevant conflicts. Do not execute a candidate.'});
    }
    if (sourceId) {
      const task = taskContext(config,sourceId,client,configPath);
      if (task?.pending) {
        return taskOutput(task);
      }
    }
    if(previous||recall)return knowledgeOutput(notes,recall&&!notes.length?[{key:'memory:'+sourceId,text:recall}]:[]);
    // No vector hit: try local full-text evidence before asking the Agent to recover.
    if(!details.inspection)return {};
    } catch { /* Local component unavailable: retain keyword recall. */ }
  }
  const clauses = query.split(/[，,、；;？?]|以及|それから/).map(s => s.trim()).filter(s => s.length >= 2);
  const expand = compact && clauses.length > 1;
  const lookup=(q:string,limit:number)=>{
    try{return searchLocalKnowledge(config,q,{limit,projectName:proj?.projectName||'',allowShortQuery:q!==query});}
    catch{return [];}
  };
  const hits=lookup(query,expand?6:3);
  let memHits:ReturnType<typeof searchSessionMemories>=[];
  try{
    const {all}=matchingTasks(config.stateDir,query);
    memHits=searchSessionMemories(config.stateDir,query,{
      projectKey:projTarget.projectKey,projectName:projTarget.projectName,limit:3,
    }).filter(r=>!all.has(r.id));
  }catch{ /* An unavailable memory index must not discard independent notes. */ }
  let notes=hits;
  if (compact) {
    // Retrieve extra context only once the user has supplied a topic.
    notes = hits.filter(hit => hit.evidenceStatus === 'verified' || hit.score >= hits[0].score * 0.55);
    if (expand) {
      const seen = new Set(notes.map(hit => hit.relPath + '\\n' + hit.summary));
      for (const clause of clauses.slice(0, 4)) {
        const extra=lookup(clause,3);
        for (const hit of extra) {
          const key = hit.relPath + '\\n' + hit.summary;
          if (hit.evidenceStatus === 'verified' && !seen.has(key)) {
            notes.push(hit);
            seen.add(key);
          }
        }
      }
    }
  }
  const memories=memHits.filter(hit=>!notes.some(note=>note.summary.includes(hit.summary)))
    .map(hit=>({...labeledExcerpt('memory:'+hit.id,
      `[CrossMem 历史记忆召回] [${hit.projectName} · ${hit.title} · #${hit.id}] `,hit.summary),
      content:JSON.stringify([hit.title,hit.summary])}));
  return knowledgeOutput(notes,memories);
}

const isMain = process.argv[1]?.replaceAll('\\', '/').endsWith('/hooks/runner.js') ||
  process.argv[1]?.replaceAll('\\', '/').endsWith('/hooks/runner.ts');

if (isMain) {
  try {
    const client = getArg('--client') || 'antigravity';
    const event = getArg('--event') || 'user-prompt';
    const explicitConfig = getArg('--config') || undefined;
    const configPath = resolve(explicitConfig || resolveConfigPath());
    const raw = readStdinText();
    const payload = raw.trim() ? JSON.parse(raw) : {};
    const out = await runHook(client, event, payload, loadConfig(explicitConfig), configPath);
    process.stdout.write(JSON.stringify(out) + '\n');
  } catch {
    process.stderr.write('CrossMem hook failed: check the configuration path and hook input.\n');
    process.exitCode = 1;
    process.stdout.write('{}\n');
  }
}
