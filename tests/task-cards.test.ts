import { loadManualHandoff, saveManualHandoff } from '../src/handoff/store.js';
import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkpoint,recordWork,listCards,taskView} from '../src/handoff/task-cards.js';
import {runHook} from '../src/hooks/runner.js';
import {buildConfig} from '../src/config/loader.js';

describe('Cross-client work receipts',()=>{
  it('keeps the same single-client card across reads, foreign work, retries and completion',async()=>{
    const root=mkdtempSync(join(tmpdir(),'cm-card-'));
    const project=join(root,'Compass');
    const state=join(root,'state');
    try {
      mkdirSync(project);mkdirSync(state);
      writeFileSync(join(project,'package.json'),'{}');
      const cfg=buildConfig({stateDir:state,vaultDir:join(root,'vault'),update:{enabled:false}});
      const seed=()=>checkpoint(state,'codex',project,'地图旋转','北向已验证','西向待验证');
      const {source}=seed();
      expect(seed().source).toBe(source);
      await saveManualHandoff(state,{cwd:project,project:'Compass',fromClient:'codex',summary:'北向已验证',nextSteps:'西向待测',taskSource:source});
      await runHook('antigravity','session-start',{cwd:project},cfg);
      await runHook('antigravity','pre-invocation',{cwd:project,conversationId:'other',lastUserInput:'你好'},cfg);
      const original=taskView(state,source)?.card;
      expect(original).toBeTruthy();
      expect(recordWork(state,'codex',project,source,0,'已测北向','待测西向').card).toBe(original);
      expect(()=>recordWork(state,'claude',root,source,1,'wrong directory','')).toThrow(/directory/);
      expect(listCards(state)).toHaveLength(1);
      const second=()=>recordWork(state,'antigravity',project,source,1,'西向已通过','南向待测');
      const id=second().card;
      expect(id).toBe(original);
      expect((await loadManualHandoff(state,{cwd:project})).handoff?.nextSteps).toBe('南向待测');
      expect(second()).toMatchObject({card:id,replayed:true,revision:2});
      expect(()=>recordWork(state,'claude',project,source,1,'stale','')).toThrow(/changed/);
      expect(recordWork(state,'claude',project,source,2,'south verified','').card).toBe(id);
      expect((await loadManualHandoff(state,{cwd:project})).active).toBe(false);
      expect(listCards(state)).toMatchObject([{card:id,revision:3,pending:''}]);
      expect(()=>recordWork(state,'claude',project,source,3,'late','')).toThrow(/finished/);
    } finally {rmSync(root,{recursive:true,force:true});}
  });
});
