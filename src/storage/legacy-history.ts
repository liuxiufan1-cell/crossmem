import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const LEGACY_ARCHIVE_DIR = 'legacy-history';
export const LEGACY_INDEX = 'search.db';

export const LEGACY_SOURCES = {
  sessions: `SELECT id, id AS session_id, started_at_epoch AS created_epoch,
    project, custom_title AS title, user_prompt AS body FROM sdk_sessions`,
  observations: `SELECT o.id, s.id AS session_id, o.created_at_epoch AS created_epoch,
    o.project, o.title, concat_ws(char(10), o.subtitle, o.narrative, o.text, o.facts, o.concepts) AS body
    FROM observations o LEFT JOIN sdk_sessions s USING (memory_session_id)`,
  summaries: `SELECT x.id, s.id AS session_id, x.created_at_epoch AS created_epoch,
    x.project, x.request AS title, concat_ws(char(10), x.investigated, x.learned, x.completed, x.next_steps, x.notes) AS body
    FROM session_summaries x LEFT JOIN sdk_sessions s USING (memory_session_id)`,
  prompts: `SELECT p.id, p.session_db_id AS session_id, p.created_at_epoch AS created_epoch,
    s.project, p.prompt_text AS title, NULL AS body FROM user_prompts p
    LEFT JOIN sdk_sessions s ON s.id = p.session_db_id`,
  tool_calls: `SELECT t.id, coalesce(d.id, m.id, c.id) AS session_id, t.created_at_epoch AS created_epoch,
    t.project, t.tool_name AS title, NULL AS body FROM tool_uses t
    LEFT JOIN sdk_sessions d ON d.id = t.session_db_id
    LEFT JOIN sdk_sessions m ON m.memory_session_id = t.memory_session_id
    LEFT JOIN sdk_sessions c ON c.content_session_id = t.content_session_id`,
  work_states: `SELECT id, NULL AS session_id, created_at_epoch AS created_epoch,
    project, list_name AS title, fields AS body FROM work_state_entries`,
} as const;

export type LegacyRecordKind = keyof typeof LEGACY_SOURCES;

const SENSITIVE_LINE = /(?:api[_ -]?key|token|password|passwd|secret|credential|authorization|private[_ -]?key|密钥|密码|私钥)\s*["']?\s*[:=：]|\b(?:basic|bearer)\s+\S+|[a-z][a-z0-9+.-]*:\/\/[^\s/@]+:[^\s/@]+@|\b(?:sk[-_]|gh[pousr]_|github_pat_|sb_secret_|AKIA|AIza|eyJ[A-Za-z0-9_-]+\.)\S{8,}|(?:[A-Za-z0-9_+/=-]{32,})/i;

function makeSearchable(value: unknown): string {
  return String(value ?? '')
    .replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/gi, '')
    .split(/\r?\n|\\[rn]/)
    .filter((line) => !SENSITIVE_LINE.test(line))
    .join('\n');
}

export function buildLegacyIndex(source: DatabaseSync, index: DatabaseSync): Record<LegacyRecordKind, number> {
  index.exec(`
    CREATE TABLE records (
      kind TEXT NOT NULL, record_id INTEGER NOT NULL, session_id INTEGER, created_epoch INTEGER,
      UNIQUE(kind, record_id)
    );
    CREATE INDEX records_by_session ON records(session_id);
    CREATE VIRTUAL TABLE searchable USING fts5(text, tokenize='trigram');
  `);
  const addRecord = index.prepare('INSERT INTO records VALUES (?, ?, ?, ?)');
  const addText = index.prepare('INSERT INTO searchable(rowid, text) VALUES (?, ?)');
  const counts = {} as Record<LegacyRecordKind, number>;
  index.exec('BEGIN');
  try {
    for (const [kind, sql] of Object.entries(LEGACY_SOURCES) as [LegacyRecordKind, string][]) {
      counts[kind] = 0;
      for (const row of source.prepare(sql).iterate()) {
        const { lastInsertRowid } = addRecord.run(kind, row.id, row.session_id, row.created_epoch);
        const searchable = [row.project, row.title, row.body].map(makeSearchable).join('\n');
        addText.run(lastInsertRowid, searchable);
        counts[kind]++;
      }
    }
    index.exec('COMMIT');
    return counts;
  } catch (error) {
    index.exec('ROLLBACK');
    throw error;
  }
}

export function searchLegacyHistory(stateDir: string, filters: {
  query?: string; kind?: LegacyRecordKind; recordId?: number; sessionId?: number; limit: number;
}) {
  const path = join(stateDir, LEGACY_ARCHIVE_DIR, LEGACY_INDEX);
  if (!existsSync(path)) return [];

  const query = filters.query?.trim() ?? '';
  const useFts = Array.from(query).length >= 3;
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return db.prepare(`
      SELECT r.kind, r.record_id AS recordId, r.session_id AS sessionId, r.created_epoch AS createdEpoch
      FROM ${query ? 'searchable JOIN records r ON r.rowid = searchable.rowid' : 'records r'}
      WHERE (? IS NULL OR r.kind = ?) AND (? IS NULL OR r.record_id = ?) AND (? IS NULL OR r.session_id = ?)
      ${query ? (useFts ? 'AND searchable MATCH ?' : 'AND instr(lower(searchable.text), lower(?)) > 0') : ''}
      ORDER BY ${useFts ? 'bm25(searchable), ' : ''} r.created_epoch DESC, r.rowid DESC LIMIT ?
    `).all(
      filters.kind ?? null, filters.kind ?? null,
      filters.recordId ?? null, filters.recordId ?? null,
      filters.sessionId ?? null, filters.sessionId ?? null,
      ...(query ? [useFts ? `"${query.replaceAll('"', '""')}"` : query] : []),
      filters.limit,
    );
  } finally {
    db.close();
  }
}
