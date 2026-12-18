import {readIdentities} from './identity-db.js';
import { development } from '../config/loader.js';
import { randomUUID } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { parseDocument, stringify } from 'yaml';
import type { CrossmemConfig } from '../config/schema.js';
import { atomicWrite, backupPreimage, docHash, exists, sha256, withLock } from './fs-utils.js';

export type EvidenceStatus = 'verified' | 'unverified' | 'archived';

export interface NoteDoc {
  title: string;
  content: string;
  summary: string;
  tags: string[];
}

export interface ParsedNote {
  globalId?:string;
  id: string;
  relPath: string;
  raw: string;
  meta: Record<string, unknown>;
  doc: NoteDoc;
  evidenceStatus: EvidenceStatus;
  suffix: string;
}

const GENERATED_MARKER = '<!-- crossmem:generated -->';
const LEGACY_MARKER = '<!-- pks:generated -->';

export function normalizeTags(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  const arr = typeof value === 'string' ? [value] : value;
  if (!Array.isArray(arr) || arr.some((x) => typeof x !== 'string')) return [];
  return [...new Set(arr.map((x) => x.trim()).filter(Boolean))].sort();
}

export function normalizeRelPath(relPath: string): string {
  const cleaned = String(relPath || '').replaceAll('\\', '/').replace(/^\/+/, '').trim();
  if (!cleaned || cleaned.split('/').some((seg) => seg === '..' || seg === '.' || !seg)) {
    throw new Error('Invalid relative note path');
  }
  return cleaned.endsWith('.md') ? cleaned : `${cleaned}.md`;
}

export async function resolveSafeVaultPath(vaultDir: string, relPath: string): Promise<{ relPath: string; fullPath: string }> {
  const rel = normalizeRelPath(relPath);
  const vaultRoot = resolve(vaultDir);
  const full = resolve(vaultRoot, rel);
  if (!full.startsWith(vaultRoot + sep)) {
    throw new Error('Path traversal rejected: must stay inside vaultDir');
  }
  let cursor = vaultRoot;
  for (const seg of rel.split('/')) {
    cursor = join(cursor, seg);
    if (await exists(cursor)) {
      const st = await lstat(cursor);
      if (st.isSymbolicLink()) {
        throw new Error('Symbolic link path is not allowed');
      }
    }
  }
  return { relPath: rel, fullPath: full };
}

function normalizeEvidenceStatus(val: unknown): EvidenceStatus {
  if (val === 'verified' || val === 'archived') return val;
  return 'unverified';
}

