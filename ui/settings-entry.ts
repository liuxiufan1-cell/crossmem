import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { detectInitialLocale, I18N, type Locale, type UiDict } from './i18n.js';

type ActionName =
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

interface UiState {
  version?: string;
  configPath: string;
  configExists: boolean;
  config: {
    vaultDir: string;
    stateDir: string;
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
  $('dirtyBadge').className = dirty ? 'dirty-pill show' : 'dirty-pill';
}

function applyLocale(locale: Locale): void {
  currentLocale = locale;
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
    tag.textContent = c.status;
    const name = document.createElement('strong');
    name.textContent = c.name;
    const detail = document.createElement('span');
    detail.className = 'muted';
    detail.textContent = c.detail;
    row.append(tag, name, detail);
    list.appendChild(row);
  }
}

function syncClientCheckboxes(doctor?: UiState['doctor']): void {
  if (clientsInitialized || !doctor?.checks?.length) return;
  clientsInitialized = true;
  const checkStatus = (label: string) => doctor.checks.find((c) => c.name === label)?.status === 'PASS';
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
  const ver = up?.currentVersion || state.version || '0.3.4';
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

function renderState(state: UiState): void {
  currentState = state;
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
  return raw || t().toastOpErr;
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

function bindEvents(): void {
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
    el.addEventListener('input', () => setDirty(true));
  }
  for (const id of ['updateEnabled', 'updateAutoApply']) {
    input(id).addEventListener('change', () => setDirty(true));
  }

  $('btnSaveConfig').addEventListener('click', () =>
    runWithBusy('btnSaveConfig', async () => {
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
        const msg = String(res.message || dict.msgCloudFail);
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
      const rawMsg = String(res.message || (res.ok ? dict.msgArchiveOk : dict.msgArchiveFail));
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
      if (!clients.length) {
        showToast(dict.toastSelectClient, 'err');
        return;
      }
      const res = await callAction('applyClients', { clients });
      renderState(res as UiState);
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
    mcpApp = new App({ name: 'CrossMem Settings', version: '0.3.4' }, {});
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
    showToast(`${t().toastLoadErr}: ${(err as Error).message}`, 'err');
  }
}

void init();
