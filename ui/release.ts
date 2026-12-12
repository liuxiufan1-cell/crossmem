import type {Locale} from './i18n.js';

export const releaseLabels={
  cloudOff:['请先选择 Supabase。','Select Supabase first.','先に Supabase を選んでください。'],
  archiveOff:['请先选择归档方式。','Choose an archive provider first.','先にアーカイブ方法を選んでください。'],
  PASS:['正常','Pass','正常'],WARN:['注意','Warning','注意'],FAIL:['失败','Failed','失敗'],
  plugin:['插件','plugin','プラグイン'],
  vault:['Obsidian 笔记目录','Obsidian vault','Obsidian 保管庫'],
  build:['构建文件','Build files','ビルド成果物'],
  searchIndex:['全文索引','Full-text index','全文検索索引'],
  built:['已找到服务和钩子','Server and hooks found','サーバーとフックを確認済み'],
  notBuilt:['请先运行 npm run build','Run npm run build first','先に npm run build を実行してください'],
  noIndex:['尚未建立，请重建索引。','Index missing. Rebuild it in Settings.','索引がありません。再構築してください。'],
  noPlugin:['未安装，未使用该客户端时可忽略。','Not installed. Ignore if unused.','未導入です。使わない場合は不要です。'],
  disabled:['插件未启用，请检查客户端设置。','Plugin disabled. Check client settings.','プラグインが無効です。設定を確認してください。'],
  configError:['请检查配置文件','Check configuration','設定ファイルを確認してください'],
  fallbackError:['操作未完成，请检查本地设置、权限和网络后重试。','Check local settings, permissions and network, then retry.','ローカル設定・権限・通信を確認してから再試行してください。'],
  welcome:['欢迎使用 CrossMem','Welcome to CrossMem','CrossMem へようこそ'],
  start:['先确认笔记位置，再连接客户端。只用关键词检索也能开始。','Check your vault and connect a client. Keyword search works without a model.','保管庫とクライアントを確認します。モデルなしでもキーワード検索を使えます。'],
  open:['查看三步引导','Open setup guide','3 ステップで設定'],
  skip:['暂时跳过','Skip for now','後で設定'],
  custom:['推荐配置为整机内存和首次安装预留空间的建议值，非最低要求。增强检索仅支持 Windows x64，使用 CPU，无需独立显卡。','Suggested system RAM and free space for a first install, not minimums. Enhanced search runs on Windows x64 CPUs. No discrete GPU required.','初回導入時の推奨メモリと空き容量の目安です。最低要件ではありません。拡張検索は Windows x64 の CPU で実行し、専用 GPU は不要です。'],
  ram:['内存','RAM','メモリ'],disk:['可用空间','free space','空き容量'],
  runtime:['运行组件安装失败。检查 npm 和网络后重试。','Runtime setup failed. Check npm and your connection, then retry.','ランタイムの準備に失敗しました。npm と接続を確認してください。'],
  diskFull:['磁盘空间不足，请释放空间后重试。','Not enough disk space. Free space and retry.','空き容量を増やして再試行してください。'],
  write:['无法写入模型文件。检查磁盘空间和目录写入权限。','Could not write the model. Check disk space and directory access.','モデルを書き込めません。空き容量とフォルダーの権限を確認してください。'],
  curl:['未找到 curl.exe。请检查 Windows 的 curl 安装。','curl.exe was not found. Check your Windows curl installation.','curl.exe がありません。Windows の curl を確認してください。'],
  missing:['模型文件缺失或不完整，请重新启用。','Model files are missing or incomplete. Reinstall to repair.','モデルファイルが不足しています。再インストールしてください。'],
  interrupted:['上次安装中断，请重试。已校验的文件会复用。','Installation was interrupted. Retry to reuse verified files.','前回の処理が中断されました。検証済みファイルを再利用して再試行できます。'],
  timeout:['下载超时，请检查网络后重试。','Download timed out. Check the network and retry.','ダウンロードがタイムアウトしました。接続を確認してください。'],
  download:['模型下载失败。检查能否访问 ModelScope 后重试。','Download failed. Check access to ModelScope and retry.','モデルの取得に失敗しました。ModelScope への接続を確認してください。'],
  index:['索引构建失败。检查内存和本地索引，尝试轻量档。','Indexing failed. Check available memory and the local index, or try Light.','索引作成に失敗しました。メモリと索引を確認するか、軽量モデルをお試しください。'],
  ready:['当前可继续使用','Still available','引き続き使用可能'],
  check:['查找接续任务','Find a task to resume','再開するタスクを検索'],
  placeholder:['用自然语言描述要继续的工作，或输入 #编号','Describe the work to resume or enter #ID','再開する作業の内容または #番号'],
  lookup:['本地检索','Search locally','ローカル検索'],
  searching:['正在检索本地记录…','Searching local records…','ローカルの記録を検索中…'],
  matched:['找到匹配任务，请核对进度。','Match found. Check its progress.','一致するタスクの進捗を確認してください。'],
  review:['待核实 · 请比较项目和下一步，核对后再接续。','Needs review · Compare projects and next steps before resuming.','要確認 · プロジェクトと次の作業を比較してから再開してください。'],
  empty:['没有匹配的未完成任务。试试项目名、原词或 #编号。已完成任务请在下方查找。','No open task matched. Try a project name, original term or #ID. Search completed work below.','未完了のタスクに一致しません。プロジェクト名、元の用語、#番号で再検索してください。完了済みは下で探せます。'],
  failed:['检索失败，请检查本地数据库和配置后重试。','Search failed. Check your local database and configuration, then retry.','検索できませんでした。ローカル DB と設定を確認して再試行してください。'],
  fallback:['本地模型不可用，已尝试关键词和历史记录。','Model unavailable. Tried keywords and local history.','モデルが使えないため、キーワードと履歴を検索しました。'],
  retry:['重试','Retry','再試行'],emptyCards:['没有符合条件的记录。可以切换分类，或清除搜索条件。','No matching entries. Try another tab or clear your search.','該当する記録がありません。分類を変えるか検索を解除してください。'],
  clear:['清除搜索','Clear search','検索を解除'],
  example:['在已连接的客户端里说“保存当前项目的进度和下一步”，即可建立第一张任务卡。','Ask a connected client to save the current project’s progress and next step to create a task.','接続したクライアントに「現在の進捗と次の作業を保存して」と依頼すると、タスクが作成されます。'],
  link:['查看记录','View timeline','履歴を見る'],
  local:['仅读取本地记录，不会执行任务或修改进度。','Read-only. This does not execute tasks or change progress.','ローカル記録の参照のみで、実行や進捗の変更は行いません。'],
  estimate:['估算值 · 非账单','Estimate · Not billing','推定値 · 請求額ではありません'],
  loadError:['设置未加载，请检查配置路径与插件连接，然后重试。','Settings could not load. Check the config path and plugin connection.','設定を読み込めません。設定ファイルの場所と接続を確認してください。'],
} as const;
type Key=keyof typeof releaseLabels;
export const label=(key:Key,locale:Locale)=>releaseLabels[key][{zh:0,en:1,ja:2}[locale]];
export function issueText(issue:string|undefined,locale:Locale){
  const table:Record<string,Key>={runtime:'runtime',disk:'diskFull',write:'write',curl:'curl',missing:'missing',interrupted:'interrupted',
    timeout:'timeout',download:'download',index:'index'};
  return label(table[issue??'']??'failed',locale);
}

