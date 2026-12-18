import {createUsagePanel,usageWords} from './usage-panel.js';
import type {Locale} from './i18n.js';
import type {dashboard} from '../src/ui/dashboard.js';
type Data=Awaited<ReturnType<typeof dashboard>>;
type Card=Data['cards'][number];
type Request=(name:'dashboard'|'cardEvents'|'outcomeText',args:Record<string,unknown>)=>Promise<any>;
const words={
  ...usageWords,
  globalTitle:['CrossMem 开销与节省','CrossMem overhead and savings','CrossMem の使用量と削減量'],
  globalScope:['所有项目 · 只统计插件传输的文本，含任务回执。与模型用量有重叠，不能相加。',
    'All projects · Plugin text includes task receipts and overlaps with model usage. Do not add the two.',
    '全プロジェクトの送受信量です。タスク保存の応答を含み、モデルの使用量と重複するため合算できません。'],
  globalDetail:['来源明细与计算口径','Breakdown and method','内訳と算出方法'],
  globalMethod:['按 o200k_base 估算自动注入文本、MCP 参数与返回正文。去重节省单列。未计系统提示、模型推理、协议和设置页内部操作。实际扣费以服务商为准。',
    'o200k_base estimates count injected text, MCP arguments and text replies. Savings are separate. Excludes system prompts, reasoning, protocol overhead and internal settings actions. Check your provider for billing.',
    '自動挿入した本文、MCP の引数と応答本文を o200k_base で推定。重複削減分は別集計です。システム指示、推論、通信処理、設定画面の内部操作は含みません。請求額は提供元でご確認ください。'],
  noEstimate:['本期暂无估算记录','No estimates for this period','この期間の記録はありません'],
  grandTotal:['本期合计','Total tokens','合計トークン'],injected:['自动注入','Injected tokens','自動挿入トークン'],
  mcpCalls:['MCP 调用次数','MCP calls','MCP 呼び出し回数'],skipped:['拦截重复条数','Duplicates skipped','除外した重複件数'],
  dedupSaved:['去重节省 Token','Tokens saved by deduplication','重複削減トークン'],
  channel:['来源','Source','内訳'],calls:['次数','Count','回数'],payload:['注入或返回','Injected or returned','挿入・応答'],
  start:['会话启动','Session start','セッション開始'],prompt:['提问召回','Prompt recall','質問時の検索'],
  query:['MCP 查询','MCP queries','MCP 検索'],record:['任务记录','Task recording','タスク記録'],write:['其他写入','Other writes','その他の書き込み'],
  safety:['安全信息超预算','Safety notices over budget','安全情報による上限超過'],
  identity:['任务标识超预算','Task identifiers over budget','タスク識別情報による上限超過'],
  tokenizer:['分词失败未计量','Tokenizer failures (uncounted)','トークン計測失敗'],
  ledger:['任务记录 · 今日 Token 估算','Task recording · Tokens today (est.)','タスク記録 · 本日の推定トークン'],
  ledgerDetail:['每日明细与计算口径','Daily estimates and method','日別の内訳と算出方法'],
  ledgerMethod:['仅统计成功的 MCP 建卡、修订和进度提交（含成功重试）的参数与返回正文，按 o200k_base 估算。Agent 和本地列为次数。本地自动记录不额外调用模型。回执少用量以完整回执对照。历史列假设当日更新的每张卡在末次更新后各接续一次，可省去的历史正文。未计入模型推理、系统提示和工具协议，不代表实际账单。旧数据未追溯记录开销。',
    'Successful MCP creates, edits and progress calls, including retries. Counts use o200k_base on arguments and response text. Agent and local columns count operations. Local capture uses no extra model call. Shorter replies are compared to full receipts. History estimates omitted prior entries for one resume per updated card each day. Excludes reasoning, instructions and transport. No historical backfill or billing data.',
    'MCP の作成・編集・進捗保存の成功時（再試行を含む）の引数と応答を o200k_base で推定。Agent とローカルは回数。ローカル保存の追加モデル呼び出しはありません。応答削減は詳細版との差、履歴は日ごとに更新した各タスクを一度再開した場合に省ける過去の記録です。推論や通信を除き、過去の利用料は含みません。'],
  date:['日期','Date','日付'],local:['本地','Local','ローカル'],args:['参数','Args','引数'],reply:['回执','Reply','応答'],
  shorter:['回执少用','Reply cut','応答削減'],omit:['可少读历史','History omitted','履歴削減'],
  overview:['概览','Overview','概要'],chain:['项目全链路','Project timeline','プロジェクト履歴'],quick:['新手设置','Quick setup','かんたん設定'],
  advanced:['进阶设置','Advanced','詳細設定'],models:['本地模型','Local models','ローカルモデル'],
  workspace:['工作区','Workspace','ワークスペース'],setup:['设置','Settings','設定'],health:['运行状态','System status','稼働状況'],
  activity:['任务活动','Task activity','タスクの動き'],all:['全部项目','All projects','すべてのプロジェクト'],
  recent:['最近的任务','Recent tasks','最近のタスク'],see:['查看全部','View all','すべて表示'],
  saving:['任务摘要模拟节省','Potential savings','要約による削減試算'],estimate:['假设每张卡接续一次','One resume per card','各タスクを1回再開した場合'],
  basic:['基础检索','Basic search','基本検索'],taskUnit:['项任务','tasks','件のタスク'],noteUnit:['篇成果','notes','件のノート'],count:['任务总数','Tasks','タスク数'],active:['进行中','Active','進行中'],sleeping:['休眠','Dormant','休止中'],
  completed:['已完成','Completed','完了'],archived:['归档','Archived','アーカイブ'],
  outcome:['成果笔记','Outcome notes','成果ノート'],versions:['进度记录','Progress entries','進捗記録'],
  status:['任务分布','Task mix','ステータス'],current:['当前模型','Current model','使用中'],
  projects:['项目','Projects','プロジェクト'],usage:['任务摘要模拟对比','Summary simulation','タスク要約の試算'],
  before:['完整历史','Full history','全履歴'],after:['当前摘要','Current summaries','最新の要約'],
  explain:['计算口径','Method','計算方法'],
  method:['按 o200k_base 估算。假设每张卡各接续一次，对比发送全部已保存版本与仅发送最新摘要的文本量。不是账单，未计提问、补查及回复。','o200k_base estimate for resuming each task once, comparing all recorded revisions with the latest summary. Excludes prompts, follow-ups and answers. Not a billing total.','o200k_base で各タスクを1回再開した場合の全履歴と最新要約を比較。質問、追加検索、回答は含まず、実際の請求量とは異なります。'],
  noData:['暂无任务记录','No recorded tasks','記録がありません'],gaps:['早期版本记录不全，已按现存记录计算。','Some early revisions are missing. Only available records are counted.','一部の旧履歴がないため、現存分で計算しています。'],
  day:['天','d','日'],period:['活动周期','Activity period','集計期間'],today:['今天','Today','今日'],client:['记录来源','Recorded by','記録元'],
  path:['按项目查看任务、每次接力、验证记录和成果原文。','Browse each project, revision, handoff and outcome.','プロジェクト別に引き継ぎ・検証記録・成果を確認できます。'],
  created:['创建任务','Created','作成'],progress:['更新进度','Updated','更新'],done:['完成任务','Completed','完了'],next:['下一步','Next','次の作業'],
  read:['查看成果','Read outcome','成果を見る'],close:['关闭','Close','閉じる'],copy:['复制接续指令','Copy resume prompt','再開指示をコピー'],
  copied:['已复制，粘贴到需要接续的客户端即可。','Copied. Paste in the destination client.','コピーしました。再開先に貼り付けてください。'],
  resume:['继续任务','Resume task','タスクを再開'],inspect:['查看任务','Review task','タスクを確認'],refresh:['刷新','Refresh','更新'],
  unverified:['待核验','Unverified','未確認'],verified:['已核验','Verified','確認済み'],readError:['读取失败，请刷新重试','Unable to load. Refresh to retry.','読み込みに失敗しました。再試行してください。'],
  quickIntro:['完成三步，就能在不同客户端查找并继续同一项任务。','Three steps to resume your work across clients.','3つの設定で別のクライアントでも作業を再開できます。'],
  storage:['确认知识库位置','Check your vault','保管庫の場所を確認'],
  storageHint:['确认本地笔记位置。无需开启云同步。','Check where notes are stored. Cloud sync is optional.','ローカルの保存先を確認します。クラウド同期は任意です。'],
  pick:['选择本地模型','Choose a local model','モデルを選択'],
  pickHint:['先用轻量档。需要跨语言查证时，再尝试中档或高档。','Start with Light. Try Balanced or Deep for multilingual work.','最初は軽量から。多言語検索では中・高も試せます。'],
  connect:['连接客户端','Connect clients','クライアントを接続'],
  connectHint:['选择你使用的客户端，应用配置，重新连接后运行体检。','Apply the selected clients, reconnect them and run diagnostics.','使うクライアントに設定を適用し、再接続後に診断します。'],
  tryIt:['如何接续','Try a handoff','引き継ぎ方法'],
  tip:['打开项目全链路，复制一条接续指令，粘贴到另一个客户端。核对任务标题与下一步后再执行。','Copy a resume prompt from the project timeline. Paste it in another client and verify the task before acting.','履歴で再開指示をコピーし、別のクライアントに貼り付けます。実行前に内容を確認してください。'],
  options:['检索参数','Retrieval options','検索パラメーター'],
  max:['默认结果上限','Default result limit','検索件数の上限'],chars:['单条摘要字符上限','Excerpt character limit','要約の文字数上限'],
  compact:['精简关键词召回','Compact keyword recall','キーワード検索を簡潔に表示'],
  advancedHint:['修改后保存配置并重新连接客户端。模型档位仍会限制默认返回条数。','Save and reconnect after editing. The selected model also caps the default result count.','保存後にクライアントを再接続してください。選択したモデルの既定件数上限も適用されます。'],
  entry:['条记录','entries','件'],noActivity:['所选期间没有活动','No activity in this period','この期間の活動はありません'],
  latest:['最新进度','Latest update','最新の進捗'],more:['展开记录','Open history','履歴を表示'],sources:['各客户端记录','Activity by client','クライアント別の記録'],
  light:['浅色','Light','ライト'],dark:['深色','Dark','ダーク'],auto:['跟随系统','System','自動'],theme:['外观','Theme','外観'],
  additional:['更多连接与存储设置','Connections and storage','接続と保存先'],
  show:['打开','Open','開く'],saved:['已节省比例（估算）','Estimated reduction','推定削減率'],
  modelHint:['按需在本机检索','Local retrieval','ローカル検索'],total:['累计','All time','累計'],
};
type Key=keyof typeof words;
const el=(id:string)=>document.getElementById(id)!;
function node<T extends keyof HTMLElementTagNameMap>(type:T,cls='',text=''){
  const n=document.createElement(type);n.className=cls;n.textContent=text;return n;
}
const modelNames:Record<string,string>={legacy:'MiniLM',small:'E5 Small',base:'E5 Base',large:'E5 Large',bge:'BGE-M3'};
export function initDashboard(call:Request,toast:(text:string,kind:'ok'|'err')=>void){
  let locale:Locale='zh',data:Data|undefined,days=30,project='',generation=0,chosen:number|undefined;
  const tr=(key:Key)=>words[key][{zh:0,en:1,ja:2}[locale]];
  const number=(v:number)=>v.toLocaleString(locale);
  const time=(value:string)=>new Date(value).toLocaleString(locale,{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  function setLocale(next:Locale){
    locale=next;
    document.querySelectorAll<HTMLElement>('[data-d]').forEach(item=>{item.textContent=tr(item.dataset.d as Key)});
    for(const x of document.querySelectorAll<HTMLElement>('[data-days]'))x.textContent=x.dataset.days+' '+tr('day');
    for(const id of ['dashProject','chainProject'])el(id).setAttribute('aria-label',tr('projects'));
    el('period').setAttribute('aria-label',tr('period'));
    el('appearance').setAttribute('aria-label',tr('theme'));
    if(data)render(data);
  }
  function rowLink(c:Card){
    const b=node('button','workRow');b.type='button';
    const tag=node('span','stateDot '+c.stage);
    const desc=node('span','workDesc');desc.append(node('strong','',c.project+'  ·  #'+c.source),node('span','',c.pending||c.title));
    b.append(tag,desc,node('span','phase '+c.stage,tr(c.stage)),node('span','openArrow','›'));
    b.title=c.title;
    b.onclick=()=>{chosen=c.source;location.hash='sec-chain';if(data)renderChain(data.cards)};
    return b;
  }
  async function showNote(source:number,revision:number){
    try{
      const r=await call('outcomeText',{source,revision});
      el('outcomeName').textContent=tr(r.status==='verified'?'verified':'unverified')+' · #'+source+' / r'+revision;
      el('outcomePath').textContent=r.path;el('outcomeContent').textContent=r.content;
      (el('outcomeDialog') as HTMLDialogElement).showModal();
    }catch{toast(tr('readError'),'err')}
  }
  function renderChain(cards:Card[]){
    const list=el('projectList');list.replaceChildren();
    if(!cards.length){
      const guide=node('a','',tr('quick')+' →');guide.href='#sec-quick';
      list.append(node('div','box',tr('noData')),guide);return;
    }
    const grouped=new Map<string,Card[]>();
    for(const card of cards){if(!grouped.has(card.cwd))grouped.set(card.cwd,[]);grouped.get(card.cwd)!.push(card)}
    for(const [path,group] of grouped){
      const section=node('article','chainGroup card');
      const head=node('header','groupHead');
      const info=node('div');info.append(node('h3','',group[0].project),node('small','',path));
      head.append(info,node('span','labelPill',String(group.length)+' '+tr('taskUnit')));
      section.append(head);
      for(const c of group){
        const details=node('details','chainRow');
        details.dataset.source=String(c.source);
        const summary=node('summary');
        const title=node('span','chainTitle');
        title.append(node('strong','','#'+c.source+' · '+c.title),node('small','','r'+c.revision+'   ·   '+time(c.updated)+'   ·   '+c.notes+' '+tr('noteUnit')));
        summary.append(node('span','stateDot '+c.stage),title,node('span','phase '+c.stage,tr(c.stage)),node('span','openArrow','›'));
        const panel=node('div','chainBody'),bar=node('div','chainTools');
        const copy=node('button','',tr('copy'));
        copy.onclick=async()=>{
          const value=tr(c.stage==='active'||c.stage==='sleeping'?'resume':'inspect')+' #'+c.source;
          try{await navigator.clipboard.writeText(value);toast(tr('copied'),'ok')}
          catch{const field=node('input');field.readOnly=true;field.value=value;bar.replaceChildren(field);field.select()}
        };
        bar.append(copy);
        const timeline=node('ol','revisions');
        panel.append(bar,timeline);details.append(summary,panel);
        details.ontoggle=async()=>{
          if(!details.open){if(chosen===c.source)chosen=undefined;return;}
          if(timeline.dataset.loaded)return;
          chosen=c.source;timeline.dataset.loaded='true';timeline.textContent='…';
          try{
            const r=await call('cardEvents',{source:c.source});
            timeline.replaceChildren();
            if(c.gaps)timeline.append(node('li','gapWarning',tr('gaps')));
            for(const item of r.events.slice().reverse()){
              const li=node('li','step'),top=node('div','stepTop');
              top.append(node('strong','',tr(item.revision===0?'created':item.pending?'progress':'done')),
                node('span','byline','r'+item.revision+' · '+item.client+' · '+time(item.updated)));
              if(item.note){
                const read=node('button','noteLink',tr('read')+' ↗');
                read.onclick=()=>void showNote(c.source,item.revision);top.append(read);
              }
              li.append(top,node('p','proof',item.evidence));
              if(item.pending)li.append(node('p','nextLine',tr('next')+' · '+item.pending));
              timeline.append(li);
            }
          }catch{delete timeline.dataset.loaded;timeline.textContent=tr('readError')}
        };
        details.open=chosen===c.source;
        section.append(details);
      }
      list.append(section);
    }
    if(location.hash==='#sec-chain'&&chosen)requestAnimationFrame(()=>list.querySelector('details[open]')?.scrollIntoView({block:'start'}));
  }
  const meter=createUsagePanel();
  function renderGlobalUsage(d:Data){
    meter(d,locale);
    el('globalUsage').hidden=!d.tokenUsage;
    if(!d.tokenUsage)return;
    el('globalRange').textContent=tr('all')+' · '+d.days+' '+tr('day');
    const {daily}=d.tokenUsage;
    const summary=el('globalSummary'),rows=el('globalRows');
    summary.replaceChildren();rows.replaceChildren();
    el('globalDetails').hidden=!daily.length;
    if(!daily.length){
      summary.textContent=tr(d.observed?.unavailable?'usageUnavailable':'noEstimate');
      el('savingBar').hidden=true;
      return;
    }
    let total=0,injected=0,mcpCalls=0;
    for(const kind of ['start','prompt','query','record','write'] as const){
      const subset=daily.filter(r=>r.kind===kind);
      const sum=(field:'calls'|'sent'|'received')=>subset.reduce((n,r)=>n+r[field],0);
      const calls=sum('calls'),sent=sum('sent'),received=sum('received');
      const hook=kind==='start'||kind==='prompt';
      if(hook)injected+=received;
      else mcpCalls+=calls;
      total+=sent+received;
      const row=node('tr');
      for(const text of [tr(kind),number(calls),hook?'—':number(sent),number(received),number(sent+received)]){
        row.append(node('td','',text));
      }
      rows.append(row);
    }
    const sum=(field:'duplicates'|'saved'|'safety'|'identity'|'tokenizer')=>daily.reduce((n,r)=>n+r[field],0);
    const avoid=sum('saved'),basis=avoid+injected;
    el('savingBar').hidden=!basis;
    const pct=basis?100*avoid/basis:0;
    el('savingBar').style.setProperty('--used',100-pct+'%');
    el('savingPotential').textContent=tr('injected')+' · '+tr('beforeDedup')+' '+number(basis)+' → '+number(injected)+' Token';
    el('savingActual').textContent=tr('lessAfterDedup')+' '+pct.toLocaleString(locale,{maximumFractionDigits:1})+'%';
    for(const [key,value] of [['grandTotal',total],['injected',injected],['mcpCalls',mcpCalls],
        ['skipped',sum('duplicates')],['dedupSaved',sum('saved')]] as const){
      const item=node('span','',tr(key));item.append(node('b','',number(value)));summary.append(item);
    }
    el('globalExceptions').textContent=(['safety','identity','tokenizer'] as const)
      .map(key=>tr(key)+' '+number(sum(key))).join(' · ');
  }
  function render(d:Data){
    renderGlobalUsage(d);
    const cards=d.cards;
    for(const id of ['dashProject','chainProject']){
      const select=el(id) as HTMLSelectElement;
      select.replaceChildren(new Option(tr('all'),''));
      for(const p of d.projects){
        const short=p.split(/[\\/]/).at(-1)!;
        const opt=new Option(d.projects.filter(x=>x.split(/[\\/]/).at(-1)===short).length>1?p:short,p);
        opt.title=p;select.add(opt);
      }
      select.value=project;
    }
    const totals=cards.reduce((a,c)=>({full:a.full+c.full,compact:a.compact+c.compact,notes:a.notes+c.notes,entries:a.entries+c.revision+1-c.gaps}),{full:0,compact:0,notes:0,entries:0});
    const today=d.usage.at(-1)!;
    const ledger=el('dailyLedger');ledger.replaceChildren();
    for(const daily of [...d.usage].reverse()){
      const row=node('tr');
      row.append(node('td','',daily.date.slice(5)));
      for(const count of [daily.agent,daily.local,daily.sent,daily.received,daily.saved,daily.history]){
        row.append(node('td','',number(count)));
      }
      ledger.append(row);
    }
    const summary=el('dailySummary');summary.replaceChildren();
    for(const [title,value] of [['Token',today.sent+today.received],['Agent',today.agent],[tr('local'),today.local],
        [tr('shorter'),today.saved],[tr('omit'),today.history]] as const){
      const item=node('span','',title+' ');item.append(node('b','',number(value)));summary.append(item);
    }
    const saved=totals.full-totals.compact;
    const pct=totals.full?Math.round(100*saved/totals.full):0;
    for(const [id,value] of Object.entries({tokenSaved:saved,rawTokens:totals.full,compactTokens:totals.compact,totalCards:cards.length,
      countedNotes:totals.notes,totalEvents:totals.entries,projectCount:new Set(cards.map(x=>x.cwd)).size})){
      el(id).textContent=number(value);
    }
    el('savedPercent').textContent=totals.full?pct+'%':'—';
    el('tokenRing').style.setProperty('--pct',Math.max(0,pct)+'%');
    el('gaps').hidden=!cards.some(c=>c.gaps);
    const activity=el('activityChart');activity.replaceChildren();
    const peak=Math.max(1,...d.daily.map(([,n])=>n)),n=d.daily.reduce((s,[,v])=>s+v,0);
    el('activityRange').textContent=days+' '+tr('day');
    el('rangeDays').textContent=days+' '+tr('day');
    el('rangeEvents').textContent=n?number(n)+' '+tr('entry'):tr('noActivity');
    for(const [date,count] of d.daily){
      const bar=node('span','bar');bar.title=date+' · '+count+' '+tr('entry');
      bar.setAttribute('role','img');bar.setAttribute('aria-label',bar.title);
      const fill=node('span',count?'positive':'zero');fill.style.height=count?100*count/peak+'%':'3px';bar.append(fill);
      if(count&&count===peak&&d.days<=30)bar.append(node('b','barLabel',String(count)));
      activity.append(bar);
    }
    const axis=el('dates');axis.replaceChildren();
    for(const i of [0,Math.floor(d.daily.length/2),d.daily.length-1])axis.append(node('span','',i===d.daily.length-1?tr('today'):d.daily[i][0].slice(5).replace('-','/')));
    const dist=el('statusList'),track=el('statusTrack');dist.replaceChildren();track.replaceChildren();
    for(const stage of ['active','sleeping','completed','archived'] as const){
      const n=cards.filter(c=>c.stage===stage).length;
      const label=node('span','statPair');label.append(node('i','stateDot '+stage),node('span','',tr(stage)),node('strong','',number(n)));dist.append(label);
      if(n){const piece=node('i',stage);piece.style.flex=String(n);track.append(piece)}
    }
    const cBox=el('sourceList');cBox.replaceChildren();
    if(!d.clients.length)cBox.textContent=tr('noActivity');
    for(const [who,v] of d.clients.sort((a,b)=>b[1]-a[1])){
      const row=node('div','sourceLine'),track=node('span','clientTrack'),value=node('i');
      value.style.width=(v/n*100)+'%';track.append(value);
      row.append(node('span','',who),track,node('strong','',number(v)));cBox.append(row);
    }
    const recent=el('recentList');recent.replaceChildren();
    if(!cards.length){
      const guide=node('a','',tr('quick')+' →');guide.href='#sec-quick';
      recent.append(node('p','',tr('noData')),guide);
    }
    cards.slice(0,4).forEach(c=>recent.append(rowLink(c)));
    renderChain(cards);
  }
  async function load(){
    const ticket=++generation;
    try{
      const response=await call('dashboard',{days,project});
      if(ticket!==generation)return;
      data=response as Data; render(data);
    }catch{if(ticket===generation)toast(tr('readError'),'err')}
  }
  function model(name?:string){
    el('dashModel').textContent=name?modelNames[name]??name:tr('basic');
    el('dashModel').classList.toggle('offline',!name);
  }
  function bind(){
    for(const id of ['dashProject','chainProject']){
      const select=el(id) as HTMLSelectElement;
      select.onchange=()=>{project=select.value;chosen=undefined;void load()};
    }
    for(const b of document.querySelectorAll<HTMLButtonElement>('[data-days]'))b.onclick=()=>{
      days=Number(b.dataset.days);
      for(const s of document.querySelectorAll('[data-days]'))s.setAttribute('aria-pressed',String(b===s));
      void load();
    };
    el('reloadOverview').onclick=()=>void load();
    el('reloadChain').onclick=()=>void load();
    el('closeOutcome').onclick=()=>(el('outcomeDialog') as HTMLDialogElement).close();
    const theme=el('appearance') as HTMLSelectElement;
    const apply=()=>{document.documentElement.dataset.theme=theme.value;try{localStorage.setItem('crossmem-theme',theme.value)}catch{}};
    try{theme.value=localStorage.getItem('crossmem-theme')||'auto'}catch{}
    theme.onchange=apply;apply();
  }
  function openTask(source:number){
    project='';chosen=source;
    if(location.hash==='#sec-chain')void load();
    else location.hash='sec-chain';
  }
  return {setLocale,model,bind,load,showNote,openTask};
}
