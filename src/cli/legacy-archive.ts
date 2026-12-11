import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadConfig } from '../config/loader.js';
import { buildLegacyIndex, LEGACY_ARCHIVE_DIR, LEGACY_INDEX, type LegacyRecordKind } from '../storage/legacy-history.js';

const ENCRYPTED_SOURCE = 'original.sqlite.dpapi';
const MANIFEST = 'manifest.json';

interface Manifest {
  sourceSha256: string;
  indexSha256: string;
  counts: Record<LegacyRecordKind, number>;
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function powerShellLiteral(path: string): string {
  return `'${path.replaceAll("'", "''")}'`;
}

function runDpapi(action: string): string {
  return execFileSync('pwsh.exe', ['-NoProfile', '-NonInteractive', '-Command', `
    $ErrorActionPreference='Stop'
    ${action}
  `], { encoding: 'utf8', windowsHide: true, timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim().toLowerCase();
}

function readProtectedArchive(dir: string, restore?: { path: string; sha256: string }): string {
  return runDpapi(`
    $encrypted=[IO.File]::ReadAllBytes(${powerShellLiteral(join(dir, ENCRYPTED_SOURCE))})
    $original=[Security.Cryptography.ProtectedData]::Unprotect($encrypted,$null,'CurrentUser')
    try {
      $hash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($original)).ToLowerInvariant()
      ${restore ? `
      if ($hash -ne ${powerShellLiteral(restore.sha256)}) { throw 'Original checksum mismatch' }
      $file=[IO.File]::Open(${powerShellLiteral(restore.path)},'CreateNew','Write','None')
      try { $file.Write($original) } finally { $file.Dispose() }
      ` : ''}
      $hash
    } finally { [Array]::Clear($original) }
  `);
}

function verifyArchive(dir: string): Manifest {
  const manifest: Manifest = JSON.parse(readFileSync(join(dir, MANIFEST), 'utf8'));
  if (readProtectedArchive(dir) !== manifest.sourceSha256 || sha256(join(dir, LEGACY_INDEX)) !== manifest.indexSha256) {
    throw new Error('Archive or index checksum verification failed');
  }
  return manifest;
}

function requireNoPendingWal(sourcePath: string): void {
  const wal = `${sourcePath}-wal`;
  if (existsSync(wal) && statSync(wal).size > 0) {
    throw new Error('The source has uncheckpointed changes. Close the old service and use a consistent SQLite backup.');
  }
}

function importArchive(stateDir: string, sourcePath: string): Manifest {
  const archive = join(stateDir, LEGACY_ARCHIVE_DIR);
  requireNoPendingWal(sourcePath);
  const sourceSha256 = sha256(sourcePath);
  if (existsSync(archive)) {
    const existing = verifyArchive(archive);
    if (existing.sourceSha256 !== sourceSha256) throw new Error('The existing archive was built from a different source');
    return existing;
  }

  const staging = mkdtempSync(join(stateDir, '.legacy-import-'));
  try {
    const indexPath = join(staging, LEGACY_INDEX);
    const source = new DatabaseSync(sourcePath, { readOnly: true });
    let counts: Manifest['counts'];
    try {
      if (source.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok') throw new Error('Invalid source database');
      const index = new DatabaseSync(indexPath);
      try {
        counts = buildLegacyIndex(source, index);
        index.exec("INSERT INTO searchable(searchable) VALUES ('integrity-check')");
        if (index.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok') throw new Error('Invalid archive index');
      } finally {
        index.close();
      }
    } finally {
      source.close();
    }
    requireNoPendingWal(sourcePath);
    runDpapi(`
      $original=[IO.File]::ReadAllBytes(${powerShellLiteral(sourcePath)})
      try {
        $encrypted=[Security.Cryptography.ProtectedData]::Protect($original,$null,'CurrentUser')
        [IO.File]::WriteAllBytes(${powerShellLiteral(join(staging, ENCRYPTED_SOURCE))},$encrypted)
      } finally { [Array]::Clear($original) }
    `);
    const manifest = { sourceSha256, indexSha256: sha256(indexPath), counts };
    writeFileSync(join(staging, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
    verifyArchive(staging);
    renameSync(staging, archive);
    return manifest;
  } finally {
    if (existsSync(staging)) {
      const target = realpathSync(staging);
      if (dirname(target) === realpathSync(stateDir) && basename(target).startsWith('.legacy-import-')) {
        rmSync(target, { recursive: true });
      }
    }
  }
}

const [operation, configPath, filePath] = process.argv.slice(2);
try {
  if (process.platform !== 'win32' || !configPath || !['import', 'verify', 'restore'].includes(operation) ||
    (operation !== 'verify' && !filePath)) {
    throw new Error('Usage on Windows: legacy-archive.js import|verify|restore <config.json> [source-or-restore-file]');
  }
  const { stateDir } = loadConfig(resolve(configPath));
  const archive = join(stateDir, LEGACY_ARCHIVE_DIR);
  const manifest = operation === 'import' ? importArchive(stateDir, resolve(filePath)) : verifyArchive(archive);
  if (operation === 'restore') readProtectedArchive(archive, { path: resolve(filePath), sha256: manifest.sourceSha256 });
  console.log(JSON.stringify({ operation, archive, ...manifest }, null, 2));
} catch (error) {
  console.error(error instanceof Error && !('stderr' in error) ? error.message : 'Windows DPAPI operation failed');
  process.exitCode = 1;
}
