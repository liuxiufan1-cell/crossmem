import { spawnSync } from 'node:child_process';
import { loadConfig } from '../src/config/loader.js';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseCliArgs, runDoctor, runSetup } from '../src/cli/setup.js';

const tempDirs: string[] = [];

function makeSandbox(): { repoDir: string; homeDir: string } {
  const root = mkdtempSync(join(tmpdir(), 'crossmem-setup-test-'));
  tempDirs.push(root);
  const repoDir = join(root, 'repo with spaces');
  const homeDir = join(root, 'home');
  mkdirSync(join(repoDir, 'dist', 'src', 'mcp'), { recursive: true });
  mkdirSync(join(repoDir, 'dist', 'src', 'hooks'), { recursive: true });
  mkdirSync(join(repoDir, 'plugin', 'skills', 'crossmem'), { recursive: true });
  mkdirSync(join(repoDir, 'plugin', '.codex-plugin'), { recursive: true });
  mkdirSync(join(repoDir, 'plugin', 'hooks'), { recursive: true });

  writeFileSync(join(repoDir, 'package.json'), JSON.stringify({ name: 'crossmem', version: '0.2.0' }), 'utf8');
  writeFileSync(join(repoDir, 'plugin.json'), JSON.stringify({ name: 'crossmem', version: '0.2.0' }), 'utf8');
  writeFileSync(join(repoDir, 'plugin', 'skills', 'crossmem', 'SKILL.md'), '# CrossMem\n', 'utf8');
  writeFileSync(join(repoDir, 'dist', 'src', 'mcp', 'server.js'), '// stub\n', 'utf8');
  writeFileSync(join(repoDir, 'dist', 'src', 'hooks', 'runner.js'), '// stub\n', 'utf8');

  // Pre-seed existing client settings to verify non-destructive merge & backup
  mkdirSync(join(homeDir, '.claude'), { recursive: true });
  writeFileSync(
    join(homeDir, '.claude', 'settings.json'),
    JSON.stringify({ enabledPlugins: { 'other-plugin@official': true }, theme: 'dark' }, null, 2),
    'utf8'
  );
  mkdirSync(join(homeDir, '.codex'), { recursive: true });
  writeFileSync(join(homeDir, '.codex', 'config.toml'), 'model = "gpt-5"\n', 'utf8');

  return { repoDir, homeDir };
}

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('One-Command Plugin Installer (setup & doctor)', () => {
  it('installs all 3 clients cleanly, preserves existing settings with backups, and builds index', () => {
    const { repoDir, homeDir } = makeSandbox();

    const res = runSetup({
      repoDir,
      homeDir,
      nodePath: 'C:/Program Files/nodejs/node.exe',
      stateDir: join(homeDir, 'custom state'),
      clients: ['antigravity', 'claude', 'codex'],
    });

    expect(res.ok).toBe(true);
    expect(res.installedClients).toEqual(['antigravity', 'claude', 'codex']);
    expect(existsSync(res.configPath)).toBe(true);
    expect(existsSync(join(res.stateDir, 'kb-index.db'))).toBe(true);
    expect(existsSync(join(res.vaultDir, '01_My_Space', 'Home.md'))).toBe(true);
    expect(res.indexDocs).toBeGreaterThanOrEqual(1);

    // Antigravity files
    const agyMcp = JSON.parse(readFileSync(join(homeDir, '.gemini', 'config', 'plugins', 'crossmem', 'mcp_config.json'), 'utf8'));
    expect(agyMcp.mcpServers.crossmem.command).toBe('C:/Program Files/nodejs/node.exe');
    expect(existsSync(join(homeDir, '.gemini', 'config', 'plugins', 'crossmem', 'hooks.json'))).toBe(true);

    // Claude settings merged without dropping existing keys + backup created
    const claudeSettings = JSON.parse(readFileSync(join(homeDir, '.claude', 'settings.json'), 'utf8'));
    expect(claudeSettings.theme).toBe('dark');
    expect(claudeSettings.enabledPlugins['other-plugin@official']).toBe(true);
    expect(claudeSettings.enabledPlugins['crossmem@crossmem-local']).toBe(true);
    expect(existsSync(join(homeDir, '.claude', 'settings.json.bak'))).toBe(true);
    expect(existsSync(join(repoDir, 'plugin', '.mcp.json'))).toBe(true);
    expect(existsSync(join(repoDir, 'plugin', 'hooks', 'hooks.json'))).toBe(true);

    // Codex config.toml updated + plugin files written
    const codexToml = readFileSync(join(homeDir, '.codex', 'config.toml'), 'utf8');
    expect(codexToml).toContain('model = "gpt-5"');
    expect(codexToml).toContain('[marketplaces.crossmem-local]');
    expect(codexToml).toContain('[plugins."crossmem@crossmem-local"]');
    expect(existsSync(join(homeDir, '.codex', 'config.toml.bak'))).toBe(true);
    expect(existsSync(join(repoDir, 'plugin', '.codex-plugin', 'mcp.json'))).toBe(true);

    // Doctor check should pass all checks
    const doc = runDoctor({ repoDir, homeDir });
    expect(doc.checks.find(check => check.name === 'config.json')?.detail).toBe(res.configPath);
    expect(doc.ok).toBe(true);
    expect(doc.checks.every((c) => c.status === 'PASS')).toBe(true);
  });

  it('is idempotent on repeated runs and preserves existing config.json', () => {
    const { repoDir, homeDir } = makeSandbox();
    const first = runSetup({ repoDir, homeDir });
    const customConfig = JSON.parse(readFileSync(first.configPath, 'utf8'));
    customConfig.preset = 'developer';
    writeFileSync(first.configPath, JSON.stringify(customConfig, null, 2), 'utf8');

    const second = runSetup({ repoDir, homeDir });
    expect(second.warnings.some((w) => w.includes('Preserved existing config.json'))).toBe(true);
    expect(JSON.parse(readFileSync(first.configPath, 'utf8')).preset).toBe('developer');

    const codexToml = readFileSync(join(homeDir, '.codex', 'config.toml'), 'utf8');
    const occurrences = codexToml.match(/\[marketplaces\.crossmem-local\]/g)?.length ?? 0;
    expect(occurrences).toBe(1);
  });

  it('rejects disabled plugins and malformed manifests', () => {
    const { repoDir, homeDir } = makeSandbox();
    const { stateDir } = runSetup({ repoDir, homeDir });
    writeFileSync(join(homeDir, '.claude/settings.json'), JSON.stringify({ enabledPlugins: { 'crossmem@crossmem-local': false } }));
    writeFileSync(join(homeDir, '.codex/config.toml'), '[plugins."crossmem@crossmem-local"]\nenabled = false\n');
    writeFileSync(join(homeDir, '.gemini/config/plugins/crossmem/mcp_config.json'), '{');
    const report = runDoctor({ repoDir, homeDir, stateDir });
    expect(report.ok).toBe(false);
    expect(report.checks.filter(c => c.status === 'FAIL').map(c => c.name)).toEqual([
      'Antigravity plugin', 'Claude Code plugin', 'Codex plugin',
    ]);
  });

  it('passes spaced script and config paths intact to both shell hooks', () => {
    const { repoDir, homeDir } = makeSandbox();
    const { configPath } = runSetup({ repoDir, homeDir, stateDir: join(homeDir, 'test state') });
    writeFileSync(join(repoDir, 'dist/src/hooks/runner.js'), 'console.log(JSON.stringify(process.argv.slice(2)))');
    const ag = JSON.parse(readFileSync(join(homeDir, '.gemini/config/plugins/crossmem/hooks.json'), 'utf8'));
    const cc = JSON.parse(readFileSync(join(repoDir, 'plugin/hooks/hooks.json'), 'utf8'));
    for (const command of [ag.crossmem.SessionStart[0].command, cc.hooks.SessionStart[0].hooks[0].command]) {
      const run = spawnSync(command, { shell: true, windowsHide: true, encoding: 'utf8' });
      expect(run.status).toBe(0);
      expect(JSON.parse(run.stdout).slice(0, 2)).toEqual(['--config', configPath.replaceAll('\\', '/')]);
    }
  });

  it('rejects a missing explicit configuration before opening a state directory', () => {
    const { homeDir } = makeSandbox();
    expect(() => loadConfig(join(homeDir, 'missing.json'))).toThrow('Configuration file not found');
  });

  it('parses CLI flags cleanly', () => {
    const parsed = parseCliArgs(['--vault', '/tmp/v', '--clients', 'codex,claude', '--dry-run']);
    expect(parsed.vaultDir).toBe('/tmp/v');
    expect(parsed.clients).toEqual(['codex', 'claude']);
    expect(parsed.dryRun).toBe(true);
    expect(parsed.doctor).toBe(false);
  });
});
