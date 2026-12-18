import type {Locale} from './i18n.js';
import type {dashboard} from '../src/ui/dashboard.js';

type Data=Awaited<ReturnType<typeof dashboard>>;
export const usageWords={
  trialSavings:['整场联调 · 自动注入估算','All test phases · Estimated injection','テスト全体 · 自動挿入の推定値'],
  afterDedup:['已注入','Injected','挿入済み'],
  trialMethod:['含所有测试阶段。对比同一批摘要去重前后的文本量，不能换算成账号额度。','Includes all phases. Savings compare the same excerpts before and after deduplication. Account credits cannot be inferred.','全テスト段階が対象です。同じ要約の重複削減前後の差で、利用枠には換算できません。'],
  meterTitle:['用量与节省','Usage and savings','使用量と削減量'],
  liveMode:['日常用量','Daily usage','日常の使用量'],
  sampleMode:['联调样本','Test sample','連携テスト'],
  liveScope:['所有项目 · 仅含已接入会话','All projects · Connected sessions only','全プロジェクト · 接続済みのセッションのみ'],
  sampleScope:['独立测试 · 不计入日常用量','Isolated test · Excluded from daily usage','個別テスト · 日常の集計対象外'],
  responses:['模型调用','Model calls','モデル呼び出し'],
  observedCalls:['客户端可见响应','Observed responses','記録された応答'],
  reportTotal:['模型 Token','Model tokens','モデルトークン'],
  inOut:['报告输入 + 输出','Reported input + output','記録された入力＋出力'],
  tools:['MCP 调用','MCP calls','MCP 呼び出し'],
  toolsHint:['CrossMem 工具请求','CrossMem tool requests','CrossMem ツールへの要求'],
  reduction:['去重节省估算','Dedup. savings','重複削減の推定値'],
  answered:['回答正确','Correct answers','正解数'],
  scored:['仅计有效测试题','Scored prompts only','採点対象の設問のみ'],
  notObserved:['未采集','No data','未取得'],
  notTested:['未完成','Incomplete','未完了'],
  usageUnavailable:['用量记录暂时无法读取','Usage records unavailable','使用量を読み込めません'],
  sampleHint:['按客户端记录计数。额度为测试前后的账号剩余比例，期间还有其他活动，无法单独归因于插件。','Quota is the remaining account allowance before and after testing. Other activity may affect it.','残量はテスト前後のアカウント全体の値です。他の操作も影響します。'],
  liveHint:['仅在本地读取当前会话的用量字段。未提供的数值以 “—” 显示。','Only local usage fields from the current session are read. Missing values appear as “—”.','現在のセッションの使用量のみをローカルで取得します。未取得の値は「—」です。'],
  noLive:['尚未收到会话用量。接入开发版后，完成一轮对话并刷新即可查看。','No session data yet. Refresh after completing a turn with the development build connected.','セッションの記録はまだありません。開発版に接続後、対話を終えて更新してください。'],
  meterMethod:['模型调用按可识别的响应计数。MCP 调用单列，一次工具调用不一定增加一次模型请求。各端分词和缓存口径不同，合计仅供参考。','Model calls count identifiable responses. A tool call does not always cause a model request. Tokenizers and cache accounting vary by client.','識別できた応答をモデル呼び出しとして数えます。ツール呼び出しとモデル要求は一対一ではありません。トークンとキャッシュの計算方法はクライアントごとに異なります。'],
  localMethod:['按本机日期汇总，仅读取已接入会话的当前轮次。缺少会话日志或用量字段时可能漏计。不会联网查余额。','Grouped by local date. Missing usage fields or unavailable session logs may leave gaps. No online balance checks.','端末の日付で集計します。ログや使用量の項目がない場合は一部が集計されません。残量のオンライン照会は行いません。'],
  sampleMethod:['仅显示开发版有效测试，排除对照和配置错误的首测。Codex 采用复测记录。工具请求包含被拒绝的尝试。没有同条件基线时不计算节省比例。','Development tests only, using the Codex retest and excluding controls and setup failures. Tool attempts include denied requests. Savings require a matching baseline.','開発版のテスト結果のみを表示します。Codex は再テストを採用し、対照群と設定ミスの初回分を除外します。拒否されたツール要求も含みます。同条件の比較がない場合は削減率を表示しません。'],
  modelIn:['输入','Input','入力'],modelOut:['输出','Output','出力'],
  cacheRead:['缓存读取','Cache read','キャッシュ読込'],cacheCreate:['缓存写入','Cache write','キャッシュ書込'],
  cachePart:['输入已含缓存读取','Cache reads included in input','入力にキャッシュ読込を含む'],
  cacheExtra:['缓存与输入分列','Cache reads separate from input','入力とキャッシュ読込は別集計'],
  shortLimit:['5 小时剩余','5h remaining','5 時間枠の残量'],weekLimit:['每周剩余','Weekly remaining','週間残量'],
  overhead:['插件传输估算','Estimated traffic','推定送受信量'],
  beforeDedup:['去重前估算','Before deduplication','重複削減前の推定値'],
  lessAfterDedup:['减少','Reduction','削減率'],
  taskOverview:['任务概况','Task overview','タスク概要'],
  attemptsOnly:['没有有效模型响应，此端不纳入合计。','No valid model response. Excluded from totals.','有効な応答がないため、合計から除外しました。'],
  usageSource:['数据来源','Data source','データソース'],
} as const;

