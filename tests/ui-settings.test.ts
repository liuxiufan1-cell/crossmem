import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startUiServer } from '../src/cli/ui-server.js';
import { handleUiAction } from '../src/ui/service.js';
import {createSecretStore} from '../src/config/secrets.js';

const tempDirs: string[] = [];

function makeUiSandbox(): { root: string; configPath: string; vaultDir: string; stateDir: string; homeDir: string } {
  const root = mkdtempSync(join(tmpdir(), 'crossmem-ui-test-'));
  tempDirs.push(root);
  const vaultDir = join(root, 'vault');
  const stateDir = join(root, 'state');
  const homeDir = join(root, 'home');
  mkdirSync(join(vaultDir, '01_My_Space', 'notes'), { recursive: true });
  mkdirSync(stateDir, { recursive: true });
  mkdirSync(homeDir, { recursive: true });
  writeFileSync(join(vaultDir, '01_My_Space', 'notes', 'hello.md'), '# Hello\nLocal test note.\n', 'utf8');

  const configPath = join(stateDir, 'config.json');
  writeFileSync(
    configPath,
    JSON.stringify(
      {
        vaultDir: vaultDir.replaceAll('\\', '/'),
        stateDir: stateDir.replaceAll('\\', '/'),
        preset: 'default',
        cloud: { enabled: false, provider: 'none', url: '', publishableKey: '', secretName: 'cloud_token' },
        coldArchive: { enabled: false, provider: 'none' },
      },
      null,
      2
    ),
    'utf8'
  );
  return { root, configPath, vaultDir, stateDir, homeDir };
}

afterEach(() => {
  while (tempDirs.length) {
    const d = tempDirs.pop()!;
    rmSync(d, { recursive: true, force: true });
  }
});

