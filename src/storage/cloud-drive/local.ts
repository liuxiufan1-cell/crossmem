import { constants, existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { atomicWrite, exists, fileSha256 } from '../fs-utils.js';
import { assertSafeArchiveFile } from './guard.js';
import type {
  CloudDriveProvider,
  DownloadArchiveResult,
  RemoteArchiveItem,
  UploadArchiveResult,
} from './types.js';

export class LocalArchiveProvider implements CloudDriveProvider {
  readonly provider = 'local' as const;

  constructor(private readonly archiveDir: string) {}

  async testConnection(): Promise<{ ok: boolean; detail: string }> {
    const destRoot = resolve(this.archiveDir);
    await mkdir(destRoot, { recursive: true });
    return { ok: true, detail: `Local archive directory ready (${destRoot})` };
  }

  private async readManifestSha256(manifestPath: string): Promise<string | undefined> {
    try {
      const raw = await readFile(manifestPath, 'utf8');
      const data = JSON.parse(raw) as { sha256?: unknown; hash?: unknown };
      const val = typeof data.sha256 === 'string' ? data.sha256 : typeof data.hash === 'string' ? data.hash : '';
      return /^[a-f0-9]{64}$/i.test(val) ? val.toLowerCase() : undefined;
    } catch {
      return undefined;
    }
  }

  async list(limit = 50): Promise<RemoteArchiveItem[]> {
    const destRoot = resolve(this.archiveDir);
    if (!existsSync(destRoot)) return [];
    const entries = await readdir(destRoot, { withFileTypes: true });
    const out: RemoteArchiveItem[] = [];
    for (const entry of entries) {
      if (out.length >= limit) break;
      if (!entry.isFile() || entry.name.endsWith('.manifest.json')) continue;
      const full = join(destRoot, entry.name);
      const st = await stat(full);
      const shaMatch = entry.name.match(/^([a-f0-9]{64})(?:\.|$)/i);
      const sha256 = shaMatch
        ? shaMatch[1].toLowerCase()
        : await this.readManifestSha256(`${full}.manifest.json`);
      out.push({
        id: entry.name,
        name: entry.name,
        size: st.size,
        sha256,
        modifiedAt: st.mtime.toISOString(),
      });
    }
    return out;
  }

  async upload(localPath: string): Promise<UploadArchiveResult> {
    const src = await assertSafeArchiveFile(localPath);
    const destRoot = resolve(this.archiveDir);
    await mkdir(destRoot, { recursive: true });

    // Check existing manifest-tracked files first to deduplicate human-readable archive names
    const entries = await readdir(destRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.manifest.json')) continue;
      const manifestSha = await this.readManifestSha256(join(destRoot, entry.name));
      if (manifestSha !== src.sha256) continue;
      const archiveName = entry.name.slice(0, -'.manifest.json'.length);
      const archivePath = join(destRoot, archiveName);
      if (!(await exists(archivePath))) continue;
      const st = await stat(archivePath);
      if (!st.isFile() || st.size !== src.bytes) continue;
      const actualSha = await fileSha256(archivePath);
      if (actualSha === src.sha256) {
        return {
          provider: this.provider,
          id: archiveName,
          name: archiveName,
          sha256: src.sha256,
          bytes: src.bytes,
          deduplicated: true,
        };
      }
    }

    const remoteName = `${src.sha256}${src.ext}`;
    const destPath = join(destRoot, remoteName);
    const manifestPath = `${destPath}.manifest.json`;

    let deduplicated = false;
    try {
      await copyFile(src.fullPath, destPath, constants.COPYFILE_EXCL);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'EEXIST') throw err;
      const existingHash = await fileSha256(destPath);
      if (existingHash !== src.sha256) {
        throw new Error('Archive integrity mismatch on existing file');
      }
      deduplicated = true;
    }

    const verifiedHash = await fileSha256(destPath);
    if (verifiedHash !== src.sha256) {
      throw new Error('Post-copy archive SHA-256 verification failed');
    }

    if (!(await exists(manifestPath))) {
      await atomicWrite(
        manifestPath,
        JSON.stringify(
          {
            sha256: src.sha256,
            bytes: src.bytes,
            originalName: src.fileName,
            archivedAt: new Date().toISOString(),
          },
          null,
          2
        ) + '\n'
      );
    }

    return {
      provider: this.provider,
      id: remoteName,
      name: remoteName,
      sha256: src.sha256,
      bytes: src.bytes,
      deduplicated,
    };
  }

  async download(remoteIdOrName: string, destinationPath: string): Promise<DownloadArchiveResult> {
    const srcPath = resolve(this.archiveDir, remoteIdOrName);
    const st = await stat(srcPath);
    if (!st.isFile()) throw new Error(`Archive item not found: ${remoteIdOrName}`);
    await mkdir(resolve(destinationPath, '..'), { recursive: true });
    await copyFile(srcPath, destinationPath);
    const sha = await fileSha256(destinationPath);
    return {
      provider: this.provider,
      id: remoteIdOrName,
      destinationPath,
      sha256: sha,
      bytes: st.size,
    };
  }
}
