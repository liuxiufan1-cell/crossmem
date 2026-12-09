import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/loader.js';
import { runHook } from '../src/hooks/runner.js';
import {
  countSessionMemories,
  distillTurnMemory,
  getRecentProjectMemories,
  searchSessionMemories,
} from '../src/memory/store.js';

const temps: string[] = [];

afterEach(() => {
  while (temps.length) {
    const dir = temps.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('session memory distillation & cross-client hooks', () => {
  it('distills turn, redacts secrets, and filters chitchat', () => {
    expect(distillTurnMemory('你好', '你好！')).toBeNull();

    const res = distillTurnMemory(
      '帮我修复 src/hooks/runner.ts 中的跨端注入逻辑',
      '已修改 src/hooks/runner.ts，增加了 session-start 自动注入近期记忆。\nOPENAI_API_KEY=sk-1234567890abcdef'
    );
    expect(res).not.toBeNull();
    expect(res!.summary).toContain('目的：');
    expect(res!.summary).toContain('结论：');
    expect(res!.summary).toContain('[已脱敏]');
    expect(res!.summary).not.toContain('sk-1234567890abcdef');
    expect(res!.filesMentioned).toContain('src/hooks/runner.ts');
  });

  it('captures on stop, auto-injects on another client session-start, and recalls on prompt', async () => {
    const base = mkdtempSync(join(tmpdir(), 'crossmem-mem-'));
    temps.push(base);
    const vaultDir = join(base, 'vault');
    const stateDir = join(base, 'state');
    const projDir = join(base, 'my-rpg-game');
    mkdirSync(vaultDir, { recursive: true });
    mkdirSync(stateDir, { recursive: true });
    mkdirSync(projDir, { recursive: true });
    writeFileSync(join(projDir, 'package.json'), '{"name":"my-rpg-game"}', 'utf8');

    const cfgFile = join(stateDir, 'config.json');
    writeFileSync(
      cfgFile,
      JSON.stringify({
        vaultDir,
        stateDir,
        cloud: { enabled: false },
        coldArchive: { enabled: false },
      }),
      'utf8'
    );
    const cfg = loadConfig(cfgFile);

    await runHook(
      'codex',
      'stop',
      {
        cwd: projDir,
        session_id: 'sess-codex-1',
        lastUserInput: '请把 PlayerStats.cs 的 HP 下限夹到 0',
        last_assistant_message: '已在 Assets/Scripts/PlayerStats.cs 中为 HP 属性添加了 Mathf.Max(0, value) 下限保护。',
      },
      cfg
    );

    const counts = countSessionMemories(stateDir);
    expect(counts.total).toBe(1);

    const recent = getRecentProjectMemories(stateDir, { projectName: 'my-rpg-game', excludeSessionId: 'sess-antigravity-2' });
    expect(recent.length).toBe(1);
    expect(recent[0].client).toBe('codex');

    const startOut = await runHook(
      'antigravity',
      'session-start',
      {
        cwd: projDir,
        conversationId: 'sess-antigravity-2',
      },
      cfg
    );
    const injected = JSON.stringify(startOut);
    expect(injected).toContain('CrossMem 项目近期记忆');
    expect(injected).toContain('PlayerStats.cs');

    const promptOut = await runHook(
      'claude',
      'user-prompt',
      {
        cwd: projDir,
        session_id: 'sess-claude-3',
        prompt: '刚才 PlayerStats.cs 的 HP 是怎么处理的？',
      },
      cfg
    );
    const recalled = JSON.stringify(promptOut);
    expect(recalled).toContain('CrossMem 历史记忆召回');
    expect(recalled).toContain('PlayerStats.cs');

    const hits = searchSessionMemories(stateDir, 'PlayerStats', { projectName: 'my-rpg-game' });
    expect(hits.length).toBe(1);
  });
});