describe('CrossMem Dual-Mode Settings Center (MCP App + Local Web UI)', () => {
  it('bundles dist/ui/settings.html as a self-contained single file with trilingual UI under 1 MiB', () => {
    const htmlPath = resolve('dist/ui/settings.html');
    expect(existsSync(htmlPath)).toBe(true);
    const bytes = statSync(htmlPath).size;
    expect(bytes).toBeGreaterThan(2000);
    expect(bytes).toBeLessThan(1024 * 1024);

    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toContain('id="langSwitch"');
    expect(html).toContain('CrossMem 设置中心');
    expect(html).toContain('CrossMem Settings');
    expect(html).toContain('CrossMem 設定センター');
    expect(html).toContain('id="sec-update"');
    expect(html).toContain('id="btnCheckUpdate"');
    expect(html.includes('accessKeyId:secretAccessKey')).toBe(false);
  });

  it('handles getState, saveConfig (with .bak), saveSecret (without echo), rebuildIndex, and runDoctor', async () => {
    const { configPath, homeDir } = makeUiSandbox();
    const ctx = { configPath, homeDir };

    const s1 = await handleUiAction('getState', {}, ctx);
    expect(s1.ok).toBe(true);
    expect((s1 as any).secretsStatus.cloud).toBe(false);
    expect((s1 as any).version).toBeTruthy();
    expect((s1 as any).updateStatus.currentVersion).toBe((s1 as any).version);

    const saved = await handleUiAction(
      'saveConfig',
      {
        cloud: {
          enabled: true,
          provider: 'supabase',
          url: 'https://demo.supabase.co',
          publishableKey: 'demo_pub_key',
          secretName: 'cloud_token',
        },
        update: {
          enabled: true,
          autoApply: true,
          checkIntervalHours: 12,
          repo: 'liuxiufan1-cell/crossmem',
        },
      },
      ctx
    );
    expect(saved.ok).toBe(true);
    expect(existsSync(`${configPath}.bak`)).toBe(true);
    expect((saved as any).config.cloud.enabled).toBe(true);
    expect((saved as any).config.update.autoApply).toBe(true);
    expect((saved as any).config.update.checkIntervalHours).toBe(12);

    const secretValue = 'demo-secret-value-not-echoed';
    const secRes = await handleUiAction('saveSecret', { name: 'cloud_token', value: secretValue }, ctx);
    expect(secRes.ok).toBe(true);
    expect(JSON.stringify(secRes)).not.toContain(secretValue);
    expect((secRes as any).secretsStatus.cloud).toBe(true);

    const idxRes = await handleUiAction('rebuildIndex', {}, ctx);
    expect(idxRes.ok).toBe(true);
    expect((idxRes as any).indexResult.docCount).toBeGreaterThanOrEqual(1);

    const docRes = await handleUiAction('runDoctor', {}, ctx);
    expect((docRes as any).doctor.checks.length).toBeGreaterThanOrEqual(5);
  });

  it('tests unsaved draft cloud/archive configs, validates required fields, and encrypts drive secrets', async () => {
    const { root, configPath, homeDir, stateDir } = makeUiSandbox();
    const ctx = { configPath, homeDir };
    const draftArchiveDir = join(root, 'draft-archive');
    mkdirSync(draftArchiveDir, { recursive: true });

    // Disk config still has coldArchive disabled, yet draft payload succeeds
    const draftArchiveRes = await handleUiAction(
      'testArchive',
      {
        coldArchive: {
          enabled: true,
          provider: 'local',
          localDir: draftArchiveDir.replaceAll('\\', '/'),
        },
      },
      ctx
    );
    expect(draftArchiveRes.ok).toBe(true);
    expect(draftArchiveRes.provider).toBe('local');
    const diskAfterDraft = JSON.parse(readFileSync(configPath, 'utf8'));
    expect(diskAfterDraft.coldArchive.enabled).toBe(false);

    // Friendly validation failures
    const disabledCloud = await handleUiAction('testCloud', { cloud: { enabled: false, provider: 'none' } }, ctx);
    expect(disabledCloud.ok).toBe(false);
    expect(String(disabledCloud.message)).toContain('关闭');

    const missingWebdavUrl = await handleUiAction(
      'testArchive',
      { coldArchive: { enabled: true, provider: 'webdav', webdav: { baseUrl: '' } } },
      ctx
    );
    expect(missingWebdavUrl.ok).toBe(false);
    expect(String(missingWebdavUrl.message)).toContain('WebDAV');

    // Multi-provider secrets saved without echo
    for (const [name, val] of [
      ['google_drive_token', '{"client_id":"a","refresh_token":"b"}'],
      ['webdav_secret', 'dav-pass-123'],
      ['s3_secret', JSON.stringify({accessKeyId:'example',secretAccessKey:'sample'})],
    ]) {
      const r = await handleUiAction('saveSecret', { name, value: val }, ctx);
      expect(r.ok).toBe(true);
      expect(JSON.stringify(r)).not.toContain(val);
    }
    const finalState = (await handleUiAction('getState', {}, ctx)) as any;
    expect(finalState.secretsStatus.googleDrive).toBe(true);
    expect(finalState.secretsStatus.webdav).toBe(true);
    expect(finalState.secretsStatus.s3).toBe(true);
    const store=createSecretStore(stateDir);
    const saved=await store.get('s3_secret');
    for(const value of ['bad:format','null','{}','{"accessKeyId":2,"secretAccessKey":" "}','INVALID_SENTINEL']){
      const error=await handleUiAction('saveSecret',{name:'s3_secret',value},ctx).then(()=>'',e=>String(e.message));
      expect(error.includes('JSON')&&!error.includes(value)).toBe(true);
    }
    expect((await store.get('s3_secret'))===saved && Boolean(saved)).toBe(true);
  });

  it('serves local Web UI on 127.0.0.1 with CSRF protection', async () => {
    const { configPath, homeDir } = makeUiSandbox();
    const running = await startUiServer({ port: 0, openBrowser: false, configPath, homeDir });

    try {
      expect(running.url.startsWith('http://127.0.0.1:')).toBe(true);

      const pageResp = await fetch(running.url);
      expect(pageResp.status).toBe(200);
      const html = await pageResp.text();
      expect(html).toContain(`<meta name="crossmem-csrf" content="${running.csrfToken}" />`);
      expect(html).toContain('CrossMem 设置中心');

      // Missing token must be rejected with 403
      const unauth = await fetch(`${running.url}/api/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'getState' }),
      });
      expect(unauth.status).toBe(403);

      // Valid CSRF token succeeds
      const authed = await fetch(`${running.url}/api/action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CrossMem-Token': running.csrfToken,
        },
        body: JSON.stringify({ action: 'getState' }),
      });
      expect(authed.status).toBe(200);
      const data = (await authed.json()) as any;
      expect(data.ok).toBe(true);
      expect(data.configPath).toBe(configPath);
    } finally {
      await running.close();
    }
  });
});
