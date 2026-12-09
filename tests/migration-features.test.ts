import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildConfig } from '../src/config/loader.js';
import { createSecretStore } from '../src/config/secrets.js';
import { LocalArchiveProvider } from '../src/storage/cloud-drive/local.js';
import { SlimSupabaseAdapter } from '../src/storage/cloud.js';
import { buildLocalIndex, searchLocalKnowledge } from '../src/storage/index-db.js';
import { defaultSnapshotPath, extractSnapshotFromZip, readSnapshotTurns } from '../src/storage/snapshot.js';

const temps: string[] = [];
function makeTmpDir(prefix = 'crossmem-mig-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

// Minimal store-mode (method 0) ZIP builder for tests without extra deps
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildSingleFileZip(fileName: string, content: string): Buffer {
  const nameBuf = Buffer.from(fileName, 'utf8');
  const dataBuf = Buffer.from(content, 'utf8');
  const crc = crc32(dataBuf);

  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8
  local.writeUInt16LE(0, 8); // store
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(dataBuf.length, 18);
  local.writeUInt32LE(dataBuf.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(local, 30);

  const central = Buffer.alloc(46 + nameBuf.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(0, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(dataBuf.length, 20);
  central.writeUInt32LE(dataBuf.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);
  nameBuf.copy(central, 46);

  const cdOffset = local.length + dataBuf.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return Buffer.concat([local, dataBuf, central, eocd]);
}

afterEach(() => {
  vi.unstubAllGlobals();
  while (temps.length) rmSync(temps.pop()!, { recursive: true, force: true });
});

describe('Migration Completeness: Snapshot, Handbook Sections & Cloud UUID Contract', () => {
  it('extracts multi-part assistant replies, skips thoughts, keeps prompt-only turns, and merges incrementally', async () => {
    const dir = makeTmpDir();
    const zip1 = join(dir, 'export1.zip');
    const zip2 = join(dir, 'export2.zip');
    const gzPath = defaultSnapshotPath(join(dir, 'state'));

    const convs1 = [
      {
        id: 'conv-a',
        title: 'Multi-part and thoughts',
        create_time: 1700000000,
        mapping: {
          n1: {
            message: {
              id: 'u1',
              author: { role: 'user' },
              create_time: 1700000001,
              content: { parts: ['如何处理 WSL 密码？'] },
            },
          },
          n2: {
            message: {
              id: 't1',
              author: { role: 'assistant' },
              create_time: 1700000002,
              content: { content_type: 'thoughts', text: 'internal reasoning' },
            },
          },
          n3: {
            message: {
              id: 'a1',
              author: { role: 'assistant' },
              create_time: 1700000003,
              content: { parts: ['第一段回复：使用 wsl -u root'] },
            },
          },
          n4: {
            message: {
              id: 'a2',
              author: { role: 'assistant' },
              create_time: 1700000004,
              content: { parts: ['第二段回复：然后执行 passwd'] },
            },
          },
        },
      },
      {
        id: 'conv-b',
        title: 'Prompt only image request',
        create_time: 1700000100,
        mapping: {
          u1: {
            message: {
              id: 'u-img',
              author: { role: 'user' },
              create_time: 1700000101,
              content: { parts: ['请帮我生成一张健康血液关系插图'] },
            },
          },
        },
      },
    ];
    writeFileSync(zip1, buildSingleFileZip('conversations.json', JSON.stringify(convs1)));

    const r1 = await extractSnapshotFromZip(zip1, gzPath, { mergeExisting: false });
    expect(r1.turns).toBe(2);
    expect(r1.conversations).toBe(2);
    const t1 = readSnapshotTurns(gzPath);
    expect(t1[0].answer).toContain('第一段回复');
    expect(t1[0].answer).toContain('第二段回复');
    expect(t1[0].answer).not.toContain('internal reasoning');
    expect(t1[1].convId).toBe('conv-b');

    const convs2 = [
      {
        id: 'conv-c',
        title: 'New incremental conv',
        create_time: 1700000200,
        mapping: {
          u1: {
            message: {
              id: 'u-new',
              author: { role: 'user' },
              create_time: 1700000201,
              content: { parts: ['增量导入的新问题'] },
            },
          },
          a1: {
            message: {
              id: 'a-new',
              author: { role: 'assistant' },
              create_time: 1700000202,
              content: { parts: ['增量导入的新回答'] },
            },
          },
        },
      },
    ];
    writeFileSync(zip2, buildSingleFileZip('conversations.json', JSON.stringify(convs2)));
    const r2 = await extractSnapshotFromZip(zip2, gzPath, { mergeExisting: true });
    expect(r2.added).toBe(1);
    expect(r2.total).toBe(3);
    expect(r2.conversations).toBe(3);
    expect(existsSync(gzPath)).toBe(true);
  });

  it('indexes long handbooks by H2 section and skips empty files and 目录.md', () => {
    const dir = makeTmpDir();
    const cfg = buildConfig({ vaultDir: join(dir, 'vault'), stateDir: join(dir, 'state') });
    const hbDir = join(cfg.vaultDir, cfg.layout.handbooks);
    mkdirSync(hbDir, { recursive: true });

    const filler = '通用说明内容。'.repeat(700); // > 4900 chars, pushes tail past 8000-char limit
    const longHandbook = [
      '# 40-生活手册',
      '',
      '## 第一部分：基础规则',
      filler,
      '',
      '## 第二部分：日本租房退房注意',
      '退房前一个月需书面通知管理公司，并确认原状恢复费用明细，保留水电煤解约记录与房屋交接照片。',
      '',
    ].join('\n');

    writeFileSync(join(hbDir, '40-生活.md'), longHandbook, 'utf8');
    writeFileSync(join(hbDir, '目录.md'), '# 目录\n\n- 40-生活', 'utf8');
    writeFileSync(join(hbDir, '0字节占位.md'), '', 'utf8');

    const res = buildLocalIndex(cfg);
    expect(res.docCount).toBe(2);

    const hits = searchLocalKnowledge(cfg, '原状恢复', { limit: 3, allowShortQuery: true });
    expect(hits.length).toBe(1);
    expect(hits[0].title).toContain('日本租房退房注意');
    expect(hits[0].relPath).toBe('handbooks/40-生活.md');
  });

  it('sends valid UUID p_operation and rejects non-UUID id in SlimSupabaseAdapter', async () => {
    const dir = makeTmpDir();
    const secrets = createSecretStore(join(dir, 'state'));
    process.env.CROSSMEM_TEST_CLOUD_TOKEN = 'dummy-token-for-unit-test';
    const adapter = new SlimSupabaseAdapter(
      {
        enabled: true,
        provider: 'supabase',
        url: 'https://example.supabase.co',
        publishableKey: 'pk_test',
        secretName: 'cloud_token',
      },
      {
        get: async () => 'dummy-token',
        set: secrets.set,
      }
    );

    const calls: any[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: any) => {
        const body = JSON.parse(init.body);
        calls.push(body);
        return new Response(
          JSON.stringify({ remote: { sync_revision: 3, canonical_key: 'test-key' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );

    await expect(
      adapter.upsertKnowledge({
        id: 'not-a-uuid',
        title: 'Bad',
        content: 'Bad',
        summary: '',
        tags: [],
        evidenceStatus: 'unverified',
      })
    ).rejects.toThrow(/Invalid knowledge UUID/i);

    const validId = '11111111-2222-4333-8444-555555555555';
    const out = await adapter.upsertKnowledge({
      id: validId,
      title: 'Good',
      content: 'Body',
      summary: 'Sum',
      tags: ['t1'],
      evidenceStatus: 'verified',
      baseRevision: 2,
      relPath: 'notes/good.md',
    });

    expect(out.syncRevision).toBe(3);
    expect(out.noteLinkSynced).toBe(true);
    expect(calls.length).toBe(2);
    expect(calls[0].p_method).toBe('pks_sync_write');
    expect(calls[0].p_args.p_operation).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(calls[1].p_method).toBe('pks_sync_note');
  });

  it('lists sha256 from manifest and deduplicates human-readable archive names in LocalArchiveProvider', async () => {
    const dir = makeTmpDir();
    const archiveDir = join(dir, 'gdrive-mount');
    const srcDir = join(dir, 'local-src');
    mkdirSync(archiveDir, { recursive: true });
    mkdirSync(srcDir, { recursive: true });

    const payload = Buffer.from('sample-chatgpt-export-archive-content', 'utf8');
    const sha256 = createHash('sha256').update(payload).digest('hex');

    writeFileSync(join(archiveDir, '2026.12.09.zip'), payload);
    writeFileSync(
      join(archiveDir, '2026.12.09.zip.manifest.json'),
      JSON.stringify({ sha256, bytes: payload.length, originalName: '2026.12.09.zip' })
    );

    const localCopy = join(srcDir, `${sha256}.zip`);
    writeFileSync(localCopy, payload);

    const provider = new LocalArchiveProvider(archiveDir);
    const items = await provider.list(10);
    expect(items.length).toBe(1);
    expect(items[0].name).toBe('2026.12.09.zip');
    expect(items[0].sha256).toBe(sha256);

    const uploadRes = await provider.upload(localCopy);
    expect(uploadRes.deduplicated).toBe(true);
    expect(uploadRes.name).toBe('2026.12.09.zip');
    expect(readdirSync(archiveDir).filter((f) => f.endsWith('.zip'))).toEqual(['2026.12.09.zip']);
  });
});
