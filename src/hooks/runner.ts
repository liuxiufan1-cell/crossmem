#!/usr/bin/env node
import type {RecallDetails} from '../search/retrieval-policy.js';
import {activeModel} from '../search/component.js';
import {isContinuation,readFocus,saveFocus} from '../handoff/continuation.js';
import {taskReference} from '../handoff/task-match.js';
import { findTask, taskContext } from '../handoff/task-context.js';
import { matchingTasks, preview, checkpoint, taskView, taskStage } from '../handoff/task-cards.js';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, resolveConfigPath } from '../config/loader.js';
import type { CrossmemConfig } from '../config/schema.js';
import {
  getSessionLastRequest,
  loadManualHandoff,
  projectKey,
  readAutoCheckpoint,
  recordAutoCheckpoint,
} from '../handoff/store.js';
import { detectProject, ensureProjectProfile } from '../knowledge/service.js';
import {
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

function isDuplicatePrompt(stateDir: string, conversationId: string, promptText: string): boolean {
  if (!conversationId) return false;
  const dedupFile = join(stateDir, 'recall-dedup.json');
  const promptHash = createHash('sha256').update(promptText).digest('hex').slice(0, 16);
  let state: Record<string, { hash: string; ts: number }> = {};
  try {
    if (existsSync(dedupFile)) state = JSON.parse(readFileSync(dedupFile, 'utf8'));
  } catch {
    state = {};
  }
  if (state[conversationId]?.hash === promptHash) return true;
  state[conversationId] = { hash: promptHash, ts: Date.now() };
  const entries = Object.entries(state)
    .sort(([, a], [, b]) => (b.ts || 0) - (a.ts || 0))
    .slice(0, 60);
  try {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(dedupFile, JSON.stringify(Object.fromEntries(entries)), 'utf8');
  } catch {}
  return false;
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

  if (event === 'session-start') {
    const notices: string[] = [];
    if (cwd) {
      const ensured = ensureProjectProfile(config, cwd);
      if (ensured?.created) {
        notices.push(`[新项目自动建档] 已为项目「${ensured.projectName}」创建档案卡（${ensured.relPath}）。`);
        try {
          buildLocalIndex(config);
        } catch {}
      }

      const handoff = await loadManualHandoff(config.stateDir, {
        cwd,
        project: ensured?.projectName,
        ttlMs: config.handoff.ttlHours * 60 * 60 * 1000,
      });
      if (handoff.active && handoff.handoff) {
        const h = handoff.handoff;
        notices.push(
          `[跨端接力棒] 来自 ${h.fromClient}（项目：${h.project}）：\n- 进度：${preview(h.summary)}\n- 卡点：${preview(h.blockers || '无')}\n- 下一步：${preview(h.nextSteps)}`
        );
      } else if (detectProject(cwd)) {
        const auto = readAutoCheckpoint(config.stateDir, projectKey(cwd), client, payload, {
          force: false,
          maxAgeMs: config.handoff.autoTtlHours * 60 * 60 * 1000,
        });
        if (auto) notices.push(auto);
      }
    }

    const recentMems = getRecentProjectMemories(config.stateDir, {
      projectKey: projTarget.projectKey,
      projectName: projTarget.projectName,
      limit: 4,
      excludeSessionId: sessionId,
    }).filter(m=>{
      const task=taskView(config.stateDir,m.id);
      return !task || taskStage(String(task.pending),String(task.updated))==='active';
    });
    if (!config.search.compactRecall && !activeModel(config) && recentMems.length > 0) {
      const lines = recentMems.map((m) => {
        const day = m.createdAt.slice(0, 10);
        return `- [${day} | ${m.client}] **${m.title}**：${m.summary}`;
      });
      notices.push(`[CrossMem 项目近期记忆（${projTarget.projectName}）]\n${lines.join('\n')}`);
    }

    try {
      const updateNotice = await processSessionStartUpdate(config, { configPath });
      if (updateNotice) notices.push(updateNotice);
    } catch {}

    return notices.length ? formatHookOutput(client, 'session-start', notices.join('\n\n')) : {};
  }

  if (event === 'stop') {
    if (cwd && detectProject(cwd)) {
      try {
        recordAutoCheckpoint(
          config.stateDir,
          projectKey(cwd),
          client,
          payload,
          'stop',
          config.handoff.autoTtlHours * 60 * 60 * 1000
        );
      } catch {}
    }

    try {
      const replyText = String(
        payload.last_assistant_message ??
          payload.lastAssistantMessage ??
          payload.assistantMessage ??
          payload.response ??
          ''
      ).trim();
      let requestText = String(payload.lastUserInput ?? payload.prompt ?? payload.user_prompt ?? '').trim();
      if (!requestText && cwd) {
        requestText = getSessionLastRequest(config.stateDir, projectKey(cwd), client, sessionId);
      }
      if (replyText || requestText) {
        const next = replyText.match(/(?:^|\n)\s*(?:下一步|待验证|Next step|次の作業)[：:]\s*([^\n]+)/i)?.[1]?.trim();
        if (next && cwd && detectProject(cwd) && !/^(?:无|なし|none|完了)(?:[。.!！]|$)/i.test(next)) {
          const focus=readFocus(config.stateDir,client,cwd,sessionId);
          // Progress on a referenced task belongs to task_progress. A concluding
          // "next step" line must not fork a new task or overwrite a newer revision.
          if(!focus && !taskReference(requestText).present && !isContinuation(requestText)){
            const {source}=checkpoint(config.stateDir,client,cwd,requestText || next,replyText,next);
            const row=taskView(config.stateDir,source);
            if(row?.pending)saveFocus(config.stateDir,client,cwd,sessionId,{source,revision:Number(row.revision)});
            return {};
          }
        }
        recordTurnMemory(config.stateDir, {
          cwd,
          projectName: projTarget.projectName,
          client,
          sessionId,
          request: requestText,
          reply: replyText,
        });
      }
    } catch {}

    return {};
  }

  const query = String(payload.lastUserInput ?? payload.prompt ?? payload.user_prompt ?? '').trim();
  if (!query) return {};
  if (event === 'pre-invocation') {
    const convId = String(payload.conversationId || '');
    if (isDuplicatePrompt(config.stateDir, convId, query)) return {};
  }

  const proj = cwd ? detectProject(cwd) : null;
  let previous = '';
  if (proj) {
    if (/^(继续上次|接着上次|接手上次|继续之前)/.test(query)) {
      previous = readAutoCheckpoint(config.stateDir, projectKey(cwd), client, payload, { force: true });
    }
    try {
      recordAutoCheckpoint(
        config.stateDir,
        projectKey(cwd),
        client,
        payload,
        event,
        config.handoff.autoTtlHours * 60 * 60 * 1000
      );
    } catch {}
  }

  // Only hook events with a real session ID can retain an explicit task across turns.
  const focused=(source?:number,revision?:number)=>{
    try{
      saveFocus(config.stateDir,client,cwd,sessionId,
        source!==undefined&&revision!==undefined?{source,revision}:undefined);
    }catch{ /* Cursor failure must not discard a valid retrieval. */ }
  };
  if(taskReference(query).present||isContinuation(query)){
    const details:RecallDetails={};
    const task=await findTask(config,query,client,configPath,details,{cwd,session:sessionId});
    if(task){
      focused(Number(task.source),Number(task.revision));
      return formatHookOutput(client,event,JSON.stringify({...task,record:undefined}));
    }
    if(taskReference(query).present)focused();
    else if(previous&&!details.review&&!readFocus(config.stateDir,client,cwd,sessionId)){
      return formatHookOutput(client,event,previous);
    }
    if(details.review)return formatHookOutput(client,event,JSON.stringify({review:details.review,next:'Verify the task before continuing.'}));
    return {};
  }
  focused();
  const compact = config.search.compactRecall || Boolean(activeModel(config));
  if (compact && activeModel(config)) {
    try {
    const { semanticRecall } = await import('../search/local-semantic.js');
    let sourceId: number | undefined;
    const details:RecallDetails={};
    let recall = await semanticRecall(config, query, id => { sourceId = id; },undefined,'mixed',details);
    if(!recall && details.review){
      return formatHookOutput(client,event,JSON.stringify({review:details.review,next:'Verify via recover_context. Do not execute a candidate.'}));
    }
    if (sourceId) {
      const task = taskContext(config,sourceId,client,configPath);
      if (task?.pending) {
        focused(Number(task.source),Number(task.revision));
        const {record, ...progress}=task;
        recall=JSON.stringify(progress);
      }
    }
    const context = [previous, recall].filter(Boolean).join('\n');
    if(context)return formatHookOutput(client,event,context);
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
  const recallBlock = hits.length
    ? `[CrossMem 知识召回] 以下条目可能与当前问题相关：\n${hits
        .map((h) => `- 《${h.title}》（${h.relPath} | ${h.evidenceStatus}）：${h.summary}`)
        .join('\n')}`
    : '';

  let memHits:ReturnType<typeof searchSessionMemories>=[];
  try{
    const {all}=matchingTasks(config.stateDir,query);
    memHits=searchSessionMemories(config.stateDir,query,{
      projectKey:projTarget.projectKey,projectName:projTarget.projectName,limit:3,
    }).filter(r=>!all.has(r.id));
  }catch{ /* An unavailable memory index must not discard independent notes. */ }
  if (compact) {
    // Retrieve extra context only once the user has supplied a topic.
    const notes = hits.filter(hit => hit.evidenceStatus === 'verified' || hit.score >= hits[0].score * 0.55);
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
    const evidence = notes.map(hit => `[${hit.relPath} | ${hit.evidenceStatus}] ${hit.summary}`);
    const memories = memHits.filter(hit =>
      !notes.some(note => note.summary.includes(hit.summary))
    ).map(hit => `[${hit.projectName} · ${hit.title} · #${hit.id}] ${hit.summary}`);
    const text = [previous, ...evidence, ...memories].filter(Boolean).join('\n');
    return text ? formatHookOutput(client, event, text) : {};
  }
  const memoryBlock = memHits.length
    ? `[CrossMem 历史记忆召回] 以下过往对话精简记忆可能相关：\n${memHits
        .map((m) => `- [${m.createdAt.slice(0, 10)} | ${m.client} | ${m.projectName}] **${m.title}**：${m.summary}`)
        .join('\n')}`
    : '';

  const text = [previous, recallBlock, memoryBlock].filter(Boolean).join('\n\n');
  return text ? formatHookOutput(client, event, text) : {};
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
