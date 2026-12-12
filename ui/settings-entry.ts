import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import {bindRelease,issueText,label as releaseText} from './release.js';
import {initDashboard} from './dashboard.js';
import { detectInitialLocale, I18N, type Locale, type UiDict } from './i18n.js';

type ActionName =
  | 'modelStatus' | 'modelInstall' | 'modelPause' | 'modelRemove'
  | 'taskLookup' | 'dashboard' | 'outcomeText' | 'cardPage' | 'cardEvents' | 'saveOutcome'
  | 'getState'
  | 'saveConfig'
  | 'saveSecret'
  | 'rebuildIndex'
  | 'testCloud'
  | 'testArchive'
  | 'applyClients'
  | 'runDoctor'
  | 'checkUpdate'
  | 'applyUpdate';

interface CardRow { source:number;note?:string;notePending:number;card:string; title:string; cwd:string; origin:string; participants:string; revision:number; evidence:string; pending:string; updated:string }
interface UiState {
  model?: ModelInfo;
  taskCounts?:Record<string,number>;
  taskCards?: CardRow[];
  version?: string;
  configPath: string;
  configExists: boolean;
  config: {
    vaultDir: string;
    stateDir: string;
    search:{defaultLimit:number;maxCharsPerItem:number;compactRecall:boolean};
    preset: 'default' | 'developer' | 'language-learner';
    layout: {
      notes: string;
      inbox: string;
      knowledge: string;
      projects: string;
      study: string;
      handbooks: string;
    };
    cloud: {
      enabled: boolean;
      provider: 'none' | 'supabase';
      url: string;
      publishableKey: string;
      secretName: string;
    };
    coldArchive: {
      enabled: boolean;
      provider: 'none' | 'local' | 'google-drive' | 'webdav' | 's3';
      localDir?: string;
      googleDrive?: { folderId?: string; folderName?: string; secretName?: string };
      webdav?: { baseUrl?: string; remoteDir?: string; username?: string; secretName?: string };
      s3?: { endpoint?: string; region?: string; bucket?: string; prefix?: string; secretName?: string };
    };
    update?: {
      enabled: boolean;
      autoApply: boolean;
      checkIntervalHours: number;
      repo: string;
    };
  };
  status: {
    vaultExists: boolean;
    indexExists: boolean;
    snapshotExists: boolean;
    cloudEnabled: boolean;
    coldArchiveEnabled: boolean;
    coldArchiveProvider: string;
  };
  secretsStatus: {
    cloud: boolean;
    googleDrive: boolean;
    webdav: boolean;
    s3: boolean;
  };
  updateStatus?: {
    currentVersion: string;
    latestVersion?: string;
    updateAvailable: boolean;
    releaseUrl?: string;
    lastCheckedAt?: string;
    lastUpdatedAt?: string;
    gitRepo: boolean;
    workingTreeClean: boolean;
    currentBranch?: string;
  };
  doctor?: {
    ok: boolean;
    checks: { name: string; status: 'PASS' | 'WARN' | 'FAIL'; detail: string }[];
  };
}

const isMcpApp = window.parent !== window;
let mcpApp: App | null = null;
let currentState: UiState | null = null;
let clientsInitialized = false;
let currentLocale: Locale = detectInitialLocale();

function t(): UiDict {
  return I18N[currentLocale];
}

function $(id: string): HTMLElement {
  return document.getElementById(id)!;
}

function input(id: string): HTMLInputElement {
  return document.getElementById(id) as HTMLInputElement;
}

function select(id: string): HTMLSelectElement {
  return document.getElementById(id) as HTMLSelectElement;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
function showToast(msg: string, kind: 'ok' | 'err' | 'info' = 'info'): void {
  const el = $('toast');
  el.textContent = msg;
  el.className = `toast show ${kind}`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.className = `toast ${kind}`;
  }, kind === 'err' ? 6000 : 3500);
}

function setInlineStatus(id: string, msg: string, ok: boolean): void {
  const el = $(id);
  el.textContent = msg;
  el.className = `inline-status show ${ok ? 'ok' : 'err'}`;
}

function setDirty(dirty: boolean): void {
  $('btnSaveConfig').classList.toggle('unsaved',dirty);
  $('dirtyBadge').className = dirty ? 'dirty-pill show' : 'dirty-pill';
}

const dash=initDashboard(callAction,showToast);
let release:ReturnType<typeof bindRelease>;
function applyLocale(locale: Locale): void {
  currentLocale = locale;
  release?.translate();
  dash.setLocale(locale);
  if(lastModel)renderModel(lastModel);
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale;
  const dict = t();

  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = el.dataset.i18n as keyof UiDict | undefined;
    if (key && typeof dict[key] === 'string') {
      el.textContent = dict[key] as string;
    }
  }
  for (const el of document.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]')) {
    const key = el.dataset.i18nPlaceholder as keyof UiDict | undefined;
    if (key && typeof dict[key] === 'string') {
      el.placeholder = dict[key] as string;
    }
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.lang-btn')) {
    btn.classList.toggle('active', btn.dataset.lang === locale);
  }
  if (currentState) {
    renderDynamicBadges(currentState);
    renderDoctor(currentState.doctor);
    void loadCards();
  } else {
    $('modeTag').textContent = isMcpApp ? dict.modeMcp : dict.modeWeb;
  }
}

function getCsrfToken(): string {
  return document.querySelector('meta[name="crossmem-csrf"]')?.getAttribute('content') || '';
}

async function callAction(action: ActionName, payload: Record<string, unknown> = {}): Promise<any> {
  if (isMcpApp && mcpApp) {
    const res = await mcpApp.callServerTool({
      name: 'crossmem_ui_action',
      arguments: { action, payload },
    });
    if (res.isError) {
      const errText = res.content?.map((c: any) => c.text || '').join(' ') || t().toastOpErr;
      throw new Error(errText);
    }
    return (res.structuredContent || {}) as Record<string, unknown>;
  }

  const resp = await fetch('/api/action', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CrossMem-Token': getCsrfToken(),
    },
    body: JSON.stringify({ action, payload }),
  });
  const data = (await resp.json()) as Record<string, unknown>;
  if (!resp.ok) {
    throw new Error(String(data.error || data.message || `HTTP ${resp.status}`));
  }
  return data;
}

