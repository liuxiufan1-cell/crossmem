import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, open, rename, stat, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

export async function fileSha256(filePath: string): Promise<string> {
  return new Promise((resolvePromise, rejectPromise) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolvePromise(hash.digest('hex')));
    stream.on('error', rejectPromise);
  });
}

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return '[' + value.map(stableStringify).join(',') + ']';
  }
  if (value && typeof value === 'object') {
    return (
      '{' +
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b, 'en'))
        .map(([k, v]) => JSON.stringify(k) + ':' + stableStringify(v))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(value) ?? 'null';
}

export function docHash(doc: { title: string; content: string; summary: string; tags: string[] }): string {
  return sha256(stableStringify(doc));
}

export async function exists(targetPath: string): Promise<boolean> {
  try {
    await lstat(targetPath);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return false;
    throw err;
  }
}

export async function atomicWrite(targetPath: string, data: string | Uint8Array): Promise<void> {
  await mkdir(dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.${randomUUID()}.tmp`;
  const handle = await open(tempPath, 'wx', 0o600);
  try {
    await handle.writeFile(data);
    await handle.sync();
  } finally {
    await handle.close();
  }

  let lastErr: unknown;
  for (const delayMs of [0, 30, 80, 150]) {
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    try {
      await rename(tempPath, targetPath);
      return;
    } catch (err) {
      lastErr = err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') break;
    }
  }
  await unlink(tempPath).catch(() => {});
  throw lastErr;
}

export async function withLock<T>(stateDir: string, fn: () => Promise<T>, lockName = 'pipeline.lock'): Promise<T> {
  await mkdir(stateDir, { recursive: true });
  const lockPath = join(stateDir, lockName);
  const maxStaleMs = 5 * 60 * 1000;

  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const handle = await open(lockPath, 'wx', 0o600);
      await handle.writeFile(JSON.stringify({ pid: process.pid, at: Date.now() }), 'utf8');
      await handle.close();
      try {
        return await fn();
      } finally {
        await unlink(lockPath).catch(() => {});
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'EEXIST') throw err;
      try {
        const st = await stat(lockPath);
        if (Date.now() - st.mtimeMs > maxStaleMs) {
          await unlink(lockPath).catch(() => {});
          continue;
        }
      } catch {
        continue;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error('Timed out waiting for pipeline lock');
}

export async function backupPreimage(preimagesDir: string, raw: string): Promise<string> {
  await mkdir(preimagesDir, { recursive: true });
  const hash = sha256(raw);
  const preimagePath = join(preimagesDir, `${hash}.md`);
  if (!(await exists(preimagePath))) {
    try {
      await atomicWrite(preimagePath, raw);
    } catch (err) {
      if (!(await exists(preimagePath))) throw err;
    }
  }
  return preimagePath;
}
