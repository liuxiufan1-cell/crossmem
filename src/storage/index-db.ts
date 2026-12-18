import {collapseHits} from './identity.js';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import {withSyncLock} from './fs-utils.js';
import { join, relative, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CrossmemConfig } from '../config/schema.js';
import { defaultSnapshotPath, readSnapshotTurns } from '../storage/snapshot.js';
import { parseMarkdownNote, type EvidenceStatus } from '../storage/vault.js';
import {
  expandSynonyms,
  extractTerms,
  GENERIC_NOISE_TERMS,
  STOP_CHITCHAT,
  truncateText,
} from '../search/ranker.js';

interface DocRecord {
  id: string;
  title: string;
  relPath: string;
  sourceType: string;
  evidenceStatus: EvidenceStatus;
  weight: number;
  body: string;
  summary: string;
}

export interface SearchHit {
  title: string;
  relPath: string;
  sourceType: string;
  evidenceStatus: EvidenceStatus;
  summary: string;
  score: number;
}

export interface HistoryHit {
  id: string;
  convId: string;
  convTitle: string;
  createdAt: string;
  question: string;
  answer: string;
  score: number;
}

export interface BuildIndexResult {
  dbPath: string;
  docCount: number;
  convTurnCount: number;
  elapsedMs: number;
}

export function indexDbPath(config: CrossmemConfig): string {
  return join(config.stateDir, 'kb-index.db');
}

function walkMarkdownFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      walkMarkdownFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(full);
    }
  }
  return out;
}

function classifySourceType(config: CrossmemConfig, relPath: string): { sourceType: string; weight: number } {
  const norm = relPath.replaceAll('\\', '/');
  if (norm.startsWith(`${config.layout.handbooks}/`)) return { sourceType: 'handbook', weight: 1.3 };
  if (norm.startsWith(`${config.layout.projects}/`)) return { sourceType: 'project', weight: 1.25 };
  if (norm.startsWith(`${config.layout.notes}/`)) return { sourceType: 'note', weight: 1.2 };
  if (norm.startsWith(`${config.layout.inbox}/`)) return { sourceType: 'inbox', weight: 1.05 };
  if (norm.startsWith(`${config.layout.knowledge}/`)) return { sourceType: 'knowledge', weight: 1.0 };
  return { sourceType: 'other', weight: 0.9 };
}

