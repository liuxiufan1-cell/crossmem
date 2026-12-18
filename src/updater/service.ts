import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWrite } from '../storage/fs-utils.js';

export interface UpdateState {
  currentVersion: string;
  latestVersion?: string;
  updateAvailable: boolean;
  releaseUrl?: string;
  lastCheckedAt?: string;
  lastUpdatedAt?: string;
  lastAutoApplyAttemptAt?: string;
  lastError?: string;
}

export interface GitRepoInfo {
  isGitRepo: boolean;
  workingTreeClean: boolean;
  currentBranch?: string;
  currentCommit?: string;
}

export interface CheckUpdateOptions {
  stateDir: string;
  repoDir?: string;
  repo?: string;
  checkIntervalHours?: number;
  force?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface CheckUpdateResult {
  ok: boolean;
  currentVersion: string;
  latestVersion?: string;
  updateAvailable: boolean;
  releaseUrl?: string;
  checkedAt?: string;
  fromCache: boolean;
  gitRepo: boolean;
  workingTreeClean: boolean;
  currentBranch?: string;
  error?: string;
}

export interface ApplyUpdateOptions {
  stateDir: string;
  repoDir?: string;
  remote?: string;
  backupLocalChanges?: boolean;
  skipInstall?: boolean;
  skipBuild?: boolean;
}

export interface ApplyUpdateResult {
  ok: boolean;
  updated: boolean;
  backupRef?: string;
  alreadyUpToDate?: boolean;
  rolledBack?: boolean;
  reason?: string;
  previousVersion: string;
  newVersion: string;
  previousCommit?: string;
  newCommit?: string;
  needsRestart?: boolean;
  message: string;
  error?: string;
}

const DEFAULT_REPO = 'liuxiufan1-cell/crossmem';
const FALLBACK_VERSION = '0.4.1';

/** Resolve the CrossMem repository root directory containing package.json. */
export function resolveRepoDir(repoDir?: string): string {
  if (repoDir) return resolve(repoDir);
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, '../..'),
    resolve(here, '../../..'),
    process.cwd(),
  ];
  for (const dir of candidates) {
    if (existsSync(join(dir, 'package.json'))) {
      return dir;
    }
  }
  return process.cwd();
}

/** Read package.json version, falling back to current release version on error. */
export function readPackageVersion(repoDir?: string): string {
  try {
    const dir = resolveRepoDir(repoDir);
    const pkgPath = join(dir, 'package.json');
    if (!existsSync(pkgPath)) return FALLBACK_VERSION;
    const raw = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: unknown };
    if (typeof raw.version === 'string' && raw.version.trim()) {
      return raw.version.trim().replace(/^v/i, '');
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_VERSION;
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

function parseSemver(version: string): ParsedSemver {
  const cleaned = version.trim().replace(/^v/i, '');
  const [corePart, prePart] = cleaned.split('-', 2);
  const [majStr = '0', minStr = '0', patStr = '0'] = corePart.split('.');
  const major = Number.parseInt(majStr, 10) || 0;
  const minor = Number.parseInt(minStr, 10) || 0;
  const patch = Number.parseInt(patStr, 10) || 0;
  const prerelease = prePart ? prePart.split('.').filter(Boolean) : [];
  return { major, minor, patch, prerelease };
}

/** Compare two semver strings (supports leading `v` and prerelease tags). Returns 1, 0, or -1. */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);

  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;

  // Release without prerelease is greater than one with prerelease
  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i++) {
    const idA = pa.prerelease[i];
    const idB = pb.prerelease[i];
    if (idA === undefined) return -1;
    if (idB === undefined) return 1;
    const numA = /^\d+$/.test(idA) ? Number(idA) : null;
    const numB = /^\d+$/.test(idB) ? Number(idB) : null;
    if (numA !== null && numB !== null) {
      if (numA !== numB) return numA > numB ? 1 : -1;
    } else if (numA !== null) {
      return -1;
    } else if (numB !== null) {
      return 1;
    } else if (idA !== idB) {
      return idA > idB ? 1 : -1;
    }
  }
  return 0;
}

export function updateStatePath(stateDir: string): string {
  return join(resolve(stateDir), 'update-state.json');
}

