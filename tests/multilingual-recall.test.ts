import {it,expect,describe} from 'vitest';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {taskFilter,taskReference} from '../src/handoff/task-match.js';
import {mergeKnowledge} from '../src/mcp/tools/search-tools.js';
import {checkpoint} from '../src/handoff/task-cards.js';
import {buildConfig} from '../src/config/loader.js';
import {runHook} from '../src/hooks/runner.js';

const row={cwd:'Juno',title:'Android v3.5 第九章',source:72,evidence:'蓝牙已配对',pending:'验证配对恢复'};
describe('multilingual retrieval boundaries',()=>{
  it('checks explicit projects in multiple scripts and distinguishes a prefix',()=>{
    for(const name of ['项目','プロジェクト','project','projet','proyecto','Projekt','progetto','projeto','проект','проєкт','مشروع','परियोजना','프로젝트','proyek','dự án','โครงการ','proje','پروژه','প্রকল্প','منصوبہ','projek','proyekto','mradi','έργο','פרויקט','proiect']){
      expect(taskFilter(name+' Juno')(row),name).toBe(true);
      expect(taskFilter(name+' Junos')(row),name).toBe(false);
    }
    expect(taskFilter('proyecto "Sol Azul"')({...row,cwd:'Sol Azul'})).toBe(true);
    expect(taskFilter('proyecto "Sol Azul"')(row)).toBe(false);
  });
  it('normalizes number scripts without rounding release identifiers',()=>{
    for(const q of ['versión 3,5','版本 ３.５','versão 3.5','wersja 3.5','버전 3.5','الإصدار ٣٫٥','نسخه ۳.۵','संस्करण ३.५','รุ่น ๓.๕','সংস্করণ ৩.৫']){
      expect(taskFilter(q)(row),q).toBe(true);
      expect(taskFilter(q+'0')(row),q).toBe(false);
    }
    for(const q of ['غرفة الفصل ٩','capítulo 9','chapitre 9','Kapitel 9','глава 9','제9장','अध्याय ९','บทที่ ๙']){
      expect(taskFilter(q)(row),q).toBe(true);
      expect(taskFilter(q)({...row,title:'第十九章'}),q).toBe(false);
    }
    expect(taskReference('مهمة #٧٢').source).toBe(72);
    expect(taskFilter('Android版')(row)).toBe(true);
    expect(taskFilter('iOS版')(row)).toBe(false);
  });
  it('fuses independent ranks, keeps verified/exact hits, distinct sections and cap',()=>{
    const doc=(title:string)=>({title,summary:title,sourceType:'note',relPath:'book.md',evidenceStatus:'unverified' as const,score:1});
    const a=doc('索引'),b=doc('文档'),c=doc('备份');
    expect(mergeKnowledge('respaldo',[a,b],[c],1)).toEqual([c]);
    expect(mergeKnowledge('索引',[a,b],[c],1)).toEqual([a]);
    expect(mergeKnowledge('respaldo',[{...a,evidenceStatus:'verified'},b],[c],1)[0].title).toBe('索引');
    expect(mergeKnowledge('archivo',[a,b],[b,c],3)).toEqual([b,a,c]);
  });
  it('resolves source IDs in real hook output without leaking another matching card',async()=>{
    const root=mkdtempSync(join(tmpdir(),'scope-hooks-'));
    try{
      const stateDir=join(root,'state');mkdirSync(stateDir);
      const cfg=buildConfig({stateDir,vaultDir:join(root,'vault'),update:{enabled:false}});
      const {source}=checkpoint(stateDir,'codex',root,'Android 查看相册','A320','验证排序');
      checkpoint(stateDir,'codex',root,'iOS 查看相册','B770','验证排序');
      const query=(prompt:string)=>runHook('claude','user-prompt',{cwd:root,prompt},cfg);
      const hit=JSON.stringify(await query('Continuar #'+source));
      expect(hit).toContain('A320');
      expect(hit).not.toContain('B770');
      expect(await query('iOS #'+source+' 查看相册')).toEqual({});
    }finally{rmSync(root,{recursive:true,force:true});}
  });
});
