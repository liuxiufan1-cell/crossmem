import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { archiveFileToColdStorage } from '../src/storage/archive.js';

const temps: string[] = [];
function makeTmpDir() {
  const dir = mkdtempSync(join(tmpdir(), 'crossmem-e2e-'));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length) rmSync(temps.pop()!, { recursive: true, force: true });
});

describe('Cold Archive, Compiled MCP Server & Three-Client Hook Runner', () => {
  it('archives regular files with SHA-256 verification and rejects credential files', async () => {
    const dir = makeTmpDir();
    const srcFile = join(dir, 'export.zip');
    const secFile = join(dir, 'secrets.xml');
    const archiveDir = join(dir, 'cold-archive');
    writeFileSync(srcFile, 'dummy-zip-payload', 'utf8');
    writeFileSync(secFile, '<Objs/>', 'utf8');

    const archived = await archiveFileToColdStorage(srcFile, archiveDir);
    expect(existsSync(archived.archivedPath)).toBe(true);
    expect(existsSync(archived.manifestPath)).toBe(true);
    expect(archived.deduplicated).toBe(false);

    const dup = await archiveFileToColdStorage(srcFile, archiveDir);
    expect(dup.deduplicated).toBe(true);

    await expect(archiveFileToColdStorage(secFile, archiveDir)).rejects.toThrow(/sensitive|credential/i);
  });

  it('runs compiled MCP server end-to-end and outputs valid hook formats for all 3 clients', () => {
    const dir = makeTmpDir();
    const cfgPath = join(dir, 'crossmem.json');
    const projDir = join(dir, 'sample-project');
    mkdirSync(join(projDir, '.git'), { recursive: true });
    writeFileSync(
      cfgPath,
      JSON.stringify({
        vaultDir: join(dir, 'vault'),
        stateDir: join(dir, 'state'),
        archiveDir: join(dir, 'archive'),
        preset: 'default',
      }),
      'utf8'
    );

    const mcpEntry = resolve('dist/src/mcp/server.js');
    const hookEntry = resolve('dist/src/hooks/runner.js');
    expect(existsSync(mcpEntry)).toBe(true);
    expect(existsSync(hookEntry)).toBe(true);

    function runMcpCalls(calls: { name: string; arguments: Record<string, unknown> }[]) {
      const msgs = [
        {
          jsonrpc: '2.0',
          id: 0,
          method: 'initialize',
          params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'vitest', version: '1.0' } },
        },
        { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
        ...calls.map((c, idx) => ({ jsonrpc: '2.0', id: idx + 2, method: 'tools/call', params: c })),
      ];
      const res = spawnSync(process.execPath, [mcpEntry], {
        input: msgs.map((m) => JSON.stringify(m)).join('\n') + '\n',
        encoding: 'utf8',
        env: { ...process.env, CROSSMEM_CONFIG: cfgPath, CROSSMEM_CLIENT: 'codex' },
      });
      expect(res.status).toBe(0);
      const byId = new Map<number, any>();
      for (const line of (res.stdout || '').split(/\r?\n/).filter(Boolean)) {
        const msg = JSON.parse(line);
        byId.set(msg.id, msg);
      }
      return byId;
    }

    // Sequential steps for dependent write -> verify -> search
    const step1 = runMcpCalls([
      { name: 'write_note', arguments: { path: 'notes/test-e2e.md', title: '日语 予定', content: '予定表示计划安排。' } },
    ]);
    expect(step1.get(1).result.tools.length).toBeGreaterThanOrEqual(12);
    expect(step1.get(2).result.isError).not.toBe(true);

    const step2 = runMcpCalls([
      { name: 'verify_note', arguments: { path: 'notes/test-e2e.md', verification_note: 'verified in test' } },
    ]);
    expect(step2.get(2).result.isError).not.toBe(true);

    const step3 = runMcpCalls([
      { name: 'search_knowledge', arguments: { query: '予定' } },
      { name: 'handoff_save', arguments: { project: 'sample-project', cwd: projDir, summary: 'Done step 1', next_steps: 'Run step 2' } },
      { name: 'system_status', arguments: {} },
    ]);
    const searchPayload = JSON.parse(step3.get(2).result.content[0].text);
    expect(searchPayload.count).toBeGreaterThanOrEqual(1);
    expect(searchPayload.items[0].evidenceStatus).toBe('verified');

    const statusPayload = JSON.parse(step3.get(4).result.content[0].text);
    expect(statusPayload.vaultDirExists).toBe(true);
    expect(statusPayload.indexExists).toBe(true);

    // Test hook runner for all 3 clients
    for (const [client, event, expectedKey] of [
      ['antigravity', 'pre-invocation', 'injectSteps'],
      ['codex', 'user-prompt', 'hookSpecificOutput'],
      ['claude', 'user-prompt', 'hookSpecificOutput'],
    ] as const) {
      const hr = spawnSync(process.execPath, [hookEntry, '--client', client, '--event', event], {
        input: JSON.stringify({ prompt: '日语 予定 区别', cwd: projDir, conversationId: `c-${client}` }),
        encoding: 'utf8',
        env: { ...process.env, CROSSMEM_CONFIG: cfgPath },
      });
      expect(hr.status).toBe(0);
      const out = JSON.parse((hr.stdout || '').trim());
      expect(out).toHaveProperty(expectedKey);
    }
  });
});
