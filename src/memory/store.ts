import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { extractTerms, STOP_CHITCHAT } from '../search/ranker.js';

const CREDENTIAL_RE =
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|(?:api[_ -]?key|token|password|secret|密钥|密码|私钥)\s*["']?\s*[:=：]\s*\S+|\bBearer\s+\S+|\b(?:sk-|ghp_|github_pat_|sb_secret_|sb_publishable_|AIza|eyJ[A-Za-z0-9_-]+\.)\S{8,}/i;

const HOME_BASE = basename(homedir()).toLowerCase();

const NON_PROJECT_BASES = new Set([
  '',
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'system32',
  'users',
  'temp',
  'tmp',
  ...(HOME_BASE ? [HOME_BASE] : []),
]);

const FILE_PATH_RE =
  /(?:[A-Za-z]:[\\/])?[\w\u4e00-\u9fff\-./\\]{1,100}\.(?:ts|tsx|js|mjs|cjs|cs|json|toml|md|py|yml|yaml|sql|unity|prefab)\b/gi;

export interface SessionMemoryRecord {
  id: number;
  projectKey: string;
  projectName: string;
  client: string;
  sessionId: string;
  title: string;
  summary: string;
  filesMentioned: string;
  createdAt: string;
  createdEpoch: number;
}

export interface DistilledMemory {
  title: string;
  summary: string;
  filesMentioned: string;
}

function memoryDbPath(stateDir: string): string {
  return join(stateDir, 'session-memories.db');
}

export function openMemoryDb(stateDir: string): DatabaseSync {
  mkdirSync(stateDir, { recursive: true });
  const db = new DatabaseSync(memoryDbPath(stateDir));
  db.exec(`
    PRAGMA busy_timeout=3000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_key TEXT NOT NULL,
      project_name TEXT NOT NULL,
      client TEXT NOT NULL,
      session_id TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      files_mentioned TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      created_epoch INTEGER NOT NULL,
      source_hash TEXT UNIQUE
    );
    CREATE TABLE IF NOT EXISTS memory_origins(
      memory_id INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
      client TEXT NOT NULL, session_hash TEXT NOT NULL, first_seen TEXT NOT NULL,
      PRIMARY KEY(memory_id,client,session_hash)
    );
    CREATE INDEX IF NOT EXISTS idx_memories_proj_epoch
      ON memories(project_key, created_epoch DESC);
    CREATE INDEX IF NOT EXISTS idx_memories_name_epoch
      ON memories(project_name, created_epoch DESC);
    CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
      project_name,
      title,
      summary,
      files_mentioned,
      content='memories',
      content_rowid='id',
      tokenize='trigram'
    );
    CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
      INSERT INTO memories_fts(rowid, project_name, title, summary, files_mentioned)
      VALUES (new.id, new.project_name, new.title, new.summary, new.files_mentioned);
    END;
    CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
      INSERT INTO memories_fts(memories_fts, rowid, project_name, title, summary, files_mentioned)
      VALUES ('delete', old.id, old.project_name, old.title, old.summary, old.files_mentioned);
    END;
    CREATE TRIGGER IF NOT EXISTS memories_au AFTER UPDATE ON memories BEGIN
      INSERT INTO memories_fts(memories_fts, rowid, project_name, title, summary, files_mentioned)
      VALUES ('delete', old.id, old.project_name, old.title, old.summary, old.files_mentioned);
      INSERT INTO memories_fts(rowid, project_name, title, summary, files_mentioned)
      VALUES (new.id, new.project_name, new.title, new.summary, new.files_mentioned);
    END;
  `);
  return db;
}

export function normalizeProjectTarget(
  cwd?: string,
  projectName?: string
): { projectKey: string; projectName: string } {
  const rawCwd = String(cwd || '').trim();
  if (rawCwd) {
    let resolvedPath = resolve(rawCwd);
    try {
      resolvedPath = realpathSync.native(resolvedPath);
    } catch {}
    const base = basename(resolvedPath);
    if (base && !NON_PROJECT_BASES.has(base.toLowerCase())) {
      return {
        projectKey: resolvedPath.toLowerCase(),
        projectName: projectName?.trim() || base,
      };
    }
  }
  const cleanName = String(projectName || '').trim() || 'general';
  return {
    projectKey: `name:${cleanName.toLowerCase()}`,
    projectName: cleanName,
  };
}

export function redactCredentials(text: string): string {
  return String(text || '')
    .replace(/-----BEGIN [\w ]*PRIVATE KEY-----[\s\S]*?(?:-----END [\w ]*PRIVATE KEY-----|$)/gi, '[已脱敏]')
    .split(/\r?\n/)
    .map((line) => (CREDENTIAL_RE.test(line) ? '[已脱敏]' : line))
    .join('\n');
}

function cleanTextForDistill(text: string): string {
  return redactCredentials(text)
    .replace(/```[\s\S]*?```/g, ' [代码] ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMentionedFiles(text: string): string[] {
  const matches = redactCredentials(text).match(FILE_PATH_RE) || [];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    const clean = m.replace(/^[.\\/]+/, '').replaceAll('\\', '/');
    const low = clean.toLowerCase();
    if (!seen.has(low)) {
      seen.add(low);
      unique.push(clean);
    }
    if (unique.length >= 6) break;
  }
  return unique;
}

function extractReplyCore(rawReply: string): string {
  const redacted = redactCredentials(rawReply).replace(/```[\s\S]*?```/g, ' [代码] ');
  const lines = redacted
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, '').replace(/^[-*•]\s*/, '').trim())
    .filter((l) => l.length >= 4 && l !== '[代码]');

  if (lines.length === 0) return '';

  const picked: string[] = [];
  for (const line of lines) {
    if (picked.join('；').length >= 190) break;
    picked.push(line);
  }
  return picked.join('；').replace(/\s+/g, ' ').trim().slice(0, 220);
}