export function bindRelease(
  lookup:(query:string)=>Promise<any>,open:(id:number)=>void,locale:()=>Locale
){
  const el=(id:string)=>document.getElementById(id)!;
  const prompt=el('resumeQuery') as HTMLInputElement;
  const btn=el('resumeBtn') as HTMLButtonElement;
  const area=el('resumeResults');
  const key='crossmem-intro-040';
  let response:any,serial=0,loading=false;
  const t=(k:Key)=>label(k,locale());
  const finish=()=>{
    el('welcome').hidden=true;
    try{localStorage.setItem(key,'1')}catch{}
  };
  el('skipWelcome').onclick=finish;
  el('openWelcome').onclick=finish;
  el('reloadState').onclick=()=>location.reload();
  function show(){
    const status:Key=loading?'searching':response?.status;
    area.hidden=!status;area.replaceChildren();
    if(!status)return;
    area.dataset.status=status;
    const message=document.createElement('strong');
    message.textContent=(response?.degraded?t('fallback')+' ':'')+t(status);area.append(message);
    for(const c of response?.candidates??[]){
      const row=document.createElement('button');row.type='button';row.className='lookupResult';
      const title=document.createElement('b'),next=document.createElement('span'),action=document.createElement('span');
      title.textContent=c.project+' · #'+c.source+' · '+c.title;
      next.textContent=c.pending??'';action.textContent=t('link')+' →';
      row.append(title,next,action);row.onclick=()=>open(c.source);area.append(row);
    }
    btn.textContent=t(status==='failed'?'retry':'lookup');
  }
  prompt.oninput=()=>{serial++;loading=false;response=undefined;area.hidden=true;btn.disabled=false;btn.textContent=t('lookup')};
  el('resumeForm').onsubmit=async e=>{
    e.preventDefault();
    const query=prompt.value.trim();
    if(!query||loading)return;
    const request=++serial;
    loading=true;response=undefined;btn.disabled=true;show();
    try{
      const result=await lookup(query);
      if(request===serial)response=result;
    }catch{if(request===serial)response={status:'failed'}}
    finally{if(request===serial){loading=false;btn.disabled=false;show()}}
  };
  return {
    translate(){
      document.querySelectorAll<HTMLElement>('[data-release]').forEach(n=>n.textContent=t(n.dataset.release as Key));
      prompt.placeholder=t('placeholder');prompt.setAttribute('aria-label',t('placeholder'));
      show();
    },
    firstRun(empty:boolean){
      let done=false;
      try{done=localStorage.getItem(key)==='1'}catch{}
      el('welcome').hidden=done||!empty;
    }
  };
}
