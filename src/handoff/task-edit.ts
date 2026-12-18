import { z } from 'zod';
import type { CrossmemConfig } from '../config/schema.js';
import { taskView } from './task-cards.js';
import { planInput } from './task-plan.js';
import { saveProgress } from './outcome.js';

export const editInput=z.object({
  source:z.number().int().positive(),revision:z.number().int().nonnegative(),
  reason:z.string().trim().min(1).max(500),plan:planInput.optional(),
  evidence:z.string().trim().min(1).optional(),pending:z.string().optional(),
}).strict();

export async function editTask(config:CrossmemConfig,client:string,input:unknown,cwd?:string){
  const {source,revision,reason,plan,evidence,pending}=editInput.parse(input);
  const row=taskView(config.stateDir,source,true);
  if(!row||row.revision!==revision)throw new Error('Task changed. Reload before editing.');
  if(!plan && evidence===undefined && pending===undefined)throw new Error('No changes supplied.');
  return saveProgress(config,client,cwd??String(row.cwd),source,revision,
    evidence??String(row.evidence),pending??String(row.pending),{plan,reason});
}