function firstSentence(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const m = clean.match(/^.{4,}?[。！？!?；;\n]/);
  const candidate = m ? m[0].replace(/[。！？!?；;\n]+$/, '') : clean;
  return candidate.slice(0, maxLen).trim();
}

export function distillTurnMemory(request: string, reply: string): DistilledMemory | null {
  const cleanReq = cleanTextForDistill(request);
  const cleanRep = cleanTextForDistill(reply);

  if (cleanReq && STOP_CHITCHAT.has(cleanReq.toLowerCase()) && cleanRep.length < 60) {
    return null;
  }
  if (cleanReq.length < 2 && cleanRep.length < 20) {
    return null;
  }

  const files = extractMentionedFiles(`${request}\n${reply}`);
  const filesMentioned = files.join(', ');

  const title =
    firstSentence(cleanReq, 70) ||
    firstSentence(cleanRep, 70) ||
    '会话记录';

  const parts: string[] = [];
  if (cleanReq) {
    parts.push(`目的：${cleanReq.slice(0, 110)}`);
  }
  const repCore = extractReplyCore(reply) || cleanRep.slice(0, 220);
  if (repCore) {
    parts.push(`结论：${repCore}`);
  }
  if (filesMentioned) {
    parts.push(`涉及：${filesMentioned}`);
  }

  const summary = parts.join(' | ').slice(0, 360);
  if (!summary) return null;

  return { title, summary, filesMentioned };
}

// A second client may supply the same summary. Keep its attribution even
// when the existing source_hash prevents a second copy of the text.
function attribute(db:DatabaseSync,hash:string,client:string,session:string|undefined,at:string){
  db.prepare(`INSERT OR IGNORE INTO memory_origins
    SELECT id,?,?,? FROM memories WHERE source_hash=?`).run(client,session?createHash('sha256').update(session).digest('hex'):'',at,hash);
}

export function recordTurnMemory(
  stateDir: string,
  input: {
    cwd?: string;
    projectName?: string;
    client: string;
    sessionId?: string;
    request: string;
    reply: string;
    createdAt?: string;
    createdEpoch?: number;
  }
): { saved: boolean; title?: string; id?:number } {
  const distilled = distillTurnMemory(input.request, input.reply);
  if (!distilled) return { saved: false };

  const target = normalizeProjectTarget(input.cwd, input.projectName);
  const createdAt = input.createdAt || new Date().toISOString();
  const createdEpoch = input.createdEpoch ?? Date.now();
  const sourceHash = createHash('sha256')
    .update(`${target.projectKey}|${distilled.title}|${distilled.summary}`)
    .digest('hex')
    .slice(0, 24);

  const db = openMemoryDb(stateDir);
  try {
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO memories
          (project_key, project_name, client, session_id, title, summary, files_mentioned, created_at, created_epoch, source_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        target.projectKey,
        target.projectName,
        input.client || 'unknown',
        input.sessionId || '',
        distilled.title,
        distilled.summary,
        distilled.filesMentioned,
        createdAt,
        createdEpoch,
        sourceHash
      );
    attribute(db,sourceHash,input.client||'unknown',input.sessionId,createdAt);
    return { saved: Number(info.changes) > 0, title: distilled.title, id:info.changes?Number(info.lastInsertRowid):undefined };
  } finally {
    db.close();
  }
}

