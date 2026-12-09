import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SCAN_ROOTS = [
  'src',
  'presets',
  'plugin.json',
  '.claude-plugin',
  '.codex-plugin',
  'README.md',
];

const FORBIDDEN_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: 'personal-windows-user', regex: /15400/ },
  { label: 'personal-vault-name', regex: /个人知识库/ },
  { label: 'personal-workspace-name', regex: /codex项目/ },
  { label: 'personal-supabase-ref', regex: /impfcywzjhujxetwxnzc/ },
  { label: 'personal-email', regex: /[a-z0-9._%+-]+@(?:gmail\.com|edu\.tca\.ac\.jp)/i },
  { label: 'hardcoded-secret-prefix', regex: /\b(?:sk-|ghp_|github_pat_|sb_secret_|sb_publishable_)[A-Za-z0-9_-]{10,}/ },
];

function collectFiles(target: string, out: string[] = []): string[] {
  const full = resolve(target);
  if (!existsSync(full)) return out;
  if (/\.(ts|json|md)$/i.test(full) && !full.includes('node_modules')) {
    out.push(full);
    return out;
  }
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const p = join(full, entry.name);
    if (entry.isDirectory()) collectFiles(p, out);
    else if (/\.(ts|json|md)$/i.test(entry.name)) out.push(p);
  }
  return out;
}

describe('Open-source Privacy & Zero-Hardcoding Gate', () => {
  it('contains zero personal paths, emails, project IDs, or hardcoded secrets', () => {
    const files = SCAN_ROOTS.flatMap((r) => collectFiles(r));
    expect(files.length).toBeGreaterThan(10);

    const violations: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const rule of FORBIDDEN_PATTERNS) {
        if (rule.regex.test(text)) {
          violations.push(`${rule.label} matched in ${file}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
