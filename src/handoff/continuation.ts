import {existsSync} from 'node:fs';
import {basename,isAbsolute,join,sep} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {projectKey} from './store.js';
import {preview,taskStage,taskView} from './task-cards.js';
import type {RecallDetails} from '../search/retrieval-policy.js';

// A bare follow-up has no subject to embed. Only resolve it against a known scope.
const prompts=new Set([
  '继续','继续吧','继续上次','接着上次','接着做','接下来','接下来的','接下来呢','接下来干什么','下一步','下一步呢','然后呢','上次到哪了',
  'continue','please continue','go on','keep going','resume','next','next step','what next',"what's next",'what is next',
  '続き','続けて','続きをお願いします','次は','次の作業','계속','다음 단계','continúa','continuar','qué sigue','siguiente paso',
  'la suite','on continue','étape suivante','weiter','nächster schritt','continua','próximo passo','avanti','продолжай','дальше',
  'تابع','ما التالي','आगे बढ़ें','lanjutkan','tiếp tục','ทำต่อ','devam','ga verder','dalej','продовжуй','ادامه بده',
  'চালিয়ে যান','جاری رکھیں','teruskan','ituloy','endelea','fortsätt','συνέχισε','המשך','continuă','pokračuj',
]);
export function isContinuation(query:string){
  const text=query.normalize('NFKC').trim().toLowerCase().replace(/^[¿¡]+|[。.?!！？、，,]+$/gu,'').trim();
  return prompts.has(text);
}
export type FollowUp={cwd?:string;session?:string;previousSource?:number};
export type Focus={source:number;revision:number};
const file=(state:string)=>join(state,'auto-handoff.db');
const ttl=7*86400000;

// Hook-scoped cursor, never a process-wide "last task". No prompt or conversation text stored.
export function saveFocus(state:string,client:string,cwd:string,session:string,focus?:Focus){
  if(!session||!cwd||!isAbsolute(cwd)||!existsSync(state))return;
  if(!focus&&!existsSync(file(state)))return;
  const db=new DatabaseSync(file(state));
  try{
    db.exec('PRAGMA busy_timeout=2000');
    if(!focus&&!db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_focus'").get())return;
    db.exec(`CREATE TABLE IF NOT EXISTS task_focus(
      project TEXT, client TEXT, session TEXT, source INTEGER, revision INTEGER, touched INTEGER,
      PRIMARY KEY(project,client,session))`);
    const args=[projectKey(cwd),client,session];
    if(focus){
      db.prepare('DELETE FROM task_focus WHERE touched<?').run(Date.now()-ttl);
      db.prepare('INSERT OR REPLACE INTO task_focus VALUES (?,?,?,?,?,?)')
        .run(...args,focus.source,focus.revision,Date.now());
    }else db.prepare('DELETE FROM task_focus WHERE project=? AND client=? AND session=?').run(...args);
  }finally{db.close();}
}

export function readFocus(state:string,client:string,cwd:string,session:string):Focus|undefined{
  if(!session||!cwd||!existsSync(file(state)))return;
  const db=new DatabaseSync(file(state),{readOnly:true});
  try{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='task_focus'").get())return;
    const row=db.prepare('SELECT source,revision FROM task_focus WHERE project=? AND client=? AND session=? AND touched>=?')
      .get(projectKey(cwd),client,session,Date.now()-ttl);
    if(row)return {source:Number(row.source),revision:Number(row.revision)};
  }finally{db.close();}
}

export function continuationSource(state:string,client:string,context:FollowUp,allowed:Set<number>,details:RecallDetails,limit:number){
  const {cwd,session,previousSource}=context;
  if(cwd&&(!isAbsolute(cwd)||!existsSync(cwd)))return;
  const project=cwd?projectKey(cwd):'';
  const saved=cwd&&session?readFocus(state,client,cwd,session):undefined;
  const focus=previousSource??saved?.source;
  // A closed or mismatched reference must not select a different open task.
  if(focus!==undefined&&!allowed.has(focus))return;
  type Choice=Focus & {active:boolean;updated:string;pending:string;title:string;project:string};
  const exact:Choice[]=[],children:Choice[]=[];
  for(const source of focus!==undefined?[focus]:allowed){
    const row=taskView(state,source);
    if(!row?.pending)continue;
    // A prior explicit reference can intentionally target a child or sibling project.
    // The cursor itself is scoped to the originating directory and session.
    const path=projectKey(String(row.cwd));
    const nested=project&&path!==project&&saved?.source!==source;
    if(nested && !path.startsWith(project.endsWith(sep)?project:project+sep))continue;
    const active=existsSync(String(row.cwd))&&taskStage(String(row.pending),String(row.updated))==='active';
    (nested?children:exact).push({source,active,revision:Number(row.revision),pending:preview(String(row.pending),90),updated:String(row.updated),project:basename(String(row.cwd)),title:preview(String(row.title),90)});
  }
  const candidates=exact.length?exact:children;
  candidates.sort((a,b)=>Number(b.active)-Number(a.active)||b.updated.localeCompare(a.updated));
  if(candidates.length===1&&candidates[0].active&&(focus!==undefined||Boolean(project&&exact.length)))return candidates[0].source;
  if(candidates.length)details.review={reason:candidates.length>1?'ambiguous':'insufficient',
    candidates:candidates.slice(0,limit).map(({source,project,title,revision,pending})=>({source,project,title,revision,pending}))};
}