export function saveExplicitMemory(
  stateDir: string,
  input: {
    cwd?: string;
    projectName?: string;
    client?: string;
    sessionId?: string;
    title: string;
    summary: string;
    filesMentioned?: string;
    createdAt?: string;
    createdEpoch?: number;
    sourceKey?: string;
  },
  transaction?: DatabaseSync
): { saved: boolean; id?: number } {
  const cleanTitle = cleanTextForDistill(input.title).slice(0, 100);
  const cleanSummary = cleanTextForDistill(input.summary).slice(0, 420);
  if (!cleanTitle || !cleanSummary) return { saved: false };

  const target = normalizeProjectTarget(input.cwd, input.projectName);
  const createdAt = input.createdAt || new Date().toISOString();
  const createdEpoch = input.createdEpoch ?? Date.now();
  const filesMentioned = redactCredentials(input.filesMentioned || '').slice(0, 240);
  const sourceHash = createHash('sha256')
    .update(input.sourceKey || `${target.projectKey}|${cleanTitle}|${cleanSummary}`)
    .digest('hex')
    .slice(0, 24);

  const db = transaction ?? openMemoryDb(stateDir);
  try {
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO memories
          (project_key, project_name, client, session_id, title, summary, files_mentioned, created_at, created_epoch, source_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        target.projectKey,
        target.projectName,
        input.client || 'crossmem',
        input.sessionId || '',
        cleanTitle,
        cleanSummary,
        filesMentioned,
        createdAt,
        createdEpoch,
        sourceHash
      );
    attribute(db,sourceHash,input.client||'crossmem',input.sessionId,createdAt);
    return { saved: Number(info.changes) > 0, id: info.changes?Number(info.lastInsertRowid):undefined };
  } finally {
    if (!transaction) db.close();
  }
}

function mapRow(row: Record<string, unknown>): SessionMemoryRecord {
  return {
    id: Number(row.id),
    projectKey: String(row.project_key),
    projectName: String(row.project_name),
    client: String(row.client),
    sessionId: String(row.session_id),
    title: String(row.title),
    summary: String(row.summary),
    filesMentioned: String(row.files_mentioned || ''),
    createdAt: String(row.created_at),
    createdEpoch: Number(row.created_epoch),
  };
}

export function getRecentProjectMemories(
  stateDir: string,
  options: { projectKey?: string; projectName?: string; limit?: number; excludeSessionId?: string } = {}
): SessionMemoryRecord[] {
  const file = memoryDbPath(stateDir);
  if (!existsSync(file)) return [];

  const limit = Math.min(Math.max(options.limit ?? 4, 1), 20);
  const pKey = String(options.projectKey || '').trim().toLowerCase();
  const pName = String(options.projectName || '').trim().toLowerCase();
  const excl = String(options.excludeSessionId || '').trim();

  const db = new DatabaseSync(file, { readOnly: true });
  try {
    let rows: Record<string, unknown>[];
    if (pKey && pName) {
      rows = db
        .prepare(
          `SELECT * FROM memories
           WHERE (project_key = ? OR lower(project_name) = ?)
             AND (? = '' OR session_id <> ?)
           ORDER BY created_epoch DESC, id DESC
           LIMIT ?`
        )
        .all(pKey, pName, excl, excl, limit) as Record<string, unknown>[];
    } else if (pName) {
      rows = db
        .prepare(
          `SELECT * FROM memories
           WHERE lower(project_name) = ?
             AND (? = '' OR session_id <> ?)
           ORDER BY created_epoch DESC, id DESC
           LIMIT ?`
        )
        .all(pName, excl, excl, limit) as Record<string, unknown>[];
    } else {
      rows = db
        .prepare(
          `SELECT * FROM memories
           WHERE (? = '' OR session_id <> ?)
           ORDER BY created_epoch DESC, id DESC
           LIMIT ?`
        )
        .all(excl, excl, limit) as Record<string, unknown>[];
    }
    return rows.map(mapRow);
  } finally {
    db.close();
  }
}

