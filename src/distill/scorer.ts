import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export interface ObservationRow {
  id: number;
  title: string;
  text: string | null;
  project: string;
  created_at_epoch: number;
}

const HIGH_VALUE_KEYWORDS = [
  '架构', '重构', '根因', '修复', '决策', '踩坑', '报错', '迁移', '核心', '协议',
  'schema', 'bug', 'fix', 'architecture', 'migration', 'sync', 'hook', 'mcp',
];

export function readProjectObservations(
  projectName: string,
  memDbPath: string,
  windowMs = 30 * 60 * 1000
): ObservationRow[] {
  if (!projectName || !existsSync(memDbPath)) return [];
  const db = new DatabaseSync(memDbPath, { readOnly: true });
  try {
    const sinceEpoch = Date.now() - windowMs;
    return db.prepare(`
      SELECT id, title, text, project, created_at_epoch
      FROM observations
      WHERE created_at_epoch >= ?
        AND (lower(project) = lower(?) OR title LIKE ? OR text LIKE ?)
      ORDER BY created_at_epoch DESC
      LIMIT 12
    `).all(sinceEpoch, projectName, `%${projectName}%`, `%${projectName}%`) as unknown as ObservationRow[];
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export type DistillTier = 'tier0_skip' | 'tier1_lightweight' | 'tier2_ai';

export function scoreImportance(input: {
  isNewProfile: boolean;
  observations: ObservationRow[];
  gitChangedCount: number;
  inCooldown: boolean;
}): { score: number; tier: DistillTier } {
  let score = 0;
  if (input.isNewProfile) score += 25;
  score += Math.min(input.observations.length * 12, 36);
  score += input.gitChangedCount >= 3 ? 30 : input.gitChangedCount >= 1 ? 15 : 0;

  const corpus = input.observations.map((o) => `${o.title || ''} ${o.text || ''}`).join(' ').toLowerCase();
  let kwHits = 0;
  for (const kw of HIGH_VALUE_KEYWORDS) {
    if (corpus.includes(kw)) kwHits++;
  }
  score += Math.min(kwHits * 8, 24);

  let tier: DistillTier = 'tier0_skip';
  if (score >= 60 && !input.inCooldown) tier = 'tier2_ai';
  else if (score >= 20) tier = 'tier1_lightweight';
  return { score, tier };
}