function collectVaultDocs(config: CrossmemConfig, onlyFile?: string): DocRecord[] {
  const vaultRoot = resolve(config.vaultDir);
  if (!existsSync(vaultRoot)) return [];
  const files = onlyFile ? [onlyFile] : walkMarkdownFiles(vaultRoot);
  const docs: DocRecord[] = [];

  for (const fullPath of files) {
    try {
      const st = statSync(fullPath);
      if (st.size === 0 || st.size > 512 * 1024) continue;
      const relPath = relative(vaultRoot, fullPath).replaceAll('\\', '/');
      const raw = readFileSync(fullPath, 'utf8');
      const parsed = parseMarkdownNote(raw, relPath);
      if (parsed.evidenceStatus === 'archived') continue;

      const { sourceType, weight } = classifySourceType(config, relPath);
      if (sourceType === 'handbook') {
        const baseName = relPath.split('/').at(-1) || '';
        if (baseName === '目录.md' || baseName.toLowerCase() === 'readme.md') continue;
        const sections = parsed.doc.content.split(/\r?\n(?=##\s+)/);
        sections.forEach((sec, idx) => {
          const h2 = sec.match(/^##\s+(.+)$/m);
          const headingText = h2 ? h2[1].trim() : '';
          const secTitle = headingText ? `${parsed.doc.title} · ${headingText}` : parsed.doc.title;
          const cleanSec = sec.replace(/^#+\s+.*$/gm, '').replace(/\s+/g, ' ').trim();
          if (cleanSec.length < 30) return;
          docs.push({
            id: `${relPath}#${idx}:${headingText || 'intro'}`,
            title: secTitle,
            relPath,
            sourceType,
            evidenceStatus: parsed.evidenceStatus,
            weight,
            body: cleanSec.slice(0, 4000),
            summary: truncateText(cleanSec, 240),
          });
        });
        continue;
      }

      const bodyClean = parsed.doc.content.replace(/\s+/g, ' ').trim();
      if (!bodyClean) continue;
      const summary = truncateText(parsed.doc.summary || bodyClean, 240);
      docs.push({
        id: relPath,
        title: parsed.doc.title,
        relPath,
        sourceType,
        evidenceStatus: parsed.evidenceStatus,
        weight,
        body: bodyClean.slice(0, 8000),
        summary,
      });
    } catch {
      // Skip unreadable or malformed file
    }
  }
  return docs;
}

// Lock the entire scan/publish cycle, not just the outgoing database. An
// incremental commit must not disappear when another process swaps the index.
function withIndexWriter<T>(config:CrossmemConfig,fn:()=>T){
  mkdirSync(config.stateDir,{recursive:true});
  return withSyncLock(join(config.stateDir,'kb-index-writer.db'),fn);
}

// Stage saves should not rescan the whole vault and conversation snapshot.
export function indexOutcome(config:CrossmemConfig,fullPath:string,archive=false) {
  return withIndexWriter(config,()=>updateOutcome(config,fullPath,archive));
}

function updateOutcome(config:CrossmemConfig,fullPath:string,archive:boolean) {
  const [doc]=archive?[]:collectVaultDocs(config,fullPath);
  if(!archive&&!doc)throw new Error('Task note could not be indexed.');
  const id=doc?.id??relative(config.vaultDir,fullPath).replaceAll('\\','/');
  const file=indexDbPath(config);
  if(!existsSync(file))rebuildIndex(config);
  const db=new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE');
    const prev=db.prepare('SELECT rowid,title,body FROM docs WHERE id=?').get(id);
    if(prev){
      db.prepare("INSERT INTO docs_fts(docs_fts,rowid,title,body) VALUES('delete',?,?,?)")
        .run(prev.rowid,prev.title,prev.body);
      db.prepare('DELETE FROM docs WHERE id=?').run(id);
    }
    if(doc){
      const result=db.prepare('INSERT INTO docs (id,title,rel_path,source_type,evidence_status,weight,body,summary) VALUES(?,?,?,?,?,?,?,?)')
        .run(doc.id,doc.title,doc.relPath,doc.sourceType,doc.evidenceStatus,doc.weight,doc.body,doc.summary);
      db.prepare('INSERT INTO docs_fts(rowid,title,body) VALUES(?,?,?)').run(result.lastInsertRowid,doc.title,doc.body);
    }
    db.exec("UPDATE meta SET value=(SELECT count(*) FROM docs) WHERE key='doc_count'; COMMIT");
  } finally {db.close();}
}

export function buildLocalIndex(config: CrossmemConfig): BuildIndexResult {
  return withIndexWriter(config,()=>rebuildIndex(config));
}

function rebuildIndex(config: CrossmemConfig): BuildIndexResult {
  const start = Date.now();
  const dbPath = indexDbPath(config);
  const tmpDb = `${dbPath}.${process.pid}.${Date.now()}.tmp`;

  const docs = collectVaultDocs(config);
  const turns = readSnapshotTurns(defaultSnapshotPath(config.stateDir));

  writeFileSync(tmpDb,'',{flag:'wx',mode:0o600});
  try {
    populateIndex(tmpDb,docs,turns);
    renameSync(tmpDb, dbPath);
  } catch (error) {
    try { unlinkSync(tmpDb); } catch {}
    throw error;
  }
  return {
    dbPath,
    docCount: docs.length,
    convTurnCount: turns.length,
    elapsedMs: Date.now() - start,
  };
}

function populateIndex(tmpDb:string,docs:DocRecord[],turns:ReturnType<typeof readSnapshotTurns>){
  const db = new DatabaseSync(tmpDb);
  try {
    db.exec(`
      PRAGMA journal_mode=OFF;
      PRAGMA synchronous=OFF;
      CREATE TABLE docs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        rel_path TEXT NOT NULL,
        source_type TEXT NOT NULL,
        evidence_status TEXT NOT NULL,
        weight REAL NOT NULL,
        body TEXT NOT NULL,
        summary TEXT NOT NULL
      );
      CREATE VIRTUAL TABLE docs_fts USING fts5(
        title,
        body,
        content='docs',
        content_rowid='rowid',
        tokenize='trigram'
      );
      CREATE TABLE conv_turns (
        id TEXT PRIMARY KEY,
        conv_id TEXT NOT NULL,
        conv_title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        summary TEXT NOT NULL
      );
      CREATE VIRTUAL TABLE conv_fts USING fts5(
        conv_title,
        question,
        answer,
        content='conv_turns',
        content_rowid='rowid',
        tokenize='trigram'
      );
      CREATE TABLE meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    const insertDoc = db.prepare(
      'INSERT INTO docs (id, title, rel_path, source_type, evidence_status, weight, body, summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const insertTurn = db.prepare(
      'INSERT INTO conv_turns (id, conv_id, conv_title, created_at, question, answer, summary) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );

    db.exec('BEGIN');
    for (const d of docs) {
      insertDoc.run(d.id, d.title, d.relPath, d.sourceType, d.evidenceStatus, d.weight, d.body, d.summary);
    }
    for (const t of turns) {
      insertTurn.run(t.id, t.convId, t.convTitle, t.createdAt, t.question, t.answer, truncateText(t.answer, 220));
    }
    db.exec("INSERT INTO docs_fts(docs_fts) VALUES('rebuild')");
    db.exec("INSERT INTO conv_fts(conv_fts) VALUES('rebuild')");
    const insertMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    insertMeta.run('built_at', new Date().toISOString());
    insertMeta.run('doc_count', String(docs.length));
    insertMeta.run('conv_turn_count', String(turns.length));
    db.exec('COMMIT');
  } finally {
    db.close();
  }
}

function evidenceMultiplier(status: string, sourceType: string): number {
  if (status === 'verified') return 1.5;
  if (sourceType === 'handbook' || sourceType === 'project') return 1.3;
  return 0.9;
}

export function searchLocalKnowledge(
  config: CrossmemConfig,
  query: string,
  options: { limit?: number; allowShortQuery?: boolean; projectName?: string; maxChars?: number } = {}
): SearchHit[] {
  const limit = options.limit ?? config.search.defaultLimit;
  const maxChars = options.maxChars ?? config.search.maxCharsPerItem;
  const clean = String(query || '').normalize('NFKC').trim();
  const minLen = options.allowShortQuery ? 2 : 4;
  if (!clean || clean.length < minLen || clean.startsWith('/')) return [];
  if (STOP_CHITCHAT.has(clean.toLowerCase()) || STOP_CHITCHAT.has(clean)) return [];

  const dbPath = indexDbPath(config);
  if (!existsSync(dbPath)) return [];

  const baseTerms = extractTerms(clean);
  if (baseTerms.length === 0) return [];
  const { primary, expanded } = expandSynonyms(baseTerms, config.synonyms);
  const projectName = String(options.projectName || '').trim().toLowerCase();

  const candidateLimit=Math.max(40,Math.min(60,limit));
  const trigramTerms = expanded.filter((t) => t.length >= 3).slice(0, 8);
  const shortTerms = expanded.filter((t) => t.length === 2).slice(0, 8);

  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const candidates = new Map<string, any>();

    if (trigramTerms.length > 0) {
      const ftsQuery = trigramTerms.map((t) => `"${t.replace(/"/g, '""')}"`).join(' OR ');
      try {
        const rows = db.prepare(`
          SELECT d.id, d.title, d.rel_path, d.source_type, d.evidence_status, d.weight, d.summary, d.body,
                 (-bm25(docs_fts, 4.0, 1.0)) AS fts_score
          FROM docs_fts
          JOIN docs d ON d.rowid = docs_fts.rowid
          WHERE docs_fts MATCH ? AND d.evidence_status <> 'archived'
          ORDER BY bm25(docs_fts, 4.0, 1.0)
          LIMIT ?
        `).all(ftsQuery,candidateLimit);
        for (const r of rows) candidates.set(String(r.id), r);
      } catch {}
    }

    if (shortTerms.length > 0 && candidates.size < Math.max(25,limit)) {
      const nonGenericPrimary = primary.filter((t) => t.length === 2 && !GENERIC_NOISE_TERMS.has(t.toLowerCase()));
      if (nonGenericPrimary.length >= 2) {
        const andTerms = nonGenericPrimary.slice(0, 3);
        const andWhere = andTerms.map(() => '(lower(title) LIKE ? OR lower(body) LIKE ?)');
        const andParams: string[] = [];
        for (const st of andTerms) {
          const pat = `%${st.toLowerCase()}%`;
          andParams.push(pat, pat);
        }
        const andRows = db.prepare(`
          SELECT id, title, rel_path, source_type, evidence_status, weight, summary, body, 1.5 AS fts_score
          FROM docs
          WHERE evidence_status <> 'archived' AND ${andWhere.join(' AND ')}
          ORDER BY weight DESC
          LIMIT ?
        `).all(...andParams,Math.max(25,limit));
        for (const r of andRows) if (!candidates.has(String(r.id))) candidates.set(String(r.id), r);
      }

      const titleWhere = shortTerms.map(() => 'lower(title) LIKE ?');
      const titleParams = shortTerms.map((st) => `%${st.toLowerCase()}%`);
      const titleRows = db.prepare(`
        SELECT id, title, rel_path, source_type, evidence_status, weight, summary, body, 1.0 AS fts_score
        FROM docs
        WHERE evidence_status <> 'archived' AND (${titleWhere.join(' OR ')})
        ORDER BY weight DESC
        LIMIT ?
      `).all(...titleParams,Math.max(30,limit));
      for (const r of titleRows) if (!candidates.has(String(r.id))) candidates.set(String(r.id), r);

      if (candidates.size < Math.max(25,limit)) {
        const bodyWhere = shortTerms.map(() => '(lower(title) LIKE ? OR lower(body) LIKE ?)');
        const bodyParams: string[] = [];
        for (const st of shortTerms) {
          const pat = `%${st.toLowerCase()}%`;
          bodyParams.push(pat, pat);
        }
        const rows = db.prepare(`
          SELECT id, title, rel_path, source_type, evidence_status, weight, summary, body, 0.5 AS fts_score
          FROM docs
          WHERE evidence_status <> 'archived' AND (${bodyWhere.join(' OR ')})
          ORDER BY weight DESC
          LIMIT ?
        `).all(...bodyParams,Math.max(35,limit));
        for (const r of rows) if (!candidates.has(String(r.id))) candidates.set(String(r.id), r);
      }
    }

    if (candidates.size === 0) return [];

    const primaryLow = new Set(primary.map((t) => t.toLowerCase()));
    const scored: SearchHit[] = [];

    for (const doc of candidates.values()) {
      const titleLow = String(doc.title || '').toLowerCase();
      const bodyLow = String(doc.body || '').toLowerCase();
      let titleHits = 0;
      let bodyHits = 0;
      let domainHits = 0;
      let charWeight = 0;

      for (const term of expanded) {
        const tl = term.toLowerCase();
        const isGeneric = GENERIC_NOISE_TERMS.has(tl);
        const isPrimary = primaryLow.has(tl);
        const synFactor = isPrimary ? 1.0 : 0.85;
        if (titleLow.includes(tl)) {
          titleHits++;
          if (!isGeneric) domainHits++;
          charWeight += (isGeneric ? 0.3 : tl.length >= 3 ? 3.2 : 2.4) * synFactor;
        } else if (bodyLow.includes(tl)) {
          bodyHits++;
          if (!isGeneric) domainHits++;
          charWeight += (isGeneric ? 0.3 : tl.length >= 3 ? 1.5 : 1.1) * synFactor;
        }
      }

      const uniqueHits = titleHits + bodyHits;
      const hasKanaBodyHit =
        bodyHits >= 1 && expanded.some((t) => /[\u3040-\u30ff]{2,}/.test(t) && bodyLow.includes(t.toLowerCase()));
      const isCurrentProject =
        Boolean(projectName) &&
        (titleLow.includes(projectName) || String(doc.rel_path || '').toLowerCase().includes(projectName));

      if (domainHits === 0 && !isCurrentProject) continue;
      if (!options.allowShortQuery && titleHits === 0 && uniqueHits < 2 && !hasKanaBodyHit && !isCurrentProject) continue;

      const ftsNorm = Math.min(Number(doc.fts_score || 0), 12) * 0.25;
      const multiHitBonus = uniqueHits >= 2 ? Math.min((uniqueHits - 1) * 1.1, 3.3) : 0;
      const projectBoost = isCurrentProject ? 2.5 : 0;
      const trustBoost = evidenceMultiplier(String(doc.evidence_status), String(doc.source_type));

      const finalScore =
        (charWeight + ftsNorm + multiHitBonus + (hasKanaBodyHit ? 1.5 : 0)) *
          Number(doc.weight || 1.0) *
          trustBoost +
        projectBoost;

      const minThreshold =
        options.allowShortQuery && domainHits >= 1
          ? 1.8
          : titleHits > 0 || hasKanaBodyHit || isCurrentProject
            ? 2.8
            : 4.0;
      if (finalScore < minThreshold) continue;

      scored.push({
        title: String(doc.title),
        relPath: String(doc.rel_path),
        sourceType: String(doc.source_type),
        evidenceStatus: String(doc.evidence_status) as EvidenceStatus,
        summary: truncateText(String(doc.summary || doc.body || ''), Math.min(maxChars, 260)),
        score: Number(finalScore.toFixed(2)),
      });
    }

    scored.sort((a, b) => b.score - a.score);
    return collapseHits(config,scored).slice(0,limit);
  } finally {
    db.close();
  }
}

export function searchLocalHistory(
  config: CrossmemConfig,
  query: string,
  limit = 5,
  maxChars = 600
): HistoryHit[] {
  const clean = String(query || '').normalize('NFKC').trim();
  if (!clean || clean.length < 2) return [];
  const dbPath = indexDbPath(config);
  if (!existsSync(dbPath)) return [];

  const terms = extractTerms(clean);
  if (terms.length === 0) return [];
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const trigramTerms = terms.filter((t) => t.length >= 3).slice(0, 6);
    const shortTerms = terms.filter((t) => t.length === 2).slice(0, 6);
    const candidates = new Map<string, any>();

    if (trigramTerms.length > 0) {
      const ftsQuery = trigramTerms.map((t) => `"${t.replace(/"/g, '""')}"`).join(' OR ');
      try {
        const rows = db.prepare(`
          SELECT c.id, c.conv_id, c.conv_title, c.created_at, c.question, c.answer,
                 (-bm25(conv_fts, 2.5, 2.0, 1.0)) AS fts_score
          FROM conv_fts
          JOIN conv_turns c ON c.rowid = conv_fts.rowid
          WHERE conv_fts MATCH ?
          ORDER BY bm25(conv_fts, 2.5, 2.0, 1.0)
          LIMIT 40
        `).all(ftsQuery);
        for (const r of rows) candidates.set(String(r.id), r);
      } catch {}
    }

    if (shortTerms.length > 0 && candidates.size < 25) {
      const whereParts = shortTerms.map(() => '(lower(conv_title) LIKE ? OR lower(question) LIKE ? OR lower(answer) LIKE ?)');
      const params: string[] = [];
      for (const st of shortTerms) {
        const pat = `%${st.toLowerCase()}%`;
        params.push(pat, pat, pat);
      }
      const rows = db.prepare(`
        SELECT id, conv_id, conv_title, created_at, question, answer, 0.5 AS fts_score
        FROM conv_turns
        WHERE ${whereParts.join(' OR ')}
        ORDER BY created_at DESC
        LIMIT 30
      `).all(...params);
      for (const r of rows) if (!candidates.has(String(r.id))) candidates.set(String(r.id), r);
    }

    const out: HistoryHit[] = [];
    for (const r of candidates.values()) {
      const hay = `${r.conv_title || ''} ${r.question || ''} ${r.answer || ''}`.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (hay.includes(t.toLowerCase())) score += t.length >= 3 ? 1.5 : 1.0;
      }
      if (score <= 0) continue;
      out.push({
        id: String(r.id),
        convId: String(r.conv_id),
        convTitle: String(r.conv_title),
        createdAt: String(r.created_at),
        question: truncateText(String(r.question), Math.min(maxChars, 320)),
        answer: truncateText(String(r.answer), maxChars),
        score: Number(score.toFixed(2)),
      });
    }
    out.sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));
    return out.slice(0, limit);
  } finally {
    db.close();
  }
}