export function searchSessionMemories(
  stateDir: string,
  query: string,
  options: { projectKey?: string; projectName?: string; limit?: number } = {}
): (SessionMemoryRecord & { score: number })[] {
  const file = memoryDbPath(stateDir);
  if (!existsSync(file)) return [];

  const clean = String(query || '').normalize('NFKC').trim();
  if (!clean || clean.length < 2 || clean.startsWith('/')) return [];
  if (STOP_CHITCHAT.has(clean.toLowerCase()) || STOP_CHITCHAT.has(clean)) return [];

  const terms = extractTerms(clean);
  if (terms.length === 0) return [];

  const limit = Math.min(Math.max(options.limit ?? 3, 1), 60);
  const pKey = String(options.projectKey || '').trim().toLowerCase();
  const pName = String(options.projectName || '').trim().toLowerCase();
  const trigramTerms = terms.filter((t) => t.length >= 3).slice(0, 6);
  const shortTerms = terms.filter((t) => t.length === 2).slice(0, 6);

  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const candidates = new Map<number, Record<string, unknown>>();

    if (trigramTerms.length > 0) {
      const ftsQuery = trigramTerms.map((t) => `"${t.replace(/"/g, '""')}"`).join(' OR ');
      try {
        const rows = db
          .prepare(
            `SELECT m.*, (-bm25(memories_fts, 1.5, 3.0, 2.0, 1.0)) AS fts_score
             FROM memories_fts
             JOIN memories m ON m.id = memories_fts.rowid
             WHERE memories_fts MATCH ?
             ORDER BY bm25(memories_fts, 1.5, 3.0, 2.0, 1.0)
             LIMIT ?`
          )
          .all(ftsQuery, Math.max(30,limit)) as Record<string, unknown>[];
        for (const r of rows) candidates.set(Number(r.id), r);
      } catch {}
    }

    if (shortTerms.length > 0 && candidates.size < Math.max(20,limit)) {
      const whereParts = shortTerms.map(() => '(lower(title) LIKE ? OR lower(summary) LIKE ?)');
      const params: string[] = [];
      for (const st of shortTerms) {
        const pat = `%${st.toLowerCase()}%`;
        params.push(pat, pat);
      }
      const rows = db
        .prepare(
          `SELECT *, 0.6 AS fts_score FROM memories
           WHERE ${whereParts.join(' OR ')}
           ORDER BY created_epoch DESC
           LIMIT ?`
        )
        .all(...params, Math.max(25,limit)) as Record<string, unknown>[];
      for (const r of rows) {
        const id = Number(r.id);
        if (!candidates.has(id)) candidates.set(id, r);
      }
    }

    if (candidates.size === 0) return [];

    const scored: (SessionMemoryRecord & { score: number })[] = [];
    for (const r of candidates.values()) {
      const rec = mapRow(r);
      const hayTitle = rec.title.toLowerCase();
      const hayBody = `${rec.summary} ${rec.filesMentioned}`.toLowerCase();
      let termScore = 0;
      for (const t of terms) {
        const tl = t.toLowerCase();
        if (hayTitle.includes(tl)) termScore += t.length >= 3 ? 2.5 : 1.8;
        else if (hayBody.includes(tl)) termScore += t.length >= 3 ? 1.4 : 1.0;
      }
      if (termScore <= 0) continue;

      const sameProj =
        (pKey && rec.projectKey === pKey) ||
        (pName && rec.projectName.toLowerCase() === pName);
      const projBoost = sameProj ? 2.0 : 0;
      const ftsNorm = Math.min(Number(r.fts_score || 0), 10) * 0.2;
      const total = Number((termScore + ftsNorm + projBoost).toFixed(2));
      scored.push({ ...rec, score: total });
    }

    scored.sort((a, b) => b.score - a.score || b.createdEpoch - a.createdEpoch);
    return scored.slice(0, limit);
  } finally {
    db.close();
  }
}

export function countSessionMemories(stateDir: string): { total: number; projects: number } {
  const file = memoryDbPath(stateDir);
  if (!existsSync(file)) return { total: 0, projects: 0 };
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const row = db
      .prepare('SELECT COUNT(*) AS total, COUNT(DISTINCT project_name) AS projects FROM memories')
      .get() as { total: number; projects: number };
    return { total: Number(row?.total || 0), projects: Number(row?.projects || 0) };
  } finally {
    db.close();
  }
}
