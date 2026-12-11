import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { handleUiAction } from '../src/ui/service.js';
import { buildConfig } from '../src/config/loader.js';
import { processSessionStartUpdate } from '../src/hooks/runner.js';
import {
  applyUpdate,
  checkForUpdate,
  compareSemver,
  readUpdateState,
  writeUpdateState,
} from '../src/updater/service.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function makeGitPair(initialVersion = '0.3.1'): { bareDir: string; localDir: string; workDir: string; stateDir: string } {
  const root = makeTempDir('crossmem-updater-');
  const bareDir = join(root, 'remote.git');
  const workDir = join(root, 'author');
  const localDir = join(root, 'local');
  const stateDir = join(root, 'state');

  execFileSync('git', ['init', '--bare', bareDir], { stdio: 'ignore' });
  execFileSync('git', ['clone', bareDir, workDir], { stdio: 'ignore' });
  git(workDir, ['config', 'user.email', 'test@example.com']);
  git(workDir, ['config', 'user.name', 'Test User']);

  writeFileSync(
    join(workDir, 'package.json'),
    JSON.stringify({ name: 'crossmem', version: initialVersion }, null, 2),
    'utf8'
  );
  git(workDir, ['add', 'package.json']);
  git(workDir, ['commit', '-m', `release v${initialVersion}`]);
  git(workDir, ['push', '-u', 'origin', 'HEAD']);

  execFileSync('git', ['clone', bareDir, localDir], { stdio: 'ignore' });
  git(localDir, ['config', 'user.email', 'test@example.com']);
  git(localDir, ['config', 'user.name', 'Test User']);

  return { bareDir, localDir, workDir, stateDir };
}

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()!;
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors on Windows
    }
  }
});

