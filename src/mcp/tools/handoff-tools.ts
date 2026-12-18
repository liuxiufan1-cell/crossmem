import {isContinuation} from '../../handoff/continuation.js';
import type {RecallDetails} from '../../search/retrieval-policy.js';
import {agentReceipt} from '../../handoff/usage.js';
import { saveProgress } from '../../handoff/outcome.js';
import { editInput,editTask } from '../../handoff/task-edit.js';
import { planInput } from '../../handoff/task-plan.js';
import { confirmTask,findTask,taskIntent,sameTitleReview,taskPreviewResult } from '../../handoff/task-context.js';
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
      reason:event.reason,plan:event.plan?JSON.parse(String(event.plan)):undefined,corrected:!!event.corrected,
      field,length:content.length,hasPending:Boolean(event.pending),
      content:content.slice(offset,offset+limit),nextOffset:offset+limit<content.length?offset+limit:null});
  });
  server.registerTool('task_resume', {
    description:'Resolve missing task state or #source. Skip ordinary follow-ups and verified matches this turn. Pass cwd and previousSource if known. Confirm only a verified unique candidate with the original query and revision.',
    annotations:READ_ONLY_ANNOTATIONS,
    inputSchema: {query:z.string().trim().min(1).max(1600),
      cwd:z.string().min(1).optional(),previousSource:z.number().int().positive().optional(),
      known:z.string().max(64).optional().describe('Copy only from a visible full preview. If unchanged but the preview is missing, retry without known.'),
      confirm:z.object({source:z.number().int().positive(),revision:z.number().int().nonnegative()}).optional()},
  }, async ({query,confirm,cwd,previousSource,known}) => {
    try {
      const details:RecallDetails={};
      const task = confirm ? confirmTask(config,query,clientName,confirm.source,confirm.revision,{cwd,previousSource})
        : await findTask(config, query, clientName, undefined, details,{cwd,previousSource});
      const intent=taskIntent(query);
      const next=intent!=='lookup'?'Create separate work with handoff_save and the verified relationship, never modify the referenced card.':
        task?.plan.blockedBy.length?'Review unfinished prerequisites before proceeding.':
        task?undefined:confirm?'Scope, status or revision changed. Re-read task_resume without confirm.':
        isContinuation(query)?'Verify the current conversation and directory. Do not pick the newest task across projects.':
        details.review?'Verify candidates with task_history before confirming. Use recover_context only if essential evidence is missing or conflicting.':
        'Use recover_context only if the request needs missing task history.';
      return textResult(JSON.stringify({intent:intent!=='lookup'?intent:task?'continue':details.review?'review':'unknown',task: task ? taskPreviewResult(task,known) : null,review:details.review,next,degraded:details.degraded}));
    }
    catch{return errorResult('Task lookup failed');}
  });
  server.registerTool('task_edit',{
    description:'Adjust task priority or relationships, or apply an explicit user correction. Preserve omitted fields. Use a non-empty pending to reopen a closed card. Supply full replacements, never previews.',
    annotations:WRITE_ANNOTATIONS,
    inputSchema:{...editInput.shape,cwd:z.string().min(1)},
  },async ({cwd,...input})=>{
    try{return agentReceipt(config.stateDir,input.source,{cwd,...input},await editTask(config,clientName,input,cwd));}
    catch(err){return errorResult((err as Error).message);}
  });
  server.registerTool('task_progress', {
    description: 'Leave routine checks and progress to working Stop hooks. Save NEW evidence for critical decisions, failures, formal handoffs, completion or required fallback. Omit pending if unchanged. Empty pending explicitly closes the task. Use detail for note paths. Never send secrets or record a status inquiry.',
    annotations: WRITE_ANNOTATIONS,
    inputSchema: {cwd:z.string().min(1),source:z.number().int().positive(),revision:z.number().int().nonnegative(),
      evidence:z.string().trim().min(1),pending:z.string().optional(),detail:z.boolean().optional()},
  }, async args => {
    try {
      const {cwd,source,revision,evidence,detail}=args;
      let pending=args.pending;
      if(pending===undefined){
        const row=taskView(config.stateDir,source,true);
        // Resolve omitted text at the observed revision. recordWork can then
        // recognize an exact retry, and rejects any different stale write.
        const observed=row?.revision===revision?row:history(config.stateDir,source).find(e=>e.revision===revision);
        if(!observed?.pending)throw Error('Task changed. Read the latest revision.');
        pending=String(observed.pending);
      }else if(pending && !pending.trim())throw Error('Use an explicit empty string for completion.');
      const result=await saveProgress(config,clientName,cwd,source,revision,evidence,pending);
      const normal=!detail&&!result.replayed&&!('notePending' in result)&&!('noteMissing' in result);
      return agentReceipt(config.stateDir,source,args,result,normal?{ok:true,revision:result.revision}:undefined);
    }
    catch (err) { return errorResult((err as Error).message); }
  });
  server.registerTool(
    'handoff_save',
    {
      description: 'For NEW unfinished work only. Use plan for parent, dependsOn, related source numbers and priority. Set separate only after confirming distinct work in the same project. Request detail only if the full handoff is needed. Let working Stop hooks handle routine progress. Use task_progress for critical updates or completion.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        project: z.string().min(1),
        cwd: z.string().optional(),
        summary: z.string().min(1),
        blockers: z.string().optional(),
        next_steps: z.string().min(1),
        plan:planInput.optional(), separate:z.boolean().optional(),detail:z.boolean().optional(),
      },
    },
    async args => {
      const {project,cwd,summary,blockers,next_steps,plan,separate,detail}=args;
      try {
        if((plan||separate)&&(!cwd||!['codex','antigravity','claude','hermes'].includes(clientName)))throw new Error('A project directory and client identity are required.');
        const title=project+' · '+next_steps.slice(0,80);
        if (cwd && !separate) {
          const same=sameTitleReview(config.stateDir,cwd,title);
          if(same.length)return textResult({status:'review',candidates:same.slice(0,5),next:'Check existing work or confirm separate work.'});
          const existing = openSources(config.stateDir,cwd);
          if(existing.length){
            const details:RecallDetails={};
            const match=await findTask(config,summary+' '+next_steps,clientName,undefined,details);
            const candidates=details.review?.candidates.filter(c=>existing.some(t=>t.source===c.source));
            if(candidates?.length && (candidates.length>1 || candidates.some(c=>c.title===project || c.title===title))){
              return textResult({status:'review',candidates,next:'Verify existing work before creating a duplicate.'});
            }
            if(match && existing.some(c=>c.source===match.source)){
              return textResult({status:'existing_task',source:match.source,revision:match.revision,
                card:match.card,cwd:match.cwd,message:'Use task_progress with this source and revision to record verified work. No new checkpoint was created.'});
            }
          }
        }
        const task = cwd && ['codex','antigravity','claude','hermes'].includes(clientName) ? checkpoint(config.stateDir,clientName,cwd,title,[summary,blockers].filter(Boolean).join("\n"),next_steps,plan) : undefined;
        const res = await saveManualHandoff(config.stateDir, {
          taskSource:task?.source,
          project,
          cwd,
          fromClient: clientName,
          summary,
          blockers,
          nextSteps: next_steps,
        });
        const full={status:'ok',...res,task};
        if(!task)return textResult(full);
        return agentReceipt(config.stateDir,task.source,args,full,detail?undefined:{status:'ok',task});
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
