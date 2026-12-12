import {isContinuation} from '../../handoff/continuation.js';
import type {RecallDetails} from '../../search/retrieval-policy.js';
import { saveProgress } from '../../handoff/outcome.js';
import { confirmTask,findTask } from '../../handoff/task-context.js';
import { checkpoint, openSources, cardPage, stages, history, taskView } from '../../handoff/task-cards.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { CrossmemConfig } from '../../config/schema.js';
import { loadManualHandoff, saveManualHandoff } from '../../handoff/store.js';
import { errorResult, textResult, READ_ONLY_ANNOTATIONS, WRITE_ANNOTATIONS } from '../helpers.js';

export function registerHandoffTools(server: McpServer, config: CrossmemConfig): void {
  const clientName = process.env.CROSSMEM_CLIENT || 'unknown-client';

  server.registerTool('task_list', {
    description:'List single-client and shared task cards for a read-only progress or completion check. Includes completed work. Never updates or runs a task.',
    inputSchema:{limit:z.number().int().min(1).max(20).optional(), offset:z.number().int().min(0).optional(),
      stage:z.enum([...stages,'all']).optional(), query:z.string().max(160).optional()},
  },async ({limit,offset,stage,query})=>textResult(cardPage(config.stateDir,stage,offset,limit??5,query)));
  server.registerTool('task_history', {
    description:'Read a saved task revision, including long evidence omitted from previews. Use source from task_list or task_resume. Defaults to the latest revision. Read in chunks with nextOffset.',
    annotations:READ_ONLY_ANNOTATIONS,
    inputSchema:{source:z.number().int().positive(),field:z.enum(['evidence','pending','title']).default('evidence'),revision:z.number().int().nonnegative().optional(),
      offset:z.number().int().nonnegative().default(0),limit:z.number().int().min(1).max(8000).default(2000)},
  }, async ({source,revision,offset,limit,field})=>{
    const task=taskView(config.stateDir,source,true);
    if(!task)return errorResult('Unknown task');
    const event=history(config.stateDir,source).find(e=>e.revision===(revision??task.revision));
    if(!event)return errorResult('Unknown revision');
    const content=String(field==='title'?task.title:event[field]);
    return textResult({source,revision:event.revision,client:event.client,updated:event.updated,
      field,length:content.length,hasPending:Boolean(event.pending),
      content:content.slice(offset,offset+limit),nextOffset:offset+limit<content.length?offset+limit:null});
  });
  server.registerTool('task_resume', {
    description:'Locate the unfinished task behind a follow-up in any language, or pass # followed by the source number for exact recovery. For short follow-ups supply the working cwd and previousSource from this conversation if known. On miss or review use recover_context and verify evidence. To select, retain the original query and pass confirm with source and current revision. Never act on a candidate alone.',
    annotations:READ_ONLY_ANNOTATIONS,
    inputSchema: {query:z.string().trim().min(1).max(1600),
      cwd:z.string().min(1).optional(),previousSource:z.number().int().positive().optional(),
      confirm:z.object({source:z.number().int().positive(),revision:z.number().int().nonnegative()}).optional()},
  }, async ({query,confirm,cwd,previousSource}) => {
    try {
      const details:RecallDetails={};
      const task = confirm ? confirmTask(config,query,clientName,confirm.source,confirm.revision,{cwd,previousSource})
        : await findTask(config, query, clientName, undefined, details,{cwd,previousSource});
      const next=task?undefined:confirm?'Scope, status or revision changed. Re-read task_resume without confirm.':
        isContinuation(query)?'Verify the current conversation and directory. Do not pick the newest task across projects.':
        details.review?'Verify evidence with task_history or recover_context before confirming.':
        'recover_context(task): retry with alternate terms.';
      return textResult(JSON.stringify({task: task ? {...task, record:undefined} : null,review:details.review,next,degraded:details.degraded}));
    }
    catch{return errorResult('Task lookup failed');}
  });
  server.registerTool('task_progress', {
    description: 'After actually doing work on a resumed task, record the observed result and remaining steps using the source and revision from task_resume. Never use for status inquiries. Empty pending means completed. Each stage is saved locally. When supported by evidence, use separate lines headed Goal, Environment, Cause, Failed attempt, Solution, Verification or Source followed by a colon. Never include credentials.',
    annotations: WRITE_ANNOTATIONS,
    inputSchema: {cwd:z.string().min(1),source:z.number().int().positive(),revision:z.number().int().nonnegative(),
      evidence:z.string().trim().min(1),pending:z.string()},
  }, async ({cwd,source,revision,evidence,pending}) => {
    try { return textResult(await saveProgress(config,clientName,cwd,source,revision,evidence,pending)); }
    catch (err) { return errorResult((err as Error).message); }
  });
  server.registerTool(
    'handoff_save',
    {
      description: 'For NEW unfinished work only. For existing work use task_resume and task_progress, including when closing a task.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        project: z.string().min(1),
        cwd: z.string().optional(),
        summary: z.string().min(1),
        blockers: z.string().optional(),
        next_steps: z.string().min(1),
      },
    },
    async ({ project, cwd, summary, blockers, next_steps }) => {
      try {
        if (cwd) {
          const existing = openSources(config.stateDir,cwd);
          if(existing.length){
            const details:RecallDetails={};
            const match=await findTask(config,summary+' '+next_steps,clientName,undefined,details);
            const candidates=details.review?.candidates.filter(c=>existing.some(t=>t.source===c.source));
            if(candidates?.length && candidates.some(c=>c.title===project || c.title===project+' · '+next_steps.slice(0,80))){
              return textResult({status:'review',candidates,next:'Verify existing work before creating a duplicate.'});
            }
            if(match && existing.some(c=>c.source===match.source)){
              return textResult({status:'existing_task',source:match.source,revision:match.revision,
                card:match.card,cwd:match.cwd,message:'Use task_progress with this source and revision to record verified work. No new checkpoint was created.'});
            }
          }
        }
        const task = cwd && ['codex','antigravity','claude','hermes'].includes(clientName) ? checkpoint(config.stateDir,clientName,cwd,project + ' · ' + next_steps.slice(0,80),[summary,blockers].filter(Boolean).join("\n"),next_steps) : undefined;
        const res = await saveManualHandoff(config.stateDir, {
          taskSource:task?.source,
          project,
          cwd,
          fromClient: clientName,
          summary,
          blockers,
          nextSteps: next_steps,
        });
        return textResult({ status: 'ok', ...res, task });
      } catch (err) {
        return errorResult(`Save handoff failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'handoff_load',
    {
      description: 'Load a per-project handoff state and optionally clear it (plus auto-checkpoints).',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        clear: z.boolean().optional(),
        project: z.string().optional(),
        cwd: z.string().optional(),
      },
    },
    async ({ clear = false, project, cwd }) => {
      try {
        const ttlMs = config.handoff.ttlHours * 60 * 60 * 1000;
        const res = await loadManualHandoff(config.stateDir, {
          clear,
          project,
          cwd,
          consumerClient: clientName,
          ttlMs,
        });
        return textResult(res);
      } catch (err) {
        return errorResult(`Load handoff failed: ${(err as Error).message}`);
      }
    }
  );
}
