import {statementLines,verifiedStatement} from './dialogue.js';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';

const id=z.number().int().positive().safe();
export const planInput=z.object({
  priority:z.enum(['auto','high','normal','low']).optional(),
  parent:id.nullable().optional(),
  dependsOn:z.array(id).max(40).optional(),
  related:z.array(id).max(40).optional(),
}).strict();
export type PlanInput=z.infer<typeof planInput>;
type Plan=Required<PlanInput>;
const defaults:Plan={priority:'auto',parent:null,dependsOn:[],related:[]};

export function autoPriority(text:string) {
  if(/不紧急|不急|低优先级|有空再|稍后处理|優先度低|急ぎではない|\b(low priority|not urgent|p[34])\b/i.test(text))return 'low';
  if(/紧急|优先处理|最高优先|高优先|阻塞|至急|最優先|\b(urgent|critical|high priority|p[01])\b/i.test(text))return 'high';
  return 'normal';
}

// Completion is a suggestion. Only an explicit empty pending field closes a card.
export function completionSignal(evidence:string,pending:string){
  if(!pending)return 'done';
  const last=[...evidence.matchAll(/^(?:验证结果|验证|测试|結果|検証|verification|tests?)\s*[:：]\s*(.+)$/gim)].at(-1)?.[1]??'';
  if(/失败|未通过|未完成|仍有|待验证|尚未|不通过|失敗|未確認|\b(failed|not|pending|incomplete)\b/i.test(last))return 'review';
  if(/^(?:确认完成|确认关闭|待确认完成|验收确认|完了確認|confirm completion)[。.!！]?$/i.test(pending)){
    const verified=last?verifiedStatement('验证：'+last):statementLines(evidence).some(verifiedStatement);
    if(verified)return 'ready';
  }
  return 'open';
}

export const planSchema='CREATE TABLE IF NOT EXISTS task_plans('+
  'source INTEGER NOT NULL REFERENCES task_origins(source), revision INTEGER NOT NULL, '+
  'plan TEXT NOT NULL, reason TEXT NOT NULL, corrected INTEGER NOT NULL, PRIMARY KEY(source,revision))';

export function hasPlans(db:DatabaseSync) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_plans'").get();
}

type Node={plan:Plan;open:boolean;children:number[];linked:number[]};
export function planGraph(db:DatabaseSync,cwd?:string) {
  const nodes=new Map<number,Node>();
  const plans=hasPlans(db) ? '(SELECT p.plan FROM task_plans p WHERE p.source=o.source ORDER BY p.revision DESC LIMIT 1)' : 'NULL';
  const rows=db.prepare("SELECT source, pending<>'' AS active,"+plans+' AS plan FROM task_origins o'+(cwd?' WHERE cwd=?':''));
  for(const r of rows.iterate(...(cwd?[cwd]:[]))){
    nodes.set(Number(r.source),{plan:r.plan?JSON.parse(String(r.plan)):defaults,open:!!r.active,children:[],linked:[]});
  }
  for(const [source,{plan}] of nodes){
    if(plan.parent)nodes.get(plan.parent)?.children.push(source);
    for(const ref of plan.related)nodes.get(ref)?.linked.push(source);
  }
  return nodes;
}

export function planView(graph:Map<number,Node>,source:number,title:string,pending:string,evidence:string){
  const {plan,children,linked}=graph.get(source)!;
  const blockedBy=[...new Set([...children,...plan.dependsOn])].filter(id=>graph.get(id)?.open);
  return {...plan,children,linked,blockedBy,
    effectivePriority:plan.priority==='auto'?autoPriority(pending+'\n'+title):plan.priority,
    completion:blockedBy.length?'blocked':completionSignal(evidence,pending)};
}

// Parent -> child and task -> prerequisite both mean "must finish before me".
export function checkPlan(db:DatabaseSync,cwd:string,source:number,open:boolean,patch?:PlanInput){
  const graph=planGraph(db,cwd);
  const node=graph.get(source)!;
  const plan={...node.plan,...planInput.parse(patch??{})};
  for(const ref of [plan.parent,...plan.dependsOn,...plan.related]){
    if(ref!==null && (ref===source||!graph.has(ref)))throw new Error('Expected another task in the same project.');
  }
  plan.dependsOn=[...new Set(plan.dependsOn)];
  plan.related=[...new Set(plan.related)];
  if(node.plan.parent!==plan.parent){
    if(node.plan.parent){
      const old=graph.get(node.plan.parent)!;
      old.children=old.children.filter(id=>id!==source);
    }
    if(plan.parent)graph.get(plan.parent)!.children.push(source);
  }
  node.plan=plan;
  node.open=open;
  const complete=new Set<number>(),stack=new Set<number>();
  function visit(id:number){
    if(stack.has(id))throw new Error('Circular task dependency.');
    if(complete.has(id))return;
    stack.add(id);
    const item=graph.get(id)!;
    for(const ref of [...item.children,...item.plan.dependsOn]){
      if(!item.open && graph.get(ref)?.open)throw new Error('Unfinished prerequisite or child #'+ref+' blocks completion of #'+id+'.');
      visit(ref);
    }
    stack.delete(id);
    complete.add(id);
  }
  for(const id of graph.keys())visit(id);
  return plan;
}

export type TaskPlan=ReturnType<typeof planView>;