function toggleProviderSections(): void {
  const cloudProvider = select('cloudProvider').value;
  $('cloudFields').style.display = cloudProvider === 'supabase' ? 'grid' : 'none';

  const archiveProvider = select('archiveProvider').value;
  $('archiveLocalFields').style.display = archiveProvider === 'local' ? 'grid' : 'none';
  $('archiveGdriveFields').style.display = archiveProvider === 'google-drive' ? 'grid' : 'none';
  $('archiveWebdavFields').style.display = archiveProvider === 'webdav' ? 'grid' : 'none';
  $('archiveS3Fields').style.display = archiveProvider === 's3' ? 'grid' : 'none';
}

function setBadge(id: string, ok: boolean, okText: string, warnText: string): void {
  const el = $(id);
  el.textContent = ok ? okText : warnText;
  el.className = `badge ${ok ? 'ok' : 'warn'}`;
}

function renderDoctor(doctor?: UiState['doctor']): void {
  const list = $('doctorList');
  list.textContent = '';
  if (!doctor?.checks?.length) return;
  for (const c of doctor.checks) {
    const row = document.createElement('div');
    row.className = 'doc-row';
    const tag = document.createElement('span');
    tag.className = `badge ${c.status === 'PASS' ? 'ok' : c.status === 'FAIL' ? 'err' : 'warn'}`;
    tag.textContent = releaseText(c.status,currentLocale);
    const name = document.createElement('strong');
    const tr=(key:Parameters<typeof releaseText>[0])=>releaseText(key,currentLocale);
    name.textContent = c.name.startsWith('Build artifacts')?tr('build'):
      c.name.startsWith('Obsidian Vault')?tr('vault'):c.name.startsWith('Local FTS5')?tr('searchIndex'):
      c.name.replace(/ plugin$/,' '+tr('plugin'));
    const detail = document.createElement('span');
    detail.className = 'muted';
    detail.textContent = c.detail.startsWith('server.js & runner.js')?tr('built'):
      c.detail.startsWith('Run "npm run build"')?tr('notBuilt'):
      c.detail.startsWith('Not built yet')?tr('noIndex'):
      c.detail.startsWith('Plugin manifest not installed')?tr('noPlugin'):
      c.detail.startsWith('Plugin disabled')?tr('disabled'):
      c.detail.replace(/^(Invalid or missing plugin configuration: |Missing at )/,tr('configError')+' · ');
    row.append(tag, name, detail);
    list.appendChild(row);
  }
}

function syncClientCheckboxes(doctor?: UiState['doctor']): void {
  if (clientsInitialized || !doctor?.checks?.length) return;
  clientsInitialized = true;
  const checkStatus = (label: string) => doctor.checks.find((c) => c.name === label)?.status === 'PASS';
  input('chkHermes').checked = doctor.checks.some(c=>c.name==='Hermes plugin' && c.status!=='FAIL');
  const hasAgy = checkStatus('Antigravity plugin');
  const hasClaude = checkStatus('Claude Code plugin');
  const hasCodex = checkStatus('Codex plugin');
  if (hasAgy || hasClaude || hasCodex) {
    input('chkAntigravity').checked = hasAgy;
    input('chkClaude').checked = hasClaude;
    input('chkCodex').checked = hasCodex;
  }
}

function renderDynamicBadges(state: UiState): void {
  const dict = t();
  const { status, secretsStatus } = state;
  $('modeTag').textContent = isMcpApp ? dict.modeMcp : dict.modeWeb;
  setBadge('badgeVault', status.vaultExists, dict.vaultReady, dict.vaultMissing);
  setBadge('badgeIndex', status.indexExists, dict.indexReady, dict.indexMissing);
  setBadge('badgeCloud', status.cloudEnabled, dict.cloudOn, dict.cloudOff);
  setBadge(
    'badgeArchive',
    status.coldArchiveEnabled,
    `${dict.archiveOnPrefix}${dict.providerLabels[status.coldArchiveProvider] || status.coldArchiveProvider}`,
    dict.archiveOff
  );
  setBadge('badgeCloudSecret', secretsStatus.cloud, dict.secretSaved, dict.secretMissing);
  setBadge('badgeGdriveSecret', secretsStatus.googleDrive, dict.secretSaved, dict.secretMissing);
  setBadge('badgeWebdavSecret', secretsStatus.webdav, dict.secretSaved, dict.secretMissing);
  setBadge('badgeS3Secret', secretsStatus.s3, dict.secretSaved, dict.secretMissing);

  const up = state.updateStatus;
  const ver = up?.currentVersion || state.version || '0.4.0';
  const verEl = $('badgeVersion');
  verEl.textContent = `v${ver}`;
  verEl.className = 'badge ok';

  const upBadge = $('badgeUpdateState');
  const linkEl = $('updateReleaseLink') as HTMLAnchorElement;
  if (up?.updateAvailable && up.latestVersion) {
    upBadge.textContent = `${dict.updateAvailablePrefix}${up.latestVersion}`;
    upBadge.className = 'badge warn';
    if (up.releaseUrl) {
      linkEl.href = up.releaseUrl;
      linkEl.style.display = 'inline';
    }
  } else {
    upBadge.textContent = dict.updateUpToDate;
    upBadge.className = 'badge ok';
    linkEl.style.display = 'none';
  }
}

