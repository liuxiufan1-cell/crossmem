import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, readFileSync, statSync, unlinkSync } from 'node:fs';
import { link, lstat, mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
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

// Publish only complete, flushed files. Exclusive restores must never replace
// an existing destination, even if it appeared while the data was staged.
export async function atomicWrite(targetPath: string, data: string | Uint8Array, exclusive = false): Promise<void> {
  await mkdir(dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.${randomUUID()}.tmp`;
  const handle = await open(tempPath, 'wx', 0o600);
  let renamed = false;
  try {
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (exclusive) return await link(tempPath, targetPath);
    for (const delay of [0, 30, 80, 150]) {
      if (delay) await new Promise(r => setTimeout(r, delay));
      try {
        await rename(tempPath, targetPath);
        renamed = true;
        return;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (delay === 150 || !['EPERM','EBUSY','EACCES'].includes(code ?? '')) throw err;
      }
    }
  } finally {
    if (!renamed) await unlink(tempPath).catch(() => {});
  }
}

// All participants in this short critical section are synchronous. SQLite
// holds the OS lock even when the protected index file itself is replaced.
export function withSyncLock<T>(path: string, fn: () => T): T {
  const guard = new DatabaseSync(path);
  try {
    guard.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE');
    return fn();
  } finally {
    guard.close();
  }
}

function abandoned(path: string, owner: string) {
  let pid;
  try { pid = JSON.parse(owner)?.pid; } catch { /* interrupted lock creation */ }
  if (!Number.isSafeInteger(pid) || pid <= 0) return Date.now() - statSync(path).mtimeMs > 300000;
  try { process.kill(pid,0); return false; }
  catch (err) { return (err as NodeJS.ErrnoException).code === 'ESRCH'; }
}

function reclaimLock(path: string, observed: string) {
  if (!abandoned(path,observed)) return;
  // Recheck under an OS lock: two waiters may have observed the same dead owner.
  withSyncLock(path+'.recovery.db', () => {
    if (readFileSync(path,'utf8') === observed && abandoned(path,observed)) unlinkSync(path);
  });
}

export async function withLock<T>(stateDir: string, fn: () => Promise<T>, lockName = 'pipeline.lock'): Promise<T> {
  await mkdir(stateDir, { recursive: true });
  const path = join(stateDir, lockName);
  const owner = JSON.stringify({pid:process.pid,at:Date.now(),id:randomUUID()});
  for (let attempt = 0; attempt < 40; attempt++) {
    let handle;
    try {
      handle = await open(path,'wx',0o600);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      try {
        reclaimLock(path, await readFile(path,'utf8'));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw e;
      }
      await new Promise(r => setTimeout(r, 100));
      continue;
    }
    try {
      try { await handle.writeFile(owner,'utf8'); } finally { await handle.close(); }
    } catch (error) {
      await unlink(path).catch(() => {});
      throw error;
    }
    // Once acquired, propagate the callback's own error without retrying it.
    try {
      return await fn();
    } finally {
      if (await readFile(path,'utf8').catch(() => null) === owner) await unlink(path).catch(() => {});
    }
  }
  throw new Error('Timed out waiting for pipeline lock');
}

export async function backupPreimage(preimagesDir: string, raw: string): Promise<string> {
  const hash = sha256(raw);
  const preimagePath = join(preimagesDir, `${hash}.md`);
  if (!(await exists(preimagePath))) {
    try { await atomicWrite(preimagePath, raw, true); }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err; }
  }
  if (await fileSha256(preimagePath) !== hash) throw new Error('Preimage verification failed');
  return preimagePath;
}