describe('CrossMem Auto-Updater (v0.3.1)', () => {
  it('compares semver versions including v-prefix and prerelease tags', () => {
    expect(compareSemver('0.3.2', '0.3.1')).toBe(1);
    expect(compareSemver('v1.0.0', '0.9.9')).toBe(1);
    expect(compareSemver('0.3.1', 'v0.3.1')).toBe(0);
    expect(compareSemver('0.3.0', '0.3.1')).toBe(-1);
    expect(compareSemver('0.4.0', '0.4.0-beta.1')).toBe(1);
    expect(compareSemver('0.4.0-beta.2', '0.4.0-beta.1')).toBe(1);
    expect(compareSemver('0.4.0-alpha.1', '0.4.0-beta.1')).toBe(-1);
  });

  it('checks GitHub releases, falls back to tags on 404, respects cache, and handles errors', async () => {
    const root = makeTempDir('crossmem-check-');
    const repoDir = join(root, 'repo');
    const stateDir = join(root, 'state');
    const { localDir } = makeGitPair('0.3.1');
    void repoDir;

    let calls = 0;
    const releaseFetch = (async () => {
      calls++;
      return new Response(
        JSON.stringify({
          tag_name: 'v0.3.2',
          html_url: 'https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.3.2',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const first = await checkForUpdate({
      stateDir,
      repoDir: localDir,
      checkIntervalHours: 24,
      fetchImpl: releaseFetch,
    });
    expect(first.ok).toBe(true);
    expect(first.fromCache).toBe(false);
    expect(first.currentVersion).toBe('0.3.1');
    expect(first.latestVersion).toBe('0.3.2');
    expect(first.updateAvailable).toBe(true);
    expect(calls).toBe(1);

    // Cached hit should not call fetch
    const cached = await checkForUpdate({
      stateDir,
      repoDir: localDir,
      checkIntervalHours: 24,
      fetchImpl: releaseFetch,
    });
    expect(cached.ok).toBe(true);
    expect(cached.fromCache).toBe(true);
    expect(cached.updateAvailable).toBe(true);
    expect(calls).toBe(1);

    // Fallback to tags when releases/latest returns 404
    const tagsFallbackFetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/releases/latest')) {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(
        JSON.stringify([{ name: 'v0.3.1' }, { name: 'v0.3.5' }, { name: 'v0.3.3' }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const forced = await checkForUpdate({
      stateDir,
      repoDir: localDir,
      force: true,
      fetchImpl: tagsFallbackFetch,
    });
    expect(forced.ok).toBe(true);
    expect(forced.fromCache).toBe(false);
    expect(forced.latestVersion).toBe('0.3.5');
    expect(forced.updateAvailable).toBe(true);

    // Network error degrades gracefully and preserves cached state
    const failFetch = (async () => {
      throw new Error('network unreachable');
    }) as typeof fetch;
    const failed = await checkForUpdate({
      stateDir,
      repoDir: localDir,
      force: true,
      fetchImpl: failFetch,
    });
    expect(failed.ok).toBe(false);
    expect(failed.error).toContain('network unreachable');
    expect(readUpdateState(stateDir)?.latestVersion).toBe('0.3.5');
  });

  it('safely rejects dirty working tree and fast-forwards clean git repos', async () => {
    const { localDir, workDir, stateDir } = makeGitPair('0.3.1');

    // Already up to date
    const upToDate = await applyUpdate({
      stateDir,
      repoDir: localDir,
      skipInstall: true,
      skipBuild: true,
    });
    expect(upToDate.ok).toBe(true);
    expect(upToDate.updated).toBe(false);
    expect(upToDate.alreadyUpToDate).toBe(true);

    // Push a new version from author workDir
    writeFileSync(
      join(workDir, 'package.json'),
      JSON.stringify({ name: 'crossmem', version: '0.3.2' }, null, 2),
      'utf8'
    );
    git(workDir, ['add', 'package.json']);
    git(workDir, ['commit', '-m', 'release v0.3.2']);
    git(workDir, ['push']);

    // Dirty working tree must be rejected
    writeFileSync(join(localDir, 'dirty.txt'), 'uncommitted', 'utf8');
    const dirtyRes = await applyUpdate({
      stateDir,
      repoDir: localDir,
      skipInstall: true,
      skipBuild: true,
    });
    expect(dirtyRes.ok).toBe(false);
    expect(dirtyRes.reason).toBe('dirty_working_tree');

    // Clean working tree succeeds
    rmSync(join(localDir, 'dirty.txt'));
    const okRes = await applyUpdate({
      stateDir,
      repoDir: localDir,
      skipInstall: true,
      skipBuild: true,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.updated).toBe(true);
    expect(okRes.previousVersion).toBe('0.3.1');
    expect(okRes.newVersion).toBe('0.3.2');
    expect(okRes.needsRestart).toBe(true);
    expect(readUpdateState(stateDir)?.updateAvailable).toBe(false);
  });

  it('updates from the settings action, preserving staged, unstaged and untracked work in a recoverable backup', async () => {
    const { localDir, workDir, stateDir } = makeGitPair();
    const configPath = join(makeTempDir('crossmem-config-'), 'config.json');
    writeFileSync(configPath, JSON.stringify({ stateDir, vaultDir: makeTempDir('crossmem-vault-') }));
    const context = { configPath, repoDir: localDir };
    const original = git(localDir, ['rev-parse', 'HEAD']);
    writeFileSync(join(localDir, 'notes.txt'), 'staged');
    git(localDir, ['add', 'notes.txt']);
    writeFileSync(join(localDir, 'notes.txt'), 'working copy');
    writeFileSync(join(localDir, 'draft.txt'), 'untracked');

    const current = await handleUiAction('applyUpdate', {}, context);
    expect(current.alreadyUpToDate).toBe(true);
    expect(current.backupRef).toBeUndefined();
    expect(readFileSync(join(localDir, 'draft.txt'), 'utf8')).toBe('untracked');

    writeFileSync(join(workDir, 'package.json'), JSON.stringify({
      name: 'crossmem', version: '0.3.2', scripts: { build: 'node --version' },
    }));
    git(workDir, ['commit', '-am', 'release update']);
    git(workDir, ['push']);
    const result = await handleUiAction('applyUpdate', {}, context);
    expect(result.ok).toBe(true);
    expect(result.updated).toBe(true);
    expect(result.backupRef).toMatch(/^refs\/crossmem\/backups\//);
    expect(JSON.parse(readFileSync(join(localDir, 'package.json'), 'utf8')).version).toBe('0.3.2');
    git(localDir, ['switch', '--detach', original]);
    git(localDir, ['stash', 'apply', '--index', String(result.backupRef)]);
    expect(git(localDir, ['show', ':notes.txt'])).toBe('staged');
    expect(readFileSync(join(localDir, 'notes.txt'), 'utf8')).toBe('working copy');
    expect(readFileSync(join(localDir, 'draft.txt'), 'utf8')).toBe('untracked');
  });

  it('recovers the old checkout and local drafts when the new build fails', async () => {
    const { localDir, workDir, stateDir } = makeGitPair();
    const original = git(localDir, ['rev-parse', 'HEAD']);
    writeFileSync(join(workDir, 'package.json'), JSON.stringify({ name: 'crossmem', version: '0.3.2',
      scripts: { build: 'node -e "process.exit(1)"' } }));
    git(workDir, ['commit', '-am', 'broken build']);
    git(workDir, ['push']);
    writeFileSync(join(localDir, 'draft.txt'), 'recover this');
    const result = await applyUpdate({ repoDir: localDir, stateDir, backupLocalChanges: true, skipInstall: true });
    expect(result.reason).toBe('build_failed');
    expect(git(localDir, ['rev-parse', 'HEAD'])).toBe(original);
    expect(readFileSync(join(localDir, 'draft.txt'), 'utf8')).toBe('recover this');
    expect(git(localDir, ['cat-file', '-t', result.backupRef!])).toBe('commit');
  });

  it('handles SessionStart zero-blocking update notice and optional background autoApply', async () => {
    const { localDir, stateDir } = makeGitPair('0.3.1');
    const vaultDir = makeTempDir('crossmem-vault-');
    const config = buildConfig({
      vaultDir,
      stateDir,
      update: {
        enabled: true,
        autoApply: false,
        checkIntervalHours: 24,
        repo: 'liuxiufan1-cell/crossmem',
      },
    });

    await writeUpdateState(stateDir, {
      currentVersion: '0.3.1',
      latestVersion: '0.3.2',
      updateAvailable: true,
      lastCheckedAt: new Date().toISOString(),
    });

    const spawned: string[][] = [];
    const configPath = join(vaultDir, 'custom config.json');
    const backgroundOptions = {
      configPath,
      repoDir: localDir,
      spawnBackground: (args: string[]) => spawned.push(args),
    };
    const noticeManual = await processSessionStartUpdate(config, {
      repoDir: localDir,
      spawnBackground: (args) => spawned.push(args),
    });
    expect(noticeManual).toContain('v0.3.2');
    expect(noticeManual).toContain('npm run update');
    expect(spawned.length).toBe(0);

    // Enable autoApply on clean git repo
    config.update.autoApply = true;
    const noticeAuto = await processSessionStartUpdate(config, backgroundOptions);
    expect(noticeAuto).toContain('自动更新');
    expect(noticeAuto).toContain('v0.3.2');
    expect(spawned).toEqual([['--apply', '--quiet', '--config', configPath]]);
    await writeUpdateState(stateDir, {
      currentVersion: '0.3.1',
      latestVersion: '0.3.1',
      updateAvailable: false,
      lastCheckedAt: new Date(0).toISOString(),
    });
    await processSessionStartUpdate(config, backgroundOptions);
    expect(spawned.at(-1)).toEqual(['--check', '--quiet', '--config', configPath]);
  });
});