type TaskStage = 'active'|'sleeping'|'completed'|'archived';
const cardLabels = {
  zh:['进行中','休眠','已完成','归档','按任务、项目或内容搜索','上一页','下一页','暂无匹配的任务','查看进度历史','保存成果到知识库','成果笔记','7 天无进展的任务转入休眠，完成 3 天后自动归档。原始记录保留。','暂无进行中的任务。保存第一条进度后，单端和跨端任务都会显示在这里。','重试入库','阶段笔记','待入库'],
  ja:['進行中','休止中','完了','アーカイブ','タスク・プロジェクト・内容を検索','前へ','次へ','該当するタスクはありません','履歴を見る','成果をノートに保存','成果ノート','7日間更新がなければ休止、完了から3日後にアーカイブします。履歴は保持されます。','進行中のタスクはありません。最初の進捗を保存すると表示されます。','保存を再試行','途中経過','保存待ち'],
  en:['Active','Dormant','Completed','Archived','Find a task, project or result','Previous','Next','No matching tasks','View history','Save outcome to notes','Outcome note','Dormant after 7 days without progress. Archived 3 days after completion. History is retained.','No active tasks. Tasks appear when the first checkpoint is saved.','Retry saving','Stage note','Pending notes']
};
const filters:TaskStage[]=['active','sleeping','completed','archived'];
let stage:TaskStage='active';
let pageOffset=0;
let requestId=0;
let timer:number|undefined;
async function loadCards(){
  const request=++requestId;
  try {
    const panel=await callAction('cardPage',{stage,offset:pageOffset,query:input('taskSearch').value});
    if(request!==requestId)return;
    pageOffset=panel.offset;
    const l=cardLabels[currentLocale];
    input('taskSearch').placeholder=l[4];
    input('taskSearch').setAttribute('aria-label',l[4]);
    $('taskPolicy').textContent=l[11];
    filters.forEach((value,i)=>{
      const button=$('tasks-'+value);
      button.textContent=l[i]+' '+panel.counts[value];
      button.setAttribute('aria-pressed',String(stage===value));
    });
    $('cardPager').hidden=panel.total<=10;
    $('cardPageNumber').textContent=(pageOffset/10+1)+' / '+Math.ceil(panel.total/10);
    const prev=$('cardPrev') as HTMLButtonElement, next=$('cardNext') as HTMLButtonElement;
    prev.textContent=l[5];prev.disabled=pageOffset===0;
    next.textContent=l[6];next.disabled=pageOffset+10>=panel.total;
    renderCards(panel.cards);
    if(!panel.total){
      const box=$('taskCards');
      const filtered=!!input('taskSearch').value;
      const empty=!filtered&&!Object.values(panel.counts).some(n=>Number(n)>0);
      box.textContent=releaseText(empty?'example':'emptyCards',currentLocale);
      if(filtered){
        const clear=document.createElement('button');clear.type='button';clear.textContent=releaseText('clear',currentLocale);
        clear.onclick=()=>{input('taskSearch').value='';pageOffset=0;void loadCards()};
        box.append(clear);
      }
    }
  }catch{
    if(request===requestId){
      $('taskCards').textContent=releaseText('failed',currentLocale);
      $('cardPager').hidden=true;
    }
  }
}
function bindCardFilters(){
  filters.forEach(value=>{
    $('tasks-'+value).onclick=()=>{stage=value;pageOffset=0;void loadCards();};
  });
  $('cardPrev').onclick=()=>{pageOffset=Math.max(0,pageOffset-10);void loadCards();};
  $('cardNext').onclick=()=>{pageOffset+=10;void loadCards();};
  input('taskSearch').oninput=()=>{
    window.clearTimeout(timer);
    ++requestId;
    timer=window.setTimeout(()=>{pageOffset=0;void loadCards();},200);
  };
  $('refreshTasks').onclick=()=>{void loadCards();void dash.load()};
}
function cardActions(card:CardRow,entry:HTMLDetailsElement){
  const l=cardLabels[currentLocale];
  const controls=document.createElement('div');
  controls.className='card-buttons';
  const history=document.createElement('button');
  history.type='button';history.textContent=l[8];
  const records=document.createElement('ol');
  records.hidden=true;
  history.onclick=async()=>{
    if(records.childElementCount){records.hidden=!records.hidden;return;}
    history.disabled=true;
    try{
      const result=await callAction('cardEvents',{source:card.source});
      if(result.title && result.title!==card.title){
        const full=document.createElement('p');
        full.textContent=result.title;
        records.append(full);
      }
      for(const e of result.events){
        const li=document.createElement('li');
        li.textContent='r'+e.revision+' · '+e.client+' · '+new Date(e.updated).toLocaleString(currentLocale)+' — '+e.evidence+(e.pending?'\n → '+e.pending:'')+(e.note?'\n'+e.note:'');
        records.append(li);
      }
      records.hidden=false;
    }catch(error){showToast(formatActionError(error),'err');}
    finally{history.disabled=false;}
  };
  controls.append(history);
  if(card.note){
    const link=document.createElement('button');link.type='button';
    link.textContent=(card.pending?l[14]:l[10])+' ↗';
    link.title=card.note;
    link.onclick=()=>void dash.showNote(card.source,card.revision);
    controls.append(link);
  }
  if(card.notePending || (!card.pending && !card.note)){
    const save=document.createElement('button');
    save.type='button';
    save.textContent=card.notePending ? l[13]+' ('+card.notePending+')' : l[9];
    save.onclick=async()=>{
      save.disabled=true;
      try{await callAction('saveOutcome',{source:card.source,retry:Boolean(card.notePending)});await loadCards();}
      catch(error){showToast(formatActionError(error),'err');}
      finally{save.disabled=false;}
    };
    controls.append(save);
  }
  entry.append(controls,records);
}

