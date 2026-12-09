import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildConfig } from '../src/config/loader.js';
import { verifyKnowledgeNote } from '../src/knowledge/service.js';
import { backupPreimage } from '../src/storage/fs-utils.js';
import { readVaultNote, resolveSafeVaultPath, writeVaultNote } from '../src/storage/vault.js';

const temps: string[] = [];
function makeConfig() {
  const dir = mkdtempSync(join(tmpdir(), 'crossmem-vault-'));
  temps.push(dir);
  return buildConfig({ vaultDir: join(dir, 'vault'), stateDir: join(dir, 'state') });
}

afterEach(() => {
  while (temps.length) {
    rmSync(temps.pop()!, { recursive: true, force: true });
  }
});

describe('Vault & Verification', () => {
  it('writes, overwrites with preimage backup, appends, and promotes to verified', async () => {
    const cfg = makeConfig();
    const w1 = await writeVaultNote(cfg, { path: 'notes/demo.md', content: '第一版内容', title: '测试笔记' });
    expect(w1.evidenceStatus).toBe('unverified');

    await writeVaultNote(cfg, { path: 'notes/demo.md', content: '第二版覆盖', mode: 'overwrite' });
    await writeVaultNote(cfg, { path: 'notes/demo.md', content: '第三段追加', mode: 'append' });

    const note = await readVaultNote(cfg, 'notes/demo.md');
    expect(note.doc.content).toContain('第二版覆盖');
    expect(note.doc.content).toContain('第三段追加');

    const preimages = readdirSync(join(cfg.stateDir, 'sync-preimages'));
    expect(preimages.length).toBeGreaterThanOrEqual(2);

    const verified = await verifyKnowledgeNote(cfg, 'notes/demo.md', '已对照官方文档核对');
    expect(verified.evidenceStatus).toBe('verified');
    const afterVerify = await readVaultNote(cfg, 'notes/demo.md');
    expect(afterVerify.evidenceStatus).toBe('verified');
    expect(afterVerify.meta.verification_note).toBe('已对照官方文档核对');
  });

  it('handles concurrent backupPreimage safely without EPERM', async () => {
    const cfg = makeConfig();
    const preDir = join(cfg.stateDir, 'sync-preimages');
    const paths = await Promise.all(
      Array.from({ length: 6 }, () => backupPreimage(preDir, 'same-concurrent-content'))
    );
    expect(new Set(paths).size).toBe(1);
    expect(existsSync(paths[0])).toBe(true);
    expect(readFileSync(paths[0], 'utf8')).toBe('same-concurrent-content');
  });

  it('rejects path traversal outside vaultDir', async () => {
    const cfg = makeConfig();
    await expect(resolveSafeVaultPath(cfg.vaultDir, '../outside.md')).rejects.toThrow();
    await expect(resolveSafeVaultPath(cfg.vaultDir, 'notes/../../secret.md')).rejects.toThrow();
  });
});
