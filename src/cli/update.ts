#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadConfig } from '../config/loader.js';
import { applyUpdate, checkForUpdate } from '../updater/service.js';

export interface ParsedUpdateArgs {
  check: boolean;
  apply: boolean;
  force: boolean;
  quiet: boolean;
  help: boolean;
  configPath?: string;
}

export function parseUpdateArgs(argv: string[]): ParsedUpdateArgs {
  const out: ParsedUpdateArgs = {
    check: false,
    apply: false,
    force: false,
    quiet: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') out.check = true;
    else if (a === '--apply') out.apply = true;
    else if (a === '--force') out.force = true;
    else if (a === '--quiet') out.quiet = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--config' && argv[i + 1]) out.configPath = argv[++i];
  }
  return out;
}

function printHelp(): void {
  console.log(`CrossMem Auto-Updater

Usage:
  npm run update [-- [options]]
  npm run update:check [-- [--force]]
  crossmem-update [options]

Options:
  --check           Check GitHub Releases / Tags for a newer version
  --apply           Pull fast-forward updates, install deps if changed, and rebuild
  --force           Bypass check interval cache
  --quiet           Suppress stdout/stderr output (used by background hooks)
  --config <path>   Path to config.json
  -h, --help        Show this help message
`);
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  try {
    return (
      pathToFileURL(realpathSync(resolve(process.argv[1]))).href ===
      pathToFileURL(realpathSync(fileURLToPath(import.meta.url))).href
    );
  } catch {
    return pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
  }
}

async function main(): Promise<number> {
  const args = parseUpdateArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return 0;
  }

  const log = (msg: string) => {
    if (!args.quiet) console.log(msg);
  };
  const logErr = (msg: string) => {
    if (!args.quiet) console.error(msg);
  };

  try {
    const config = loadConfig(args.configPath);
    if (args.check && !args.apply) {
      const res = await checkForUpdate({
        stateDir: config.stateDir,
        repo: config.update.repo,
        checkIntervalHours: config.update.checkIntervalHours,
        force: args.force,
      });
      if (!res.ok) {
        logErr(`[CrossMem] Update check failed: ${res.error}`);
        return 1;
      }
      if (res.updateAvailable) {
        log(
          `[CrossMem] Update available: v${res.currentVersion} -> v${res.latestVersion} (${res.releaseUrl || ''})`
        );
      } else {
        log(`[CrossMem] Up to date: v${res.currentVersion}`);
      }
      return 0;
    }

    if (args.apply && !args.check) {
      const res = await applyUpdate({ stateDir: config.stateDir, backupLocalChanges: !args.quiet });
      if (res.backupRef) log('[CrossMem] Local changes backed up: ' + res.backupRef);
      if (!res.ok) {
        logErr(`[CrossMem] ${res.message}`);
        return 1;
      }
      log(`[CrossMem] ${res.message}`);
      return 0;
    }

    // Default behavior: force check, and apply if a newer version is available
    const checked = await checkForUpdate({
      stateDir: config.stateDir,
      repo: config.update.repo,
      checkIntervalHours: config.update.checkIntervalHours,
      force: true,
    });
    if (!checked.ok) {
      logErr(`[CrossMem] Update check failed: ${checked.error}`);
      return 1;
    }
    if (!checked.updateAvailable) {
      log(`[CrossMem] Already up to date (v${checked.currentVersion}).`);
      return 0;
    }

    log(`[CrossMem] New version v${checked.latestVersion} found (current v${checked.currentVersion}). Updating...`);
    const applied = await applyUpdate({ stateDir: config.stateDir, backupLocalChanges: !args.quiet });
    if (applied.backupRef) log('[CrossMem] Local changes backed up: ' + applied.backupRef);
    if (!applied.ok) {
      logErr(`[CrossMem] ${applied.message}`);
      return 1;
    }
    log(`[CrossMem] ${applied.message}`);
    return 0;
  } catch (err) {
    logErr(`[CrossMem] Update failed: ${(err as Error).message}`);
    return 1;
  }
}

if (isMainModule()) process.exitCode = await main();