function renderCards(cards: CardRow[]) {
  const box = $('taskCards');
  const labels = {
    zh: ['暂无任务。','已完成','下一步','验证记录','项目目录','参与端'],
    en: ['No tasks yet.','Completed','Next','Evidence','Directory','Clients'],
    ja: ['タスクはまだありません。','完了','次の作業','検証記録','作業先','参加クライアント'],
  }[currentLocale];
  const expanded = new Set(Array.from(box.querySelectorAll<HTMLDetailsElement>('details[open]'), item => item.dataset.card));
  box.replaceChildren();
  if (!cards.length) { box.textContent = labels[0]; return; }
  for (const card of cards) {
    const entry = document.createElement('details');
    entry.className = 'task-entry';
    entry.dataset.card = card.card;
    entry.open = expanded.has(card.card);
    const summary = document.createElement('summary');
    summary.textContent = card.title;
    const status = document.createElement('span');
    status.className = 'task-stage';
    status.textContent = card.pending ? labels[2]+' · '+card.pending : labels[1];
    if(card.notePending)status.textContent+=' · '+cardLabels[currentLocale][15]+' '+card.notePending;
    summary.append(status);
    entry.append(summary);
    const clients = [...new Set([card.origin, ...(card.participants || '').split(',').filter(Boolean)])].join(' → ');
    for (const text of [labels[3]+' · '+card.evidence, labels[4]+' · '+card.cwd, labels[5]+' · '+clients, '#'+card.source+' · '+card.card+' · r'+card.revision+' · '+new Date(card.updated).toLocaleString(currentLocale)]) {
      const line = document.createElement('p'); line.textContent = text; entry.append(line);
    }
    cardActions(card,entry);
    box.append(entry);
  }
}
function renderState(state: UiState): void {
  void loadCards();
  currentState = state;
  $('loadFailure').hidden=true;
  release.firstRun(!state.configExists||!Object.values(state.taskCounts??{}).some(n=>n>0));
  void dash.load();
  $('versionFoot').textContent='v'+(state.version||'0.4.0');
  input('recallLimit').value=String(state.config.search?.defaultLimit??10);
  input('recallChars').value=String(state.config.search?.maxCharsPerItem??600);
  input('compactRecall').checked=Boolean(state.config.search?.compactRecall);
  if (state.model) renderModel(state.model);
  const { config } = state;

  $('configPathLabel').textContent = state.configPath;

  input('vaultDir').value = config.vaultDir || '';
  input('stateDir').value = config.stateDir || '';
  select('preset').value = config.preset || 'default';
  input('layoutKnowledge').value = config.layout.knowledge || '';
  input('layoutInbox').value = config.layout.inbox || '';
  input('layoutHandbooks').value = config.layout.handbooks || '';
  input('layoutNotes').value = config.layout.notes || '';
  input('layoutProjects').value = config.layout.projects || '';
  input('layoutStudy').value = config.layout.study || '';

  select('cloudProvider').value = config.cloud.enabled ? config.cloud.provider : 'none';
  input('cloudUrl').value = config.cloud.url || '';
  input('cloudPublishableKey').value = config.cloud.publishableKey || '';
  input('cloudSecretName').value = config.cloud.secretName || 'cloud_token';

  select('archiveProvider').value = config.coldArchive.enabled ? config.coldArchive.provider : 'none';
  input('archiveLocalDir').value = config.coldArchive.localDir || '';
  input('gdriveFolderId').value = config.coldArchive.googleDrive?.folderId || '';
  input('gdriveFolderName').value = config.coldArchive.googleDrive?.folderName || 'crossmem-cold-archive';

  input('webdavBaseUrl').value = config.coldArchive.webdav?.baseUrl || '';
  input('webdavRemoteDir').value = config.coldArchive.webdav?.remoteDir || 'crossmem-cold-archive';
  input('webdavUsername').value = config.coldArchive.webdav?.username || '';

  input('s3Endpoint').value = config.coldArchive.s3?.endpoint || '';
  input('s3Region').value = config.coldArchive.s3?.region || 'auto';
  input('s3Bucket').value = config.coldArchive.s3?.bucket || '';
  input('s3Prefix').value = config.coldArchive.s3?.prefix || 'crossmem-cold-archive';

  input('updateEnabled').checked = config.update?.enabled ?? true;
  input('updateAutoApply').checked = config.update?.autoApply ?? false;
  input('updateIntervalHours').value = String(config.update?.checkIntervalHours ?? 24);
  input('updateRepo').value = config.update?.repo || 'liuxiufan1-cell/crossmem';

  renderDynamicBadges(state);
  toggleProviderSections();
  renderDoctor(state.doctor);
  syncClientCheckboxes(state.doctor);
  setDirty(false);
}

function collectConfigPayload(): Record<string, unknown> {
  const cloudProv = select('cloudProvider').value as 'none' | 'supabase';
  const archiveProv = select('archiveProvider').value as 'none' | 'local' | 'google-drive' | 'webdav' | 's3';

  const coldArchive: Record<string, unknown> = {
    enabled: archiveProv !== 'none',
    provider: archiveProv,
  };
  if (archiveProv === 'local') {
    coldArchive.localDir = input('archiveLocalDir').value.trim();
  } else if (archiveProv === 'google-drive') {
    coldArchive.googleDrive = {
      folderId: input('gdriveFolderId').value.trim() || undefined,
      folderName: input('gdriveFolderName').value.trim() || 'crossmem-cold-archive',
      secretName: currentState?.config.coldArchive.googleDrive?.secretName || 'google_drive_token',
    };
  } else if (archiveProv === 'webdav') {
    coldArchive.webdav = {
      baseUrl: input('webdavBaseUrl').value.trim(),
      remoteDir: input('webdavRemoteDir').value.trim() || 'crossmem-cold-archive',
      username: input('webdavUsername').value.trim() || undefined,
      secretName: currentState?.config.coldArchive.webdav?.secretName || 'webdav_secret',
    };
  } else if (archiveProv === 's3') {
    coldArchive.s3 = {
      endpoint: input('s3Endpoint').value.trim(),
      region: input('s3Region').value.trim() || 'auto',
      bucket: input('s3Bucket').value.trim(),
      prefix: input('s3Prefix').value.trim() || 'crossmem-cold-archive',
      secretName: currentState?.config.coldArchive.s3?.secretName || 's3_secret',
    };
  }

  return {
    search:{defaultLimit:input('recallLimit').valueAsNumber,maxCharsPerItem:input('recallChars').valueAsNumber,
      compactRecall:input('compactRecall').checked},
    vaultDir: input('vaultDir').value.trim(),
    stateDir: input('stateDir').value.trim(),
    preset: select('preset').value,
    layout: {
      knowledge: input('layoutKnowledge').value.trim(),
      inbox: input('layoutInbox').value.trim(),
      handbooks: input('layoutHandbooks').value.trim(),
      notes: input('layoutNotes').value.trim(),
      projects: input('layoutProjects').value.trim(),
      study: input('layoutStudy').value.trim(),
    },
    cloud: {
      enabled: cloudProv === 'supabase',
      provider: cloudProv,
      url: input('cloudUrl').value.trim(),
      publishableKey: input('cloudPublishableKey').value.trim(),
      secretName: input('cloudSecretName').value.trim() || 'cloud_token',
    },
    coldArchive,
    update: {
      enabled: input('updateEnabled').checked,
      autoApply: input('updateAutoApply').checked,
      checkIntervalHours: Math.max(1, Math.min(720, Number(input('updateIntervalHours').value) || 24)),
      repo: input('updateRepo').value.trim() || 'liuxiufan1-cell/crossmem',
    },
  };
}

function validateConfigDraft(draft: Record<string, any>): string | null {
  const dict = t();
  if (!draft.vaultDir) return dict.valVaultRequired;
  if (!draft.stateDir) return dict.valStateRequired;
  if (draft.cloud?.enabled && draft.cloud?.provider === 'supabase') {
    if (!draft.cloud.url) return dict.valSupabaseUrl;
    if (!draft.cloud.publishableKey) return dict.valSupabaseKey;
  }
  const ca = draft.coldArchive;
  if (ca?.enabled) {
    if (ca.provider === 'local' && !ca.localDir) return dict.valLocalDir;
    if (ca.provider === 'webdav' && !ca.webdav?.baseUrl) return dict.valWebdavUrl;
    if (ca.provider === 's3' && (!ca.s3?.endpoint || !ca.s3?.bucket)) return dict.valS3Req;
  }
  return null;
}

