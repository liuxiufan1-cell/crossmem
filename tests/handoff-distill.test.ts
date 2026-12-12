import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { readProjectObservations, scoreImportance } from '../src/distill/scorer.js';
import {
  loadManualHandoff,
  readAutoCheckpoint,
  recordAutoCheckpoint,
  saveManualHandoff,
} from '../src/handoff/store.js';

const temps: string[] = [];
function makeTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), 'crossmem-hd-'));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length) rmSync(temps.pop()!, { recursive: true, force: true });
});

describe('Handoff & Distill Isolation', () => {
  it('preserves reply on subsequent prompts, deduplicates reads, and scrubs credentials fast', async () => {
    const dir = makeTmpDir();
    const stateDir = join(dir, 'state');
    const proj = '/workspace/demo-app';

    const t0 = Date.now();
    recordAutoCheckpoint(stateDir, proj, 'codex', { session_id: 's1', prompt: '第一轮问题' }, 'user-prompt');
    recordAutoCheckpoint(stateDir, proj, 'codex', { session_id: 's1', last_assistant_message: '第一轮回复' }, 'stop');
    recordAutoCheckpoint(stateDir, proj, 'codex', { session_id: 's1', prompt: '第二轮问题' }, 'user-prompt');
    const first = readAutoCheckpoint(stateDir, proj, 'claude', { session_id: 'c1' }, { force: false });
    const elapsed = Date.now() - t0;

    expect(elapsed).toBeLessThan(150);
    expect(first).not.toContain('第一轮回复');
    expect(first).toContain('尚无回复记录');
    expect(first).toContain('第二轮问题');

    const second = readAutoCheckpoint(stateDir, proj, 'claude', { session_id: 'c1' }, { force: false });
    expect(second).toBe('');

    const forced = readAutoCheckpoint(stateDir, proj, 'claude', { session_id: 'c1' }, { force: true });
    expect(forced).toContain('第二轮问题');

    recordAutoCheckpoint(stateDir, proj, 'codex', { session_id: 's2', prompt: 'TOKEN=REDACTION_TEST_ONLY' }, 'user-prompt');
    const scrubbed = readAutoCheckpoint(stateDir, proj, 'antigravity', { session_id: 'a1' }, { force: true });
    expect(scrubbed).not.toContain('REDACTION_TEST_ONLY');
    expect(scrubbed).toContain('此段可能含凭据');
  });

  it('keeps manual handoff slots isolated per project and clears linked checkpoints', async () => {
    const dir = makeTmpDir();
    const stateDir = join(dir, 'state');

    await saveManualHandoff(stateDir, {
      project: 'proj-a',
      cwd: join(dir, 'proj-a'),
      fromClient: 'codex',
      summary: 'A 进度',
      nextSteps: '继续 A',
    });
    await saveManualHandoff(stateDir, {
      project: 'proj-b',
      cwd: join(dir, 'proj-b'),
      fromClient: 'claude',
      summary: 'B 进度',
      nextSteps: '继续 B',
    });

    const loadA = await loadManualHandoff(stateDir, { project: 'proj-a' });
    const loadB = await loadManualHandoff(stateDir, { project: 'proj-b' });
    expect(loadA.active).toBe(true);
    expect(loadA.handoff?.summary).toBe('A 进度');
    expect(loadB.active).toBe(true);
    expect(loadB.handoff?.summary).toBe('B 进度');

    await loadManualHandoff(stateDir, { project: 'proj-a', clear: true });
    const loadAAfter = await loadManualHandoff(stateDir, { project: 'proj-a' });
    const loadBAfter = await loadManualHandoff(stateDir, { project: 'proj-b' });
    expect(loadAAfter.active).toBe(false);
    expect(loadBAfter.active).toBe(true);
  });

  it('isolates distill observations strictly by project', () => {
    const dir = makeTmpDir();
    const dbPath = join(dir, 'mem.db');
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE observations (id INTEGER PRIMARY KEY, title TEXT, text TEXT, project TEXT, created_at_epoch INTEGER)');
    const now = Date.now();
    db.prepare('INSERT INTO observations VALUES (1, ?, ?, ?, ?)').run('OtherWork', 'unrelated', 'other-proj', now);
    db.prepare('INSERT INTO observations VALUES (2, ?, ?, ?, ?)').run('TargetFix', 'architecture bug fix', 'target-proj', now);
    db.close();

    const obs = readProjectObservations('target-proj', dbPath);
    expect(obs).toHaveLength(1);
    expect(obs[0].project).toBe('target-proj');

    const scored = scoreImportance({ isNewProfile: true, observations: obs, gitChangedCount: 3, inCooldown: false });
    expect(scored.tier).toBe('tier2_ai');
  });
});