export function parseMarkdownNote(raw: string, relPath: string): ParsedNote {
  let meta: Record<string, unknown> = {};
  let body = raw.replace(/\r\n/g, '\n').trim();

  if (raw.startsWith('---\n') || raw.startsWith('---\r\n')) {
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if (!m) throw new Error('Invalid YAML frontmatter');
    if (m[1].length > 32768) throw new Error('Frontmatter exceeds 32KB limit');
    const parsed = parseDocument(m[1], { uniqueKeys: true });
    if (parsed.errors.length > 0) throw new Error('Malformed YAML frontmatter');
    const js = parsed.toJS({ maxAliasCount: 20 });
    if (js && typeof js === 'object' && !Array.isArray(js)) {
      meta = js as Record<string, unknown>;
    }
    body = raw.slice(m[0].length).replace(/\r\n/g, '\n').trim();
  }

  let suffix = '';
  for (const marker of [GENERATED_MARKER, LEGACY_MARKER]) {
    const idx = body.indexOf(marker);
    if (idx >= 0) {
      suffix = body.slice(idx);
      body = body.slice(0, idx).trim();
      break;
    }
  }

  let title = typeof meta.title === 'string' ? meta.title.trim() : '';
  const heading = body.match(/^# ([^\n]+)(?:\n|$)/);
  if (heading) {
    if (!title) title = heading[1].trim();
    body = body.slice(heading[0].length).trim();
  }
  if (!title) {
    title = relPath.split('/').at(-1)!.replace(/\.md$/i, '');
  }

  const id = String(meta.knowledge_id ?? meta.id ?? 'local-'+sha256(relPath));
  const doc: NoteDoc = {
    title,
    content: body,
    summary: typeof meta.summary === 'string' ? meta.summary : '',
    tags: normalizeTags(meta.manual_tags ?? meta.tags),
  };

  return {
    id,
    relPath,
    raw,
    meta,
    doc,
    evidenceStatus: normalizeEvidenceStatus(meta.evidence_status),
    suffix,
  };
}

export function renderMarkdownNote(meta: Record<string, unknown>, doc: NoteDoc, suffix = ''): string {
  const cleanMeta: Record<string, unknown> = {
    ...meta,
    title: doc.title,
    summary: doc.summary,
    tags: doc.tags,
    content_hash: docHash(doc),
  };
  const yamlBlock = stringify(cleanMeta, { lineWidth: 0 }).trimEnd();
  const safeTitle = doc.title.replace(/[\r\n]/g, ' ').trim();
  const parts = [`---\n${yamlBlock}\n---\n\n# ${safeTitle}\n\n${doc.content.trim()}`];
  if (suffix.trim()) {
    parts.push(`\n${suffix.trim()}`);
  }
  return parts.join('\n') + '\n';
}

export interface WriteNoteInput {
  path: string;
  content: string;
  title?: string;
  summary?: string;
  tags?: string[];
  mode?: 'overwrite' | 'append';
  evidenceStatus?: EvidenceStatus;
  extraMeta?: Record<string, unknown>;
}

export function checkDevelopmentWrite(config: CrossmemConfig, fullPath: string) {
  if (development && !relative(development.vaultDir,config.vaultDir) &&
      !fullPath.startsWith(resolve(config.vaultDir,development.partition)+sep)) {
    throw new Error('Dev writes are limited to the development partition.');
  }
}

export async function writeVaultNote(
  config: CrossmemConfig,
  input: WriteNoteInput,
  expectedRaw?: string
): Promise<{ relPath: string; knowledgeId: string; mode: 'overwrite' | 'append'; evidenceStatus: EvidenceStatus }> {
  return withLock(config.stateDir, () => writeNoteLocked(config,input,expectedRaw), 'vault-write.lock');
}

async function writeNoteLocked(config: CrossmemConfig, input: WriteNoteInput, expectedRaw?: string) {
  const mode = input.mode ?? 'overwrite';
  const { relPath, fullPath } = await resolveSafeVaultPath(config.vaultDir, input.path);
  checkDevelopmentWrite(config,fullPath);
  const preimagesDir = join(config.stateDir, 'sync-preimages');
  const existingRaw = (await exists(fullPath)) ? await readFile(fullPath, 'utf8') : null;
  if (expectedRaw !== undefined && existingRaw !== expectedRaw) {
    throw new Error('Note changed since reading. Reload it before retrying.');
  }
  if (existingRaw !== null) {
    await backupPreimage(preimagesDir, existingRaw);
  }

  const existingParsed = existingRaw !== null ? parseMarkdownNote(existingRaw, relPath) : null;
  const knowledgeId = String(existingParsed?.meta.knowledge_id ?? existingParsed?.meta.id ?? randomUUID());
  const evidenceStatus = input.evidenceStatus ?? existingParsed?.evidenceStatus ?? 'unverified';

  const cleanBody =
    mode === 'append' && existingParsed
      ? `${existingParsed.doc.content.trim()}\n\n${input.content.trim()}`.trim()
      : input.content.replace(/^# [^\n]+\n+/, '').trim();

  const noteTitle =
    input.title?.trim() ||
    existingParsed?.doc.title ||
    relPath.split('/').at(-1)!.replace(/\.md$/i, '');

  const doc: NoteDoc = {
    title: noteTitle,
    content: cleanBody,
    summary: input.summary ?? existingParsed?.doc.summary ?? '',
    tags: normalizeTags(
      mode === 'append' && existingParsed && input.tags?.length
        ? [...existingParsed.doc.tags, ...input.tags]
        : (input.tags ?? existingParsed?.doc.tags ?? [])
    ),
  };

  const meta: Record<string, unknown> = {
    ...(existingParsed?.meta ?? {}),
    ...(input.extraMeta ?? {}),
    knowledge_id: knowledgeId,
    evidence_status: evidenceStatus,
  };

  const rendered = renderMarkdownNote(meta, doc, existingParsed?.suffix ?? '');
  await atomicWrite(fullPath, rendered);

  return { relPath, knowledgeId, mode, evidenceStatus };
}

export async function readVaultNote(config: CrossmemConfig, relInput: string): Promise<ParsedNote> {
  const { relPath, fullPath } = await resolveSafeVaultPath(config.vaultDir, relInput);
  const raw = await readFile(fullPath, 'utf8');
  const note=parseMarkdownNote(raw,relPath);
  if(!note.meta.knowledge_id&&!note.meta.id)note.id='local-'+sha256(join(resolve(config.vaultDir),relPath));
  let db;
  try{
    db=readIdentities(config);
    const match=db?.prepare("SELECT id FROM objects WHERE kind='note' AND locator=? AND live=1").get(relPath);
    if(match)note.globalId=String(match.id);
  }catch{ /* The original note is readable even if its derived catalog is offline. */ }
  finally{db?.close();}
  return note;
}

export async function listVaultNotes(
  config: CrossmemConfig,
  sectionDir = '',
  limit = 100
): Promise<{ path: string; size: number }[]> {
  const vaultRoot = resolve(config.vaultDir);
  const startDir = sectionDir ? resolve(vaultRoot, sectionDir) : vaultRoot;
  if (!startDir.startsWith(vaultRoot)) {
    throw new Error('Section path traversal rejected');
  }
  if (!(await exists(startDir))) return [];

  const out: { path: string; size: number }[] = [];
  async function walk(dir: string): Promise<void> {
    if (out.length >= limit) return;
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (out.length >= limit) break;
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const st = await lstat(full);
        out.push({ path: relative(vaultRoot, full).replaceAll('\\', '/'), size: st.size });
      }
    }
  }
  await walk(startDir);
  return out;
}
