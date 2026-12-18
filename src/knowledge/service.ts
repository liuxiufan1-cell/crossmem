import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import type { CrossmemConfig } from '../config/schema.js';
import { truncateText } from '../search/ranker.js';
import { buildLocalIndex, searchLocalKnowledge } from '../storage/index-db.js';
import { atomicWrite } from '../storage/fs-utils.js';
import { readVaultNote, writeVaultNote, type EvidenceStatus } from '../storage/vault.js';

const SYSTEM_DIRS = new Set(['windows', 'program files', 'program files (x86)', 'programdata', 'system32', 'users', 'temp', 'tmp']);
const PROJECT_MARKERS = ['.git', 'package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'ProjectSettings'];

export interface ProjectInfo {
  projectName: string;
  safeName: string;
  cwd: string;
  markers: string[];
}

export function detectProject(cwd: string): ProjectInfo | null {
  if (!cwd) return null;
  const full = resolve(cwd);
  if (!existsSync(full)) return null;
  const base = basename(full);
  if (!base || SYSTEM_DIRS.has(base.toLowerCase())) return null;
  const markers = PROJECT_MARKERS.filter((m) => existsSync(join(full, m)));
  if (markers.length === 0) return null;
  return {
    projectName: base,
    safeName: base.replace(/[<>:"/\\|?*\s]+/g, '_'),
    cwd: full,
    markers,
  };
}

export function ensureProjectProfile(
  config: CrossmemConfig,
  cwd: string
): { created: boolean; relPath: string; projectName: string } | null {
  const info = detectProject(cwd);
  if (!info) return null;
  const relPath = `${config.layout.projects}/${info.safeName}.md`;
  const fullPath = join(config.vaultDir, relPath);
  if (existsSync(fullPath)) {
    return { created: false, relPath, projectName: info.projectName };
  }

  mkdirSync(join(config.vaultDir, config.layout.projects), { recursive: true });
  const now = new Date().toISOString().slice(0, 10);
  const content = [
    '---',
    `title: "项目档案：${info.projectName}"`,
    `evidence_status: verified`,
    `project_name: ${JSON.stringify(info.projectName)}`,
    `created_at: "${now}"`,
    '---',
    '',
    `# 项目档案：${info.projectName}`,
    '',
    `- **工作区路径**：\`${info.cwd.replaceAll('\\', '/')}\``,
    `- **技术特征**：${info.markers.join(', ')}`,
    '',
  ].join('\n');
  writeFileSync(fullPath, content, 'utf8');
  return { created: true, relPath, projectName: info.projectName };
}

export async function verifyKnowledgeNote(
  config: CrossmemConfig,
  relPath: string,
  verificationNote = ''
): Promise<{ relPath: string; knowledgeId: string; evidenceStatus: EvidenceStatus; verifiedAt: string }> {
  const existing = await readVaultNote(config, relPath);
  const verifiedAt = new Date().toISOString();
  const extraMeta: Record<string, unknown> = {
    verified_at: verifiedAt,
  };
  if (verificationNote.trim()) {
    extraMeta.verification_note = verificationNote.trim();
  }

  const res = await writeVaultNote(config, {
    path: existing.relPath,
    content: existing.doc.content,
    title: existing.doc.title,
    summary: existing.doc.summary,
    tags: existing.doc.tags,
    mode: 'overwrite',
    evidenceStatus: 'verified',
    extraMeta,
  }, existing.raw);

  buildLocalIndex(config);
  return {
    relPath: res.relPath,
    knowledgeId: res.knowledgeId,
    evidenceStatus: res.evidenceStatus,
    verifiedAt,
  };
}

export async function ingestKnowledgeNote(
  config: CrossmemConfig,
  input: {
    title: string;
    category: string;
    content: string;
    summary?: string;
    tags?: string[];
    source?: string;
    verified?: boolean;
  }
): Promise<{ relPath: string; knowledgeId: string; evidenceStatus: EvidenceStatus }> {
  const safeTitle = input.title
    .replace(/[<>:"/\\|?*\r\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'untitled-note';
  const safeCat = input.category.replace(/[^a-zA-Z0-9_-]/g, '_') || 'general';
  const relPath = `${config.layout.notes}/${safeCat}/${safeTitle}.md`;
  const body = input.source?.trim()
    ? `${input.content.trim()}\n\n> 来源：${input.source.trim()}`
    : input.content.trim();

  const res = await writeVaultNote(config, {
    path: relPath,
    title: input.title.trim(),
    content: body,
    summary: input.summary?.trim() || truncateText(input.content, 140),
    tags: [...(input.tags ?? []), safeCat],
    evidenceStatus: input.verified ? 'verified' : 'unverified',
    extraMeta: { category: safeCat },
  });

  buildLocalIndex(config);
  return { relPath: res.relPath, knowledgeId: res.knowledgeId, evidenceStatus: res.evidenceStatus };
}

export async function generateReviewQuiz(
  config: CrossmemConfig,
  options: { category?: string; limit?: number } = {}
): Promise<{ file: string; count: number; items: { title: string; relPath: string; evidenceStatus: EvidenceStatus; summary: string }[] }> {
  const category = options.category ?? 'all';
  const limit = Math.min(Math.max(options.limit ?? 5, 1), 15);
  const query = category === 'all' ? '结构 属性 请假 预约' : category;
  const hits = searchLocalKnowledge(config, query, { limit: limit * 2, allowShortQuery: true });
  const selected = hits.filter((h) => h.evidenceStatus !== 'archived').slice(0, limit);

  const today = new Date().toISOString().slice(0, 10);
  const md = [
    '# 当前复习清单',
    '',
    `> 更新时间：\`${today}\` | 范围：\`${category}\``,
    '> 口径说明：标注 `unverified` 的条目为未核验资料，复习确认无误后可调用 `verify_note` 晋升为 `verified`。',
    '',
    ...selected.map((it, idx) =>
      [
        `## ${idx + 1}. ${it.title}`,
        `- **证据状态**：\`${it.evidenceStatus}\` | **路径**：\`${it.relPath}\``,
        `- **参考摘要**：${it.summary}`,
        '',
      ].join('\n')
    ),
  ].join('\n');

  const quizRel = `${config.layout.study}/review-quiz.md`;
  await atomicWrite(join(config.vaultDir, quizRel), md);
  return {
    file: quizRel,
    count: selected.length,
    items: selected.map((s) => ({
      title: s.title,
      relPath: s.relPath,
      evidenceStatus: s.evidenceStatus,
      summary: s.summary,
    })),
  };
}