const names={codex:'Codex',claude:'Claude Code',antigravity:'Antigravity'};
const el=(id:string)=>document.getElementById(id)!;
function node<T extends keyof HTMLElementTagNameMap>(tag:T,cls:string,text=''){
  const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
}

export function createUsagePanel(){
  let mode:'live'|'sample'|undefined;
  return function render(data:Data,locale:Locale){
    const tr=(key:keyof typeof usageWords)=>usageWords[key][{zh:0,en:1,ja:2}[locale]];
    const num=(n?:number|null)=>n==null?'—':n.toLocaleString(locale);
    const {observed,sample,tokenUsage}=data;
    if(!observed){el('consumption').hidden=true;return;}
    el('consumption').hidden=false;
    // Explicit choices survive a refresh. Never mix a benchmark into the daily ledger.
    if(!mode)mode=sample&&!observed.clients.some(c=>c.model||c.traffic)&&!tokenUsage?.daily.length?'sample':'live';
    const trial=mode==='sample'&&sample?sample:null;
    el('meterModes').hidden=!sample;
    el('meterModes').setAttribute('aria-label',tr('usageSource'));
    for(const choice of ['live','sample'] as const){
      const button=el(choice==='live'?'meterLive':'meterSample');
      button.setAttribute('aria-pressed',String(choice==='sample'?!!trial:!trial));
      button.onclick=()=>{mode=choice;render(data,locale);};
    }
    const dates=data.usage;
    el('meterCaption').textContent=trial?trial.date+'  ·  '+tr('sampleScope'):
      dates[0].date+' — '+dates[dates.length-1].date+'  ·  '+tr('liveScope');
    const clients=observed.clients.map(({client,model,traffic})=>{
      const test=trial?.clients.find(c=>c.client===client);
      const stats=trial?test:model;
      const amount=stats?.input==null||stats.output==null?null:stats.input+stats.output;
      return {client,stats,amount,test,traffic,mcp:trial?test?.mcp:traffic?.mcp};
    });
    const counted=clients.filter(c=>c.stats?.calls!=null);
    const scored=trial?.clients.filter(c=>c.attempts>0)??[];
    const daily=tokenUsage?.daily??[];
    const mcp=trial?(scored.length&&scored.every(c=>c.mcp!==null)?scored.reduce((n,c)=>n+c.mcp!,0):null):
      (daily.length?daily.reduce((n,r)=>n+(r.kind==='start'||r.kind==='prompt'?0:r.calls),0):null);
    const totals=el('meterTotals');totals.replaceChildren();
    function metric(title:string,value:string,hint:string,cls=''){
      const block=node('div','meterMetric '+cls);
      block.append(node('span','',title),node('b','',value),node('small','',hint));
      totals.append(block);
    }
    const correct=scored.reduce((n,c)=>n+c.correct,0),attempts=scored.reduce((n,c)=>n+c.attempts,0);
    metric(tr('responses'),num(counted.length?counted.reduce((n,c)=>n+c.stats!.calls!,0):null),tr('observedCalls'),'primaryMeter');
    metric(tr('reportTotal'),num(counted.length&&counted.every(c=>c.amount!=null)?counted.reduce((n,c)=>n+c.amount!,0):null),tr('inOut'));
    metric(tr('tools'),num(mcp),tr('toolsHint'));
    if(trial)metric(tr('answered'),attempts?correct+' / '+attempts:'—',tr('scored'),'goodMeter');
    else metric(tr('reduction'),num(daily.length?daily.reduce((n,r)=>n+r.saved,0):null),'Token · o200k_base','goodMeter');
    const list=el('meterClients');
    const open=new Set(Array.from(list.querySelectorAll('details[open]'),n=>n.id));
    list.replaceChildren();
    for(const {client,stats,test,amount,traffic,mcp} of clients){
      const row=node('details','clientMeter '+client);
      row.id='usage-'+client;row.open=open.has(row.id);
      const header=node('summary','clientHead');
      const brand=node('span','meterBrand',names[client]);
      const chip=node('span','meterStatus',stats?.calls==null?tr(trial?'notTested':'notObserved'):
        trial?tr('answered')+' '+test?.correct+'/'+test?.attempts:tr('responses')+' '+num(stats.calls));
      if(stats?.calls!=null)chip.classList.add(trial&&test?.correct!==test?.attempts?'mixed':'available');
      const figures=node('span','meterValues');
      if(trial&&stats?.calls!=null)figures.append(node('span','',tr('responses')+' '+num(stats.calls)));
      figures.append(node('span','','MCP '+num(mcp)),node('strong','',num(amount)+' Token'));
      header.append(brand,chip,figures,node('span','meterChevron','⌄'));
      const detail=node('div','clientDetail');
      const facts=node('dl','clientNumbers');
      const fact=(label:string,v:string)=>{const group=node('div','');group.append(node('dt','',label),node('dd','',v));facts.append(group);};
      fact(tr('modelIn'),num(stats?.input));fact(tr('modelOut'),num(stats?.output));
      fact(tr('cacheRead'),num(stats?.cached));
      if(!trial&&stats&&'cacheWrite' in stats)fact(tr('cacheCreate'),num(stats.cacheWrite));
      if(trial){
        const range=(a?:number|null,b?:number|null)=>a==null||b==null?'—':a+'% → '+b+'%';
        fact(tr('shortLimit'),range(test?.shortBefore,test?.shortAfter));
        fact(tr('weekLimit'),range(test?.weekBefore,test?.weekAfter));
      }else{
        fact(tr('overhead'),num(traffic?traffic.sent+traffic.received:null));
        fact(tr('reduction'),num(traffic?.saved));
      }
      const note=stats?.calls!=null?tr(client==='codex'?'cachePart':'cacheExtra'):tr(trial?'attemptsOnly':'notObserved');
      detail.append(facts,node('p','meterFoot',[test?.model,note].filter(Boolean).join(' · ')));
      row.append(header,detail);list.append(row);
    }
    const testSavings=el('trialSavings');
    testSavings.replaceChildren();
    const sampleUsage=trial?.injections;
    testSavings.hidden=!sampleUsage;
    if(sampleUsage){
      const {sent,saved}=sampleUsage;
      const before=sent+saved;
      const title=node('div','savingLegend');
      const pct=before?(100*saved/before).toLocaleString(locale,{maximumFractionDigits:1})+'%':'—';
      title.append(node('span','',tr('trialSavings')),node('strong','',tr('lessAfterDedup')+' '+num(saved)+' Token · '+pct));
      const track=node('div','savingTrack');
      track.style.setProperty('--used',before?100*sent/before+'%':'0%');
      track.hidden=!before;
      testSavings.append(title,track,node('span','',tr('beforeDedup')+' '+num(before)+' → '+tr('afterDedup')+' '+num(sent)+' Token'));
    }
    el('meterHint').textContent=tr(trial?'sampleHint':observed.unavailable?'usageUnavailable':counted.length?'liveHint':'noLive');
    el('meterExtra').textContent=tr(trial?'sampleMethod':'localMethod')+(sampleUsage?' '+tr('trialMethod'):'');
  };
}
