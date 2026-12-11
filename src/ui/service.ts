import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { runDoctor as runCliDoctor, runSetup, type ClientName } from '../cli/setup.js';
import { loadConfig, resolveConfigPath } from '../config/loader.js';
import { crossmemConfigSchema, type CrossmemConfig } from '../config/schema.js';
import { createSecretStore } from '../config/secrets.js';
import { createCloudAdapter } from '../storage/cloud.js';
import { createCloudDriveProvider } from '../storage/cloud-drive/factory.js';
import { atomicWrite } from '../storage/fs-utils.js';
import { buildLocalIndex, indexDbPath } from '../storage/index-db.js';
import { defaultSnapshotPath } from '../storage/snapshot.js';
import {
  applyUpdate,
  checkForUpdate,
  compareSemver,
  inspectGitRepo,
  readPackageVersion,
  readUpdateState,
} from '../updater/service.js';

export type UiActionName =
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

export interface UiActionContext {
  configPath?: string;
  homeDir?: string;
  repoDir?: string;
}

export interface UiStateResponse {
  version: string;
  configPath: string;
  configExists: boolean;
  config: CrossmemConfig;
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
  updateStatus: {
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
  doctor: ReturnType<typeof runCliDoctor>;
}

function readCurrentConfig(explicitPath?: string): { config: CrossmemConfig; configExists: boolean } {
  const config = loadConfig(explicitPath);
  return { config, configExists: existsSync(explicitPath ?? resolveConfigPath()) };
}

async function getUiState(ctx: UiActionContext): Promise<UiStateResponse> {
  const configPath = resolve(ctx.configPath ?? resolveConfigPath());
  const { config, configExists } = readCurrentConfig(ctx.configPath);
  const secrets = createSecretStore(config.stateDir);

  const cloudSecretName = config.cloud.secretName || 'cloud_token';
  const gdriveSecretName = config.coldArchive.googleDrive?.secretName || 'google_drive_token';
  const webdavSecretName = config.coldArchive.webdav?.secretName || 'webdav_secret';
  const s3SecretName = config.coldArchive.s3?.secretName || 's3_secret';

  const [hasCloud, hasGdrive, hasWebdav, hasS3] = await Promise.all([
    secrets.get(cloudSecretName, 'CROSSMEM_CLOUD_TOKEN').then(Boolean).catch(() => false),
    secrets.get(gdriveSecretName).then(Boolean).catch(() => false),
    secrets.get(webdavSecretName).then(Boolean).catch(() => false),
    secrets.get(s3SecretName).then(Boolean).catch(() => false),
  ]);

  const doctor = runCliDoctor({
    repoDir: ctx.repoDir,
    homeDir: ctx.homeDir,
    vaultDir: config.vaultDir,
    stateDir: config.stateDir,
  });

  const currentVersion = readPackageVersion(ctx.repoDir);
  const cachedUpdate = readUpdateState(config.stateDir);
  const gitInfo = inspectGitRepo(ctx.repoDir ?? '');
  const updateAvailable = Boolean(
    cachedUpdate?.latestVersion && compareSemver(cachedUpdate.latestVersion, currentVersion) > 0
  );

  return {
    version: currentVersion,
    configPath,
    configExists,
    config,
    status: {
      vaultExists: existsSync(config.vaultDir),
      indexExists: existsSync(indexDbPath(config)),
      snapshotExists: existsSync(defaultSnapshotPath(config.stateDir)),
      cloudEnabled: Boolean(config.cloud.enabled && config.cloud.provider === 'supabase'),
      coldArchiveEnabled: Boolean(config.coldArchive.enabled && config.coldArchive.provider !== 'none'),
      coldArchiveProvider: config.coldArchive.provider,
    },
    secretsStatus: {
      cloud: hasCloud,
      googleDrive: hasGdrive,
      webdav: hasWebdav,
      s3: hasS3,
    },
    updateStatus: {
      currentVersion,
      latestVersion: cachedUpdate?.latestVersion,
      updateAvailable,
      releaseUrl: cachedUpdate?.releaseUrl,
      lastCheckedAt: cachedUpdate?.lastCheckedAt,
      lastUpdatedAt: cachedUpdate?.lastUpdatedAt,
      gitRepo: gitInfo.isGitRepo,
      workingTreeClean: gitInfo.workingTreeClean,
      currentBranch: gitInfo.currentBranch,
    },
    doctor,
  };
}

export async function handleUiAction(
  action: UiActionName,
  payload: Record<string, unknown> = {},
  ctx: UiActionContext = {}
): Promise<Record<string, unknown>> {
  const configPath = resolve(ctx.configPath ?? resolveConfigPath());

  switch (action) {
    case 'getState': {
      const state = await getUiState(ctx);
      return { ok: true, ...state };
    }

    case 'saveConfig': {
      const { config: current } = readCurrentConfig(ctx.configPath);
      const nextCloud =
        payload.cloud && typeof payload.cloud === 'object'
          ? { ...current.cloud, ...(payload.cloud as Record<string, unknown>) }
          : current.cloud;

      let nextColdArchive: Record<string, unknown> = current.coldArchive;
      if (payload.coldArchive && typeof payload.coldArchive === 'object') {
        const incomingCa = payload.coldArchive as Record<string, unknown>;
        const prov = String(incomingCa.provider || 'none');
        nextColdArchive = {
          enabled: Boolean(incomingCa.enabled && prov !== 'none'),
          provider: prov,
          ...(prov === 'local' && typeof incomingCa.localDir === 'string'
            ? { localDir: incomingCa.localDir.trim().replaceAll('\\', '/') }
            : {}),
          ...(prov === 'google-drive' && incomingCa.googleDrive ? { googleDrive: incomingCa.googleDrive } : {}),
          ...(prov === 'webdav' && incomingCa.webdav ? { webdav: incomingCa.webdav } : {}),
          ...(prov === 's3' && incomingCa.s3 ? { s3: incomingCa.s3 } : {}),
        };
      }

      const mergedInput = {
        ...current,
        ...(typeof payload.vaultDir === 'string' && payload.vaultDir.trim()
          ? { vaultDir: payload.vaultDir.trim().replaceAll('\\', '/') }
          : {}),
        ...(typeof payload.stateDir === 'string' && payload.stateDir.trim()
          ? { stateDir: payload.stateDir.trim().replaceAll('\\', '/') }
          : {}),
        ...(typeof payload.preset === 'string' ? { preset: payload.preset } : {}),
        ...(payload.layout && typeof payload.layout === 'object'
          ? { layout: { ...current.layout, ...(payload.layout as Record<string, unknown>) } }
          : {}),
        cloud: nextCloud,
        coldArchive: nextColdArchive,
        ...(payload.update && typeof payload.update === 'object'
          ? { update: { ...current.update, ...(payload.update as Record<string, unknown>) } }
          : {}),
      };

      const validated = crossmemConfigSchema.parse(mergedInput);
      mkdirSync(dirname(configPath), { recursive: true });
      mkdirSync(validated.stateDir, { recursive: true });

      let backupPath: string | undefined;
      if (existsSync(configPath)) {
        backupPath = `${configPath}.bak`;
        copyFileSync(configPath, backupPath);
      }
      await atomicWrite(configPath, `${JSON.stringify(validated, null, 2)}\n`);
      const nextState = await getUiState(ctx);
      return {
        ok: true,
        message: 'Configuration saved',
        ...(backupPath ? { backupPath } : {}),
        ...nextState,
      };
    }

    case 'saveSecret': {
      const name = typeof payload.name === 'string' ? payload.name.trim() : '';
      const value = typeof payload.value === 'string' ? payload.value.trim() : '';
      if (!name || !value) {
        throw new Error('Both secret name and non-empty secret value are required');
      }
      const { config } = readCurrentConfig(ctx.configPath);
      const secrets = createSecretStore(config.stateDir);
      await secrets.set(name, value);
      const nextState = await getUiState(ctx);
      return {
        ok: true,
        secretName: name,
        configured: true,
        message: `Secret "${name}" encrypted and saved`,
        ...nextState,
      };
    }

    case 'rebuildIndex': {
      const { config } = readCurrentConfig(ctx.configPath);
      const result = buildLocalIndex(config);
      const nextState = await getUiState(ctx);
      return {
        ok: true,
        indexResult: result,
        message: `Indexed ${result.docCount} docs & ${result.convTurnCount} history turns in ${result.elapsedMs}ms`,
        ...nextState,
      };
    }

    case 'testCloud': {
      const { config } = readCurrentConfig(ctx.configPath);
      const effectiveStateDir =
        typeof payload.stateDir === 'string' && payload.stateDir.trim()
          ? payload.stateDir.trim().replaceAll('\\', '/')
          : config.stateDir;
      const draftCloud =
        payload.cloud && typeof payload.cloud === 'object'
          ? { ...config.cloud, ...(payload.cloud as Record<string, unknown>) }
          : config.cloud;

      if (!draftCloud.enabled || draftCloud.provider !== 'supabase') {
        return { ok: false, message: '云端数据库当前处于关闭状态，请先选择 Supabase' };
      }
      if (!String(draftCloud.url || '').trim()) {
        return { ok: false, message: '请先填写 Supabase Project URL' };
      }
      if (!String(draftCloud.publishableKey || '').trim()) {
        return { ok: false, message: '请先填写 Supabase Publishable Key' };
      }

      const secrets = createSecretStore(effectiveStateDir);
      const cloud = createCloudAdapter(draftCloud, secrets);
      const rawStats = (await cloud.stats()) as Record<string, any>;
      const summary = {
        knowledge: Number(rawStats?.knowledge ?? 0),
        messages: Number(rawStats?.messages ?? 0),
        pending: Number(rawStats?.pending ?? 0),
        asked: Number(rawStats?.events?.asked ?? 0),
      };
      return { ok: true, message: 'Supabase 连接成功', stats: summary };
    }

    case 'testArchive': {
      const { config } = readCurrentConfig(ctx.configPath);
      const effectiveStateDir =
        typeof payload.stateDir === 'string' && payload.stateDir.trim()
          ? payload.stateDir.trim().replaceAll('\\', '/')
          : config.stateDir;
      const draftArchive =
        payload.coldArchive && typeof payload.coldArchive === 'object'
          ? (payload.coldArchive as Record<string, any>)
          : config.coldArchive;

      const prov = String(draftArchive?.provider || 'none');
      if (!draftArchive?.enabled || prov === 'none') {
        return { ok: false, message: '冷归档当前处于关闭状态，请先选择归档方式' };
      }
      if (prov === 'local' && !String(draftArchive.localDir || '').trim()) {
        return { ok: false, message: '请先填写本地归档目录 (localDir)' };
      }
      if (prov === 'webdav' && !String(draftArchive.webdav?.baseUrl || '').trim()) {
        return { ok: false, message: '请先填写 WebDAV Base URL' };
      }
      if (
        prov === 's3' &&
        (!String(draftArchive.s3?.endpoint || '').trim() || !String(draftArchive.s3?.bucket || '').trim())
      ) {
        return { ok: false, message: '请先填写 S3 Endpoint 和 Bucket' };
      }

      const draftConfig = crossmemConfigSchema.parse({
        ...config,
        stateDir: effectiveStateDir,
        coldArchive: draftArchive,
      });
      const secrets = createSecretStore(effectiveStateDir);
      const provider = createCloudDriveProvider(draftConfig, secrets);
      if (!provider) {
        return { ok: false, message: '冷归档当前处于关闭状态，请先选择归档方式' };
      }
      const res = await provider.testConnection();
      return { ok: res.ok, provider: provider.provider, message: res.detail };
    }

    case 'applyClients': {
      const { config } = readCurrentConfig(ctx.configPath);
      const rawClients = Array.isArray(payload.clients) ? payload.clients : [];
      const clients = rawClients.filter(
        (c): c is ClientName => c === 'antigravity' || c === 'claude' || c === 'codex'
      );
      if (!clients.length) {
        throw new Error('Select at least one client to configure');
      }
      const res = runSetup({
        repoDir: ctx.repoDir,
        homeDir: ctx.homeDir,
        vaultDir: config.vaultDir,
        stateDir: config.stateDir,
        clients,
        forceConfig: false,
      });
      const nextState = await getUiState(ctx);
      return {
        ok: res.ok,
        installedClients: res.installedClients,
        backups: res.backups,
        message: `Applied plugin configuration for: ${res.installedClients.join(', ')}`,
        ...nextState,
      };
    }

    case 'runDoctor': {
      const { config } = readCurrentConfig(ctx.configPath);
      const doctor = runCliDoctor({
        repoDir: ctx.repoDir,
        homeDir: ctx.homeDir,
        vaultDir: config.vaultDir,
        stateDir: config.stateDir,
      });
      return { ok: doctor.ok, doctor };
    }

    case 'checkUpdate': {
      const { config } = readCurrentConfig(ctx.configPath);
      const result = await checkForUpdate({
        stateDir: config.stateDir,
        repoDir: ctx.repoDir,
        repo: config.update.repo,
        checkIntervalHours: config.update.checkIntervalHours,
        force: true,
      });
      const nextState = await getUiState(ctx);
      return {
        ...result,
        message: result.ok
          ? result.updateAvailable
            ? `发现新版本 v${result.latestVersion}（当前 v${result.currentVersion}）`
            : `当前已是最新版本 v${result.currentVersion}`
          : result.error || '检查更新失败',
        ...nextState,
      };
    }

    case 'applyUpdate': {
      const { config } = readCurrentConfig(ctx.configPath);
      const result = await applyUpdate({
        backupLocalChanges: true,
        stateDir: config.stateDir,
        repoDir: ctx.repoDir,
      });
      const nextState = await getUiState(ctx);
      return {
        ...result,
        ...nextState,
      };
    }

    default:
      throw new Error(`Unsupported UI action: ${String(action)}`);
  }
}