export function readUpdateState(stateDir: string): UpdateState | null {
  try {
    const file = updateStatePath(stateDir);
    if (!existsSync(file)) return null;
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as UpdateState;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function writeUpdateState(stateDir: string, state: UpdateState): Promise<void> {
  mkdirSync(resolve(stateDir), { recursive: true });
  await atomicWrite(updateStatePath(stateDir), `${JSON.stringify(state, null, 2)}\n`);
}

function runGit(repoDir: string, args: string[]): string {
  return execFileSync('git', args, {
    windowsHide: true,
    cwd: repoDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/** Inspect local git repository status without throwing. */
export function inspectGitRepo(repoDir: string): GitRepoInfo {
  const resolved = resolveRepoDir(repoDir);
  try {
    const inside = runGit(resolved, ['rev-parse', '--is-inside-work-tree']);
    if (inside !== 'true') {
      return { isGitRepo: false, workingTreeClean: false };
    }
    const statusOut = runGit(resolved, ['status', '--porcelain']);
    const currentBranch = runGit(resolved, ['rev-parse', '--abbrev-ref', 'HEAD']);
    const currentCommit = runGit(resolved, ['rev-parse', 'HEAD']);
    return {
      isGitRepo: true,
      workingTreeClean: statusOut.length === 0,
      currentBranch,
      currentCommit,
    };
  } catch {
    return { isGitRepo: false, workingTreeClean: false };
  }
}

async function fetchJsonWithTimeout(
  url: string,
  userAgent: string,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<{ status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': userAgent,
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

/** Check GitHub Releases (or fallback to tags) for a newer CrossMem version. */
export async function checkForUpdate(options: CheckUpdateOptions): Promise<CheckUpdateResult> {
  const repoDir = resolveRepoDir(options.repoDir);
  const currentVersion = readPackageVersion(repoDir);
  if (existsSync(join(repoDir,'.crossmem','development.json'))) {
    const info = inspectGitRepo(repoDir);
    return {ok:false,currentVersion,updateAvailable:false,fromCache:false,gitRepo:info.isGitRepo,
      workingTreeClean:info.workingTreeClean,error:'Development checkout: online updates disabled.'};
  }
  const repo = (options.repo || DEFAULT_REPO).trim();
  const intervalHours = options.checkIntervalHours ?? 24;
  const timeoutMs = options.timeoutMs ?? 4000;
  const fetchImpl = options.fetchImpl ?? fetch;
  const gitInfo = inspectGitRepo(repoDir);

  const cached = readUpdateState(options.stateDir);
  if (!options.force && cached && cached.lastCheckedAt && cached.currentVersion === currentVersion) {
    const ageMs = Date.now() - Date.parse(cached.lastCheckedAt);
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < intervalHours * 3600 * 1000) {
      const updateAvailable =
        Boolean(cached.latestVersion) && compareSemver(cached.latestVersion!, currentVersion) > 0;
      return {
        ok: true,
        currentVersion,
        latestVersion: cached.latestVersion,
        updateAvailable,
        releaseUrl: cached.releaseUrl,
        checkedAt: cached.lastCheckedAt,
        fromCache: true,
        gitRepo: gitInfo.isGitRepo,
        workingTreeClean: gitInfo.workingTreeClean,
        currentBranch: gitInfo.currentBranch,
      };
    }
  }

  const userAgent = `crossmem/${currentVersion}`;
  try {
    let latestVersion = '';
    let releaseUrl = `https://github.com/${repo}/releases`;

    const relRes = await fetchJsonWithTimeout(
      `https://api.github.com/repos/${repo}/releases/latest`,
      userAgent,
      timeoutMs,
      fetchImpl
    );

    if (relRes.status >= 200 && relRes.status < 300 && relRes.data && typeof relRes.data === 'object') {
      const rel = relRes.data as { tag_name?: unknown; html_url?: unknown };
      if (typeof rel.tag_name === 'string' && rel.tag_name.trim()) {
        latestVersion = rel.tag_name.trim().replace(/^v/i, '');
        if (typeof rel.html_url === 'string' && rel.html_url.trim()) {
          releaseUrl = rel.html_url.trim();
        }
      }
    }

    // Fallback to tags when no GitHub Release exists (404) or tag_name is absent
    if (!latestVersion && (relRes.status === 404 || (relRes.status >= 200 && relRes.status < 300))) {
      const tagsRes = await fetchJsonWithTimeout(
        `https://api.github.com/repos/${repo}/tags?per_page=10`,
        userAgent,
        timeoutMs,
        fetchImpl
      );
      if (tagsRes.status >= 200 && tagsRes.status < 300 && Array.isArray(tagsRes.data)) {
        const tagNames = tagsRes.data
          .map((item) => (item && typeof item === 'object' ? (item as { name?: unknown }).name : undefined))
          .filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
          .map((name) => name.trim().replace(/^v/i, ''));

        if (tagNames.length > 0) {
          tagNames.sort((a, b) => compareSemver(b, a));
          latestVersion = tagNames[0];
          releaseUrl = `https://github.com/${repo}/releases/tag/v${latestVersion}`;
        }
      } else if (tagsRes.status >= 400) {
        throw new Error(`GitHub API returned status ${tagsRes.status}`);
      }
    } else if (!latestVersion && relRes.status >= 400) {
      throw new Error(`GitHub API returned status ${relRes.status}`);
    }

    if (!latestVersion) {
      latestVersion = currentVersion;
    }

    const checkedAt = new Date().toISOString();
    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;
    const nextState: UpdateState = {
      ...(cached ?? {}),
      currentVersion,
      latestVersion,
      updateAvailable,
      releaseUrl,
      lastCheckedAt: checkedAt,
      lastError: undefined,
    };
    await writeUpdateState(options.stateDir, nextState);

    return {
      ok: true,
      currentVersion,
      latestVersion,
      updateAvailable,
      releaseUrl,
      checkedAt,
      fromCache: false,
      gitRepo: gitInfo.isGitRepo,
      workingTreeClean: gitInfo.workingTreeClean,
      currentBranch: gitInfo.currentBranch,
    };
  } catch (err) {
    const errMsg = (err as Error).message || 'Update check failed';
    return {
      ok: false,
      currentVersion,
      latestVersion: cached?.latestVersion,
      updateAvailable: cached?.latestVersion
        ? compareSemver(cached.latestVersion, currentVersion) > 0
        : false,
      releaseUrl: cached?.releaseUrl,
      checkedAt: cached?.lastCheckedAt,
      fromCache: false,
      gitRepo: gitInfo.isGitRepo,
      workingTreeClean: gitInfo.workingTreeClean,
      currentBranch: gitInfo.currentBranch,
      error: errMsg,
    };
  }
}

function runNpmCommand(repoDir: string, args: string[]): { ok: boolean; output: string } {
  const res =
    process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/c', 'npm', ...args], {
          windowsHide: true,
          cwd: repoDir,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      : spawnSync('npm', args, {
          cwd: repoDir,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });

  const output = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
  return { ok: res.status === 0, output };
}

/** Safely fast-forward local git repo, install dependencies if needed, and rebuild. */
export async function applyUpdate(options: ApplyUpdateOptions): Promise<ApplyUpdateResult> {
  const repoDir = resolveRepoDir(options.repoDir);
  const previousVersion = readPackageVersion(repoDir);
  if (existsSync(join(repoDir,'.crossmem','development.json'))) {
    return {ok:false,updated:false,previousVersion,newVersion:previousVersion,
      reason:'development_mode',message:'Development checkout: online updates disabled.'};
  }
  let gitDir: string;
  try {
    gitDir = runGit(repoDir, ['rev-parse', '--absolute-git-dir']);
  } catch {
    return { ok: false, updated: false, previousVersion, newVersion: previousVersion,
      reason: 'not_git_repo', message: 'CrossMem installation is not a Git checkout.' };
  }
  let lock: DatabaseSync | undefined;
  try {
    lock = new DatabaseSync(join(gitDir, 'crossmem-update.sqlite'));
    lock.exec('BEGIN IMMEDIATE');
    const result = await applyLockedUpdate(options, repoDir);
    if (!result.ok && result.backupRef && runGit(repoDir, ['rev-parse', 'HEAD']) === result.previousCommit &&
        !runGit(repoDir, ['status', '--porcelain'])) {
      try {
        runGit(repoDir, ['stash', 'apply', '--index', result.backupRef]);
      } catch {
        // Keep the durable reference even when files cannot be reapplied in place.
      }
    }
    return result;
  } catch (err) {
    const message = (err as Error).message;
    return { ok: false, updated: false, previousVersion, newVersion: previousVersion,
      reason: message.includes('database is locked') ? 'update_busy' : 'update_failed', message };
  } finally {
    lock?.close();
  }
}

async function applyLockedUpdate(options: ApplyUpdateOptions, repoDir: string): Promise<ApplyUpdateResult> {
  const remote = options.remote || 'origin';
  const previousVersion = readPackageVersion(repoDir);
  const gitInfo = inspectGitRepo(repoDir);

  if (!gitInfo.isGitRepo || !gitInfo.currentCommit) {
    return {
      ok: false,
      updated: false,
      reason: 'not_git_repo',
      previousVersion,
      newVersion: previousVersion,
      message: 'Current directory is not a git repository; cannot auto-update.',
    };
  }

  const prevCommit = gitInfo.currentCommit;
  let backupRef: string | undefined;
  try {
    runGit(repoDir, ['fetch', remote, '--tags']);
    const target = runGit(repoDir, ['rev-parse', '@{upstream}']);
    const incoming = runGit(repoDir, ['rev-list', '--count', 'HEAD..' + target]);
    if (incoming !== '0') {
      // Check ancestry before putting any local work aside.
      runGit(repoDir, ['merge-base', '--is-ancestor', prevCommit, target]);
      if (runGit(repoDir, ['status', '--porcelain'])) {
        if (!options.backupLocalChanges) {
          return { ok: false, updated: false, reason: 'dirty_working_tree', previousVersion,
            newVersion: previousVersion, message: 'Local changes detected; automatic update skipped.' };
        }
        const id = 'crossmem-update-' + randomUUID();
        runGit(repoDir, ['-c', 'user.name=CrossMem', '-c', 'user.email=updater@localhost',
          'stash', 'push', '--include-untracked', '--message', id]);
        const stash = runGit(repoDir, ['rev-parse', 'refs/stash']);
        if (!runGit(repoDir, ['show', '-s', '--format=%s', stash]).endsWith(': ' + id)) {
          throw new Error('Could not verify the update backup.');
        }
        backupRef = stash;
        const ref = 'refs/crossmem/backups/' + id;
        runGit(repoDir, ['update-ref', ref, stash]);
        backupRef = ref;
        if (runGit(repoDir, ['status', '--porcelain'])) throw new Error('Some local changes could not be backed up.');
      }
      runGit(repoDir, ['merge', '--ff-only', '--no-overwrite-ignore', target]);
    }
  } catch (err) {
    const message = (err as Error).message;
    return { ok: false, updated: false, reason: 'git_pull_failed', backupRef,
      previousVersion, newVersion: previousVersion, previousCommit: prevCommit, message, error: message };
  }

  const newCommit = runGit(repoDir, ['rev-parse', 'HEAD']);
  if (newCommit === prevCommit) {
    const cached = readUpdateState(options.stateDir);
    await writeUpdateState(options.stateDir, {
      ...(cached ?? {}),
      currentVersion: previousVersion,
      latestVersion: previousVersion,
      updateAvailable: false,
      lastCheckedAt: new Date().toISOString(),
      lastError: undefined,
    });
    return {
      ok: true,
      updated: false,
      alreadyUpToDate: true,
      previousVersion,
      newVersion: previousVersion,
      previousCommit: prevCommit,
      newCommit,
      needsRestart: false,
      message: `Already up to date (v${previousVersion}).`,
    };
  }

  const dependencyChanges = runGit(repoDir, ['diff', '--name-only', prevCommit, newCommit, '--', 'package.json', 'package-lock.json']);
  const installDependencies = () => runNpmCommand(repoDir, [existsSync(join(repoDir, 'package-lock.json')) ? 'ci' : 'install']);
  function rollback(reason: 'build_failed' | 'npm_install_failed', error: string): ApplyUpdateResult {
    let rolledBack = false;
    try {
      if (runGit(repoDir, ['rev-parse', 'HEAD']) === newCommit) {
        runGit(repoDir, ['reset', '--keep', prevCommit]);
        const depsOk = options.skipInstall || !dependencyChanges || installDependencies().ok;
        const previousPackage = JSON.parse(readFileSync(join(repoDir, 'package.json'), 'utf8'));
        rolledBack = Boolean(depsOk && (options.skipBuild || !previousPackage.scripts?.build ||
          runNpmCommand(repoDir, ['run', 'build']).ok));
      }
    } catch {
      // Report an incomplete rollback and keep the local backup accessible.
    }
    return { ok: false, updated: false, rolledBack, backupRef,
      reason: rolledBack ? reason : 'rollback_incomplete', previousVersion,
      newVersion: readPackageVersion(repoDir), previousCommit: prevCommit, error,
      message: rolledBack ? 'Update failed. The previous installation was restored.' : 'Update failed and recovery is incomplete.' };
  }

  if (!options.skipInstall && dependencyChanges) {
    const install = installDependencies();
    if (!install.ok) return rollback('npm_install_failed', install.output);
  }
  if (!options.skipBuild) {
    const build = runNpmCommand(repoDir, ['run', 'build']);
    if (!build.ok) return rollback('build_failed', build.output);
  }

  const newVersion = readPackageVersion(repoDir);
  const now = new Date().toISOString();
  const cached = readUpdateState(options.stateDir);
  await writeUpdateState(options.stateDir, {
    ...(cached ?? {}),
    currentVersion: newVersion,
    latestVersion: newVersion,
    updateAvailable: false,
    lastCheckedAt: now,
    lastUpdatedAt: now,
    lastError: undefined,
  });

  return {
    ok: true,
    updated: true,
    previousVersion,
    newVersion,
    previousCommit: prevCommit,
    newCommit,
    backupRef,
    needsRestart: true,
    message: `Updated CrossMem from v${previousVersion} to v${newVersion}. Restart AI clients to apply.`,
  };
}