function formatActionError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (
    raw.includes('-32602') ||
    raw.includes('Invalid option') ||
    raw.includes('Unsupported action') ||
    raw.includes('crossmem_ui_action')
  ) {
    return t().errMcpStale;
  }
  return releaseText('fallbackError',currentLocale);
}

function formatUpdateFailure(res: Record<string, any>): string {
  const dict = t();
  switch (res.reason) {
    case 'update_busy':
      return dict.updateBusy;
    case 'dirty_working_tree':
      return dict.updateDirtyWarn;
    case 'not_git_repo':
      return dict.updateNotGitRepo;
    case 'git_pull_failed':
      return dict.updatePullFailed;
    case 'npm_install_failed':
      return dict.updateInstallRolledBack;
    case 'build_failed':
      return dict.updateBuildRolledBack;
    default:
      return String(res.error || res.message || dict.toastOpErr);
  }
}

async function runWithBusy(btnId: string, fn: () => Promise<void>): Promise<void> {
  const btn = document.getElementById(btnId) as HTMLButtonElement | null;
  if (btn) btn.disabled = true;
  try {
    await fn();
  } catch (err) {
    showToast(formatActionError(err), 'err');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function bindSecretSaver(
  btnId: string,
  inputId: string,
  resolveSecretName: () => string,
  labelKey: 'secretLabelCloud' | 'secretLabelGdrive' | 'secretLabelWebdav' | 'secretLabelS3'
): void {
  $(btnId).addEventListener('click', () =>
    runWithBusy(btnId, async () => {
      const dict = t();
      const label = dict[labelKey];
      const secretVal = input(inputId).value.trim();
      if (!secretVal) {
        showToast(`${dict.msgEnterSecretPrefix}${label}`, 'err');
        return;
      }
      const res = await callAction('saveSecret', { name: resolveSecretName(), value: secretVal });
      input(inputId).value = '';
      renderState(res as UiState);
      showToast(`${label}${dict.msgSecretSavedSuffix}`, 'ok');
    })
  );
}

import { levelByModel, policies, primaryModels } from '../src/search/retrieval-policy.js';
import type { Tier as ModelTier } from '../src/search/model-catalog.js';
const modelSize={legacy:135,base:296,bge:587,small:135,large:579};
const modelNames = {small:'E5 Small',base:'E5 Base',large:'E5 Large',legacy:'MiniLM',bge:'BGE-M3'};
const tierText = {
  zh: {
    title:'本地检索模型', hint:'支持多语言检索。选择档位后，点击下方按钮才会下载或切换。',
    names:['低 · 轻量','中 · 均衡','高 · 深度'],
    notes:['日常查词、短笔记，按需核对历史。','多语言笔记，支持拆分两部分查询。','复杂问题，优先对照多份证据和历史版本。'],
    active:'使用中', saved:'已下载', switch:'切换并启用', install:'下载并启用', pause:'暂停', resume:'重新启用', remove:'移除所选模型',
    current:'当前模型', none:'仅基础检索', legacy:'兼容模型', shared:'各档共用约 390 MB 运行组件，索引另计。高档不保证每种语言都更准。',
    confirm:'确认移除此模型和它的索引？笔记、记忆与任务卡都会保留。', wait:'正在准备，完成后自动切换。请保持设置中心运行。', fail:'准备失败，可重试。', disk:'模型文件'
  },
  en: {
    title:'Local search model',hint:'Multilingual search. Choose a tier, then use the button below to download or switch.',
    names:['Low · Light','Medium · Balanced','High · Deep'],
    notes:['Short notes and history on demand.','Multilingual notes and up to two query parts.','Compare evidence and earlier revisions for complex queries.'],
    active:'Active',saved:'Installed',switch:'Switch and enable',install:'Download and enable',pause:'Pause',resume:'Resume',remove:'Remove selected model',
    current:'Current model',none:'Basic search only',legacy:'Alternative',shared:'All tiers share a ~390 MB runtime. Index space is extra. Larger models may not improve every language.',
    confirm:'Remove this model and its index? Notes, memories and tasks will be kept.',wait:'Keep Settings open. The model switches when ready.',fail:'Setup failed. Retry.',disk:'Model files'
  },
  ja: {
    title:'ローカル検索モデル',hint:'多言語検索に対応。モデルを選び、下のボタンでダウンロードまたは切り替えます。',
    names:['低 · 軽量','中 · バランス','高 · 詳細'],
    notes:['短いメモと必要に応じた履歴検索。','多言語検索と最大2分割の照合。','複数の根拠と過去の版を優先して照合。'],
    active:'使用中',saved:'保存済み',switch:'切り替えて有効化',install:'ダウンロードして有効化',pause:'一時停止',resume:'再開',remove:'選択したモデルを削除',
    current:'現在のモデル',none:'基本検索のみ',legacy:'互換モデル',shared:'共通の実行環境は約390 MB。索引は別途必要です。大型でも言語によって精度は異なります。',
    confirm:'このモデルと索引を削除しますか？メモ、記憶、タスクは保持されます。',wait:'準備完了後に切り替わります。設定画面を開いたままにしてください。',fail:'準備に失敗しました。再試行できます。',disk:'モデルファイル'
  }
};
let selectedTier:ModelTier|undefined;
function renderTiers(model:ModelInfo) {
  const t=tierText[currentLocale];
  if(model.busy && model.tier)selectedTier=model.tier;
  selectedTier??=model.tier??model.current??'legacy';
  const tier=selectedTier;
  $('tierTitle').textContent=t.title;
  $('tierHint').textContent=t.hint;
  const box=$('tiers');
  const focusId=box.contains(document.activeElement)?document.activeElement?.id:'';
  box.replaceChildren();
  const choices:ModelTier[]=[...primaryModels,'small','large'];
  for(const [i,id] of choices.entries()){
    const label=document.createElement('label');
    const alternate=i>=primaryModels.length;
    const policy=policies[levelByModel[id]];
    label.className='tier'+(alternate?' prior':'');
    const input=document.createElement('input');
    input.type='radio';input.name='modelTier';input.id='tier-'+id;
    input.checked=id===tier;input.disabled=model.busy||!model.supported;
    input.onchange=()=>{selectedTier=id;renderModel(model);};
    const heading=document.createElement('strong');
    heading.textContent=alternate?t.legacy:t.names[i];
    const status=document.createElement('span');
    status.className='tier-tag';
    status.textContent=model.current===id&&!model.paused?t.active:model.installed.includes(id)?t.saved:'';
    const subtitle=document.createElement('span');
    subtitle.className='tier-size';
    subtitle.textContent=modelNames[id]+' · '+modelSize[id]+' MB';
    label.append(input,heading,status,subtitle);
    const note=document.createElement('span');
    const range=policy.initial+' → '+policy.expanded;
    const detail={zh:'本地候选 '+range+' 条',en:'Local candidates '+range,ja:'ローカル候補 '+range+' 件'}[currentLocale];
    note.className='tier-note';
    const ram=[8,12,16,8,16][i], space=[1,1.5,2,1,2][i];
    note.textContent=(alternate?'':t.notes[i]+' ')+detail;
    const requirements=document.createElement('span');requirements.className='specLine';
    requirements.textContent=ram+' GB '+releaseText('ram',currentLocale)+' · '+space+' GB '+releaseText('disk',currentLocale);
    note.append(requirements);
    label.append(note);
    box.append(label);
  }
  if(focusId)document.getElementById(focusId)?.focus({preventScroll:true});
  const current=model.current ? modelNames[model.current] : t.none;
  const info=labels[currentLocale];
  const stages={absent:2,runtime:3,download:4,index:5,ready:6,paused:7,failed:8,removing:9};
  const status=model.busy?' · '+info[stages[model.phase]]:model.paused?' · '+info[7]:'';
  $('modelState').textContent=model.supported?t.current+' · '+current+status:info[17];
  $('modelPath').textContent=model.locations[tier];
  const failure=model.phase==='failed'&&model.tier===tier;
  const reason=model.issue==='checksum'?info[22]:model.issue==='ownership'?info[21]:issueText(model.issue,currentLocale);
  $('modelDetails').textContent=model.busy?t.wait:failure?t.fail+' '+reason+' '+releaseText('ready',currentLocale)+' · '+current:t.shared;
  $('modelDetails').classList.toggle('warning',failure);
  const loaded=(v:number)=>(v/1e6).toLocaleString(currentLocale,{maximumFractionDigits:1});
  const progress=$('progressInfo');
  progress.hidden=!model.busy;
  progress.textContent=model.busy?[modelNames[tier],info[stages[model.phase]],model.percent+'%',
    ...(model.totalBytes?[loaded(model.completedBytes??0)+' / '+loaded(model.totalBytes)+' MB']:[])].join(' · '):'';
  const btn=$('btnModel') as HTMLButtonElement;
  btn.disabled=model.busy||!model.supported;
  btn.textContent=model.busy?model.percent+'%':tier===model.current?(model.paused?t.resume:t.pause):
    model.installed.includes(tier)?t.switch:model.phase==='failed'&&model.tier===tier?info[13]:t.install;
  const remove=$('btnRemoveModel');
  remove.textContent=t.remove;
  remove.hidden=model.busy||!model.supported||(!model.installed.includes(tier)&&!(model.phase==='failed'&&model.tier===tier&&model.issue!=='ownership'));
}
type ModelInfo = {
  locations:Record<ModelTier,string>; tier?:ModelTier; current?:ModelTier; paused?:boolean; installed:ModelTier[];
  phase: 'absent'|'runtime'|'download'|'index'|'ready'|'paused'|'failed'|'removing';
  completedBytes?:number;totalBytes?:number;
  percent: number; dir: string; busy: boolean; supported: boolean; issue?: string;
};
const labels = {
  zh: ['增强跨语言搜索','跨语言查找任务与笔记。','基础搜索可用','正在准备运行组件','正在下载并校验模型','正在建立索引','跨语言搜索已就绪','已暂停 · 基础搜索可用','安装中断 · 基础搜索可用','正在移除','下载并启用','暂停','重新启用','重试','移除组件','移除本地搜索组件和派生索引？笔记、记忆和任务卡将保留。','模型约 135 MB，含运行组件约 530 MB，索引另计。各端共用一份。','增强组件首版支持 Windows x64','存储位置','已写入配置。请重启所选客户端，首次连接时按客户端提示授权。','请检查网络和 npm，确认磁盘可写后重试。','此目录已有其他内容，请检查存储位置。','文件校验失败，请重试。','连接客户端','搜索与接续','资料与存储','更多设置','安装期间请保持设置中心运行。'],
  en: ['Multilingual search','Find notes and tasks even when you switch languages.','Basic search available','Preparing runtime','Downloading and checking model','Indexing sources','Multilingual search ready','Paused · basic search available','Setup interrupted · basic search available','Removing','Download and enable','Pause','Enable again','Retry','Remove component','Remove local search and its derived index? Notes, memories and tasks will be kept.','135 MB model, about 530 MB with runtime, plus the index. Shared by all clients.','Requires Windows x64','Storage','Settings saved. Restart selected clients and follow their permission prompts.','Check your connection, npm and disk permissions, then retry.','Storage location is already in use.','File verification failed. Retry.','Connect clients','Search & handoff','Data & storage','More settings','Keep Settings running during setup.'],
  ja: ['多言語検索','日本語や英語で中国語のメモやタスクを検索できます。','基本検索を利用できます','実行環境を準備中','モデルをダウンロード・検証中','索引を作成中','多言語検索を利用できます','一時停止中・基本検索を利用できます','準備が中断されました・基本検索を利用できます','削除中','ダウンロードして有効化','一時停止','再開','再試行','コンポーネントを削除','検索機能と派生索引を削除しますか？メモとタスクは保持されます。','モデル約135 MB、実行環境込みで約530 MB。索引は別途必要です。','Windows x64 対応','保存先','設定を保存しました。クライアントを再起動し、初回は画面の案内に従ってください。','ネットワーク、npm、書き込み権限を確認してください。','保存先は使用中です。','検証に失敗しました。再試行してください。','クライアントの接続','検索と引き継ぎ','データと保存先','その他の設定','準備中は設定画面を開いたままにしてください。']
};
let modelTimer: number | undefined;
let lastModel: ModelInfo | undefined;
function renderModel(model:ModelInfo) {
  lastModel=model;
  dash.model(model.paused?undefined:model.current);
  const l=labels[currentLocale];
  document.querySelectorAll<HTMLElement>('[data-local]').forEach(el=>el.textContent=l[Number(el.dataset.local)]);
  renderTiers(model);
  const progress=$('modelProgress') as HTMLProgressElement;
  progress.hidden=!model.busy;
  progress.value=model.percent;
  window.clearTimeout(modelTimer);
  if(model.busy) modelTimer=window.setTimeout(()=>void modelRequest('modelStatus'),1100);
}
async function modelRequest(action:ActionName) {
  const button=$('btnModel') as HTMLButtonElement;
  button.disabled=true;
  try {
    const result=await callAction(action,{tier:selectedTier});
    if(action==='modelRemove'&&result.model.phase!=='failed')selectedTier=result.model.current??'legacy';
    renderModel(result.model);
  } catch(error) {
    $('modelDetails').textContent=releaseText('loadError',currentLocale);
    showToast(releaseText('loadError',currentLocale),'err');
    button.disabled=false;
    if(lastModel?.busy) modelTimer=window.setTimeout(()=>void modelRequest('modelStatus'),3500);
  }
}
function initPanels(){
  const panels=Array.from(document.querySelectorAll<HTMLElement>('.main > section'));
  const links=Array.from(document.querySelectorAll<HTMLAnchorElement>('.nav a'));
  function selectPanel(){
    const id=location.hash.slice(1);
    const chosen=panels.some(p=>p.id===id)?id:'sec-overview';
    for(const panel of panels)panel.hidden=panel.id!==chosen;
    const advanced=['sec-vault','sec-cloud','sec-archive','sec-update'].includes(chosen);
    document.body.dataset.section=chosen;
    if(chosen==='sec-tasks'&&currentState)void loadCards();
    if((chosen==='sec-chain'||chosen==='sec-overview')&&currentState)void dash.load();
    if(advanced&&!$(chosen).querySelector('.backAdvanced')){
      const back=document.createElement('a');back.href='#sec-advanced';back.className='backAdvanced';
      const title=document.createElement('span');title.dataset.d='advanced';title.textContent=document.querySelector('[href="#sec-advanced"] span')?.textContent??'';
      back.append('‹ ',title);$(chosen).prepend(back);
    }
    window.scrollTo(0,0);
    for(const link of links) link.setAttribute('aria-current',String(link.hash==='#'+(advanced?'sec-advanced':chosen)));
  }
  window.addEventListener('hashchange',selectPanel);
  selectPanel();
  $('btnModel').onclick=()=>void modelRequest(lastModel?.current===selectedTier && !lastModel?.paused?'modelPause':'modelInstall');
  $('btnRemoveModel').onclick=()=>{
    if(confirm(modelNames[selectedTier??'legacy']+' · '+tierText[currentLocale].confirm)) void modelRequest('modelRemove');
  };
  $('jumpClients').onclick=()=>{location.hash='sec-clients';};
}
function bindEvents(): void {
  release=bindRelease(query=>callAction('taskLookup',{query}),dash.openTask,()=>currentLocale);
  dash.bind();
  initPanels();
  bindCardFilters();
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.lang-btn')) {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang as Locale | undefined;
      if (lang) applyLocale(lang);
    });
  }

  select('cloudProvider').addEventListener('change', () => {
    toggleProviderSections();
    $('cloudTestResult').className = 'inline-status';
    setDirty(true);
  });
  select('archiveProvider').addEventListener('change', () => {
    toggleProviderSections();
    $('archiveTestResult').className = 'inline-status';
    setDirty(true);
  });

  for (const el of document.querySelectorAll('input[type="text"], input[type="number"], select')) {
    if(!['taskSearch','appearance','dashProject','chainProject'].includes(el.id)) el.addEventListener('input', () => setDirty(true));
  }
  for (const id of ['updateEnabled', 'updateAutoApply','compactRecall', 'cloudPublishableKey']) {
    input(id).addEventListener('change', () => setDirty(true));
  }

  $('btnSaveConfig').addEventListener('click', () =>
    runWithBusy('btnSaveConfig', async () => {
      for(const id of ['recallLimit','recallChars']){
        const field=input(id);
        if(!field.value||!field.checkValidity()){
          location.hash='sec-advanced';field.required=true;
          requestAnimationFrame(()=>field.reportValidity());return;
        }
      }
      const draft = collectConfigPayload();
      const validationError = validateConfigDraft(draft);
      if (validationError) {
        showToast(validationError, 'err');
        return;
      }
      const res = await callAction('saveConfig', draft);
      renderState(res as UiState);
      showToast(t().toastSaved, 'ok');
    })
  );

  $('btnRebuildIndex').addEventListener('click', () =>
    runWithBusy('btnRebuildIndex', async () => {
      const dict = t();
      const res = await callAction('rebuildIndex');
      renderState(res as UiState);
      const idx = res.indexResult;
      const msg = idx ? dict.formatIndexDone(idx.docCount, idx.convTurnCount, idx.elapsedMs) : dict.msgIndexDone;
      showToast(msg, 'ok');
    })
  );

  $('btnDoctor').addEventListener('click', () =>
    runWithBusy('btnDoctor', async () => {
      const dict = t();
      const res = await callAction('runDoctor');
      if(currentState)currentState.doctor=res.doctor;
      renderDoctor(res.doctor);
      showToast(res.ok ? dict.toastDoctorOk : dict.toastDoctorWarn, res.ok ? 'ok' : 'info');
    })
  );

  bindSecretSaver('btnSaveCloudSecret', 'cloudSecretValue', () => input('cloudSecretName').value.trim() || 'cloud_token', 'secretLabelCloud');
  bindSecretSaver(
    'btnSaveGdriveSecret',
    'gdriveSecretValue',
    () => currentState?.config.coldArchive.googleDrive?.secretName || 'google_drive_token',
    'secretLabelGdrive'
  );
  bindSecretSaver(
    'btnSaveWebdavSecret',
    'webdavSecretValue',
    () => currentState?.config.coldArchive.webdav?.secretName || 'webdav_secret',
    'secretLabelWebdav'
  );
  bindSecretSaver(
    'btnSaveS3Secret',
    's3SecretValue',
    () => currentState?.config.coldArchive.s3?.secretName || 's3_secret',
    'secretLabelS3'
  );

  $('btnTestCloud').addEventListener('click', () =>
    runWithBusy('btnTestCloud', async () => {
      const dict = t();
      const draft = collectConfigPayload();
      const res = await callAction('testCloud', {
        stateDir: draft.stateDir,
        cloud: draft.cloud,
      });
      if (!res.ok) {
        const cloud=draft.cloud as Record<string,unknown>;
        const msg = !cloud.enabled?releaseText('cloudOff',currentLocale):!cloud.url?dict.valSupabaseUrl:
          !cloud.publishableKey?dict.valSupabaseKey:dict.msgCloudFail;
        setInlineStatus('cloudTestResult', msg, false);
        showToast(msg, 'err');
        return;
      }
      const detail = dict.formatCloudOk(res.stats || {});
      setInlineStatus('cloudTestResult', detail, true);
      showToast(detail, 'ok');
    })
  );

  $('btnTestArchive').addEventListener('click', () =>
    runWithBusy('btnTestArchive', async () => {
      const dict = t();
      const draft = collectConfigPayload();
      const res = await callAction('testArchive', {
        stateDir: draft.stateDir,
        coldArchive: draft.coldArchive,
      });
      const provider=draft.coldArchive as Record<string,any>;
      const msg=!provider.enabled?releaseText('archiveOff',currentLocale):
        provider.provider==='local'&&!provider.localDir?dict.valLocalDir:
        provider.provider==='webdav'&&!provider.webdav?.baseUrl?dict.valWebdavUrl:
        provider.provider==='s3'&&(!provider.s3?.bucket||!provider.s3?.endpoint)?dict.valS3Req:dict.msgArchiveFail;
      const rawMsg = res.ok ? String(res.message || dict.msgArchiveOk) : msg;
      const readyMatch = rawMsg.match(/^Local archive directory ready \((.+)\)$/);
      const provKey = String(res.provider || '');
      const detail = readyMatch
        ? dict.formatLocalArchiveReady(readyMatch[1])
        : `${provKey ? `${dict.providerLabels[provKey] || provKey}: ` : ''}${rawMsg}`;
      setInlineStatus('archiveTestResult', detail, Boolean(res.ok));
      showToast(detail, res.ok ? 'ok' : 'err');
    })
  );

  $('btnApplyClients').addEventListener('click', () =>
    runWithBusy('btnApplyClients', async () => {
      const dict = t();
      const clients: string[] = [];
      if (input('chkAntigravity').checked) clients.push('antigravity');
      if (input('chkClaude').checked) clients.push('claude');
      if (input('chkCodex').checked) clients.push('codex');
      if (input('chkHermes').checked) clients.push('hermes');
      if (!clients.length) {
        showToast(dict.toastSelectClient, 'err');
        return;
      }
      const res = await callAction('applyClients', { clients });
      renderDoctor(res.doctor);
      $('clientResult').textContent = res.ok ? labels[currentLocale][19] : String(res.message || dict.toastOpErr);
      if (!res.ok) {showToast(dict.toastOpErr,'err');return;}
      if(res.pending?.length){
        const waiting={zh:'已写入配置，客户端尚未激活。安装或登录后重试',en:'Configured, activation pending. Install or sign in and retry',ja:'設定済みです。インストールまたはログイン後に再試行してください'}[currentLocale];
        $('clientResult').textContent=waiting+' · '+res.pending.join(', ');
        return;
      }
      const applied = Array.isArray(res.installedClients) ? res.installedClients : [];
      showToast(applied.length ? dict.formatClientsApplied(applied) : dict.msgClientsApplied, 'ok');
    })
  );

  $('btnCheckUpdate').addEventListener('click', () =>
    runWithBusy('btnCheckUpdate', async () => {
      const dict = t();
      let res: Record<string, any>;
      try {
        res = await callAction('checkUpdate');
      } catch (err) {
        const msg = formatActionError(err);
        setInlineStatus('updateResult', msg, false);
        showToast(msg, 'err');
        return;
      }
      renderState(res as UiState);
      if (!res.ok) {
        const msg = `${dict.updateCheckFailedPrefix}${String(res.error || res.message || dict.toastOpErr)}`;
        setInlineStatus('updateResult', msg, false);
        showToast(msg, 'err');
        return;
      }
      const msg = res.updateAvailable && res.latestVersion
        ? dict.formatUpdateAvailable(String(res.latestVersion), String(res.currentVersion))
        : `${dict.updateUpToDate} (v${res.currentVersion})`;
      setInlineStatus('updateResult', msg, true);
      showToast(msg, 'ok');
    })
  );

  $('btnApplyUpdate').addEventListener('click', () =>
    runWithBusy('btnApplyUpdate', async () => {
      const dict = t();
      let res: Record<string, any>;
      try {
        res = await callAction('applyUpdate');
      } catch (err) {
        const msg = formatActionError(err);
        setInlineStatus('updateResult', msg, false);
        showToast(msg, 'err');
        return;
      }
      renderState(res as UiState);
      const backup = res.backupRef ? ` ${dict.updateBackup}: ${res.backupRef}` : '';
      if (!res.ok) {
        const msg = formatUpdateFailure(res) + backup;
        setInlineStatus('updateResult', msg, false);
        showToast(msg, 'err');
        return;
      }
      const msg = res.updated
        ? dict.formatUpdateDone(String(res.previousVersion), String(res.newVersion)) + backup
        : `${dict.updateUpToDate} (v${res.newVersion})`;
      setInlineStatus('updateResult', msg, true);
      showToast(msg, 'ok');
    })
  );
}

async function init(): Promise<void> {
  bindEvents();
  applyLocale(currentLocale);

  if (isMcpApp) {
    mcpApp = new App({ name: 'CrossMem Settings', version: '0.4.0' }, {});
    mcpApp.ontoolresult = (result: any) => {
      if (result?.structuredContent?.config) {
        renderState(result.structuredContent as UiState);
      }
    };
    mcpApp.onhostcontextchanged = (ctx: any) => {
      if (ctx?.theme) applyDocumentTheme(ctx.theme);
      if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    };
    await mcpApp.connect();
    const ctx = mcpApp.getHostContext() as any;
    if (ctx?.locale) applyLocale(detectInitialLocale(String(ctx.locale)));
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  }

  try {
    const state = await callAction('getState');
    renderState(state as UiState);
  } catch (err) {
    $('loadFailure').hidden=false;
    $('btnSaveConfig').setAttribute('disabled','');
  }
}

void init();
