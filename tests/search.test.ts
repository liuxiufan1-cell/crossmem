import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildConfig } from '../src/config/loader.js';
import { buildLocalIndex, searchLocalHistory, searchLocalKnowledge } from '../src/storage/index-db.js';
import { defaultSnapshotPath, writeSnapshotTurns } from '../src/storage/snapshot.js';
import { writeVaultNote } from '../src/storage/vault.js';

const temps: string[] = [];
function makeConfig() {
  const dir = mkdtempSync(join(tmpdir(), 'crossmem-search-'));
  temps.push(dir);
  return buildConfig({ vaultDir: join(dir, 'vault'), stateDir: join(dir, 'state') });
}

afterEach(() => {
  while (temps.length) rmSync(temps.pop()!, { recursive: true, force: true });
});

describe('Local Search, Synonyms, Verification Weight & Snapshot', () => {
  it('supports 2-char CJK queries, synonyms, verified ranking, archived filtering, and noise suppression', async () => {
    const cfg = makeConfig();

    await writeVaultNote(cfg, {
      path: 'knowledge/yotei.md',
      title: '日语 予定 与 予約 的区别',
      content: '予定表示个人计划，予約表示预约座位或时间。',
      evidenceStatus: 'unverified',
    });
    await writeVaultNote(cfg, {
      path: 'notes/absence-unverified.md',
      title: '学校欠席联系模板（草稿）',
      content: '体調不良のため欠席します。',
      evidenceStatus: 'unverified',
    });
    await writeVaultNote(cfg, {
      path: 'notes/absence-verified.md',
      title: '学校欠席与公欠正式申报模板',
      content: '因病欠席或电车停运申请公欠时，当天先联系教务窗口。',
      evidenceStatus: 'verified',
    });
    await writeVaultNote(cfg, {
      path: 'notes/struct.md',
      title: 'C# struct 值类型语义',
      content: 'struct 传参默认复制副本，不会修改原变量。',
      evidenceStatus: 'verified',
    });
    await writeVaultNote(cfg, {
      path: 'knowledge/old-archived.md',
      title: '已废弃的旧版 struct 笔记',
      content: 'struct archived legacy content',
      evidenceStatus: 'archived',
    });

    await writeSnapshotTurns(defaultSnapshotPath(cfg.stateDir), [
      {
        id: 'conv1:m1',
        convId: 'conv1',
        convTitle: '日语请假表达',
        createdAt: '2026-12-01 10:00:00',
        question: '发烧去不了学校怎么用日语说？',
        answer: '可以说 体調不良のため欠席します。',
      },
    ]);

    const idx = buildLocalIndex(cfg);
    expect(idx.docCount).toBe(4); // archived note excluded
    expect(idx.convTurnCount).toBe(1);

    // 1. 2-char CJK query
    const yotei = searchLocalKnowledge(cfg, '日语 予定', { limit: 3 });
    expect(yotei.length).toBeGreaterThanOrEqual(1);
    expect(yotei[0].title).toContain('予定');

    // 2. Synonym expansion: "请假" -> matches "欠席", and verified ranks first
    const absence = searchLocalKnowledge(cfg, '请假', { limit: 3, allowShortQuery: true });
    expect(absence.length).toBeGreaterThanOrEqual(2);
    expect(absence[0].evidenceStatus).toBe('verified');
    expect(absence[0].relPath).toBe('notes/absence-verified.md');

    // 3. Synonym expansion: "结构体" -> matches "struct", archived excluded
    const structs = searchLocalKnowledge(cfg, '结构体', { limit: 5, allowShortQuery: true });
    expect(structs.some((s) => s.relPath === 'notes/struct.md')).toBe(true);
    expect(structs.some((s) => s.relPath === 'knowledge/old-archived.md')).toBe(false);

    // 4. Generic noise suppression
    expect(searchLocalKnowledge(cfg, 'github上有这种项目吗？', { limit: 3 })).toEqual([]);

    // 5. Snapshot history search
    const hist = searchLocalHistory(cfg, '欠席', 3);
    expect(hist.length).toBe(1);
    expect(hist[0].answer).toContain('欠席します');
  });
});
