import { createServer, type IncomingMessage, type Server } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildConfig } from '../src/config/loader.js';
import { createSecretStore } from '../src/config/secrets.js';
import { createCloudDriveProvider } from '../src/storage/cloud-drive/factory.js';
import { fileSha256 } from '../src/storage/fs-utils.js';

const temps: string[] = [];
const servers: Server[] = [];

function makeTmpDir() {
  const d = mkdtempSync(join(tmpdir(), 'crossmem-cd-'));
  temps.push(d);
  return d;
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return Buffer.concat(chunks);
}

function startMockServer(handler: (req: IncomingMessage, res: any, url: URL) => Promise<void>): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolvePromise) => {
    const srv = createServer(async (req, res) => {
      try {
        const url = new URL(req.url || '/', `http://${req.headers.host}`);
        await handler(req, res, url);
      } catch (err) {
        res.writeHead(500);
        res.end((err as Error).message);
      }
    });
    servers.push(srv);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as { port: number };
      resolvePromise({ server: srv, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

afterEach(async () => {
  while (servers.length) {
    const s = servers.pop()!;
    await new Promise<void>((r) => s.close(() => r()));
  }
  while (temps.length) {
    rmSync(temps.pop()!, { recursive: true, force: true });
  }
});

describe('Direct Cloud Drive Providers (Google Drive / WebDAV / S3)', () => {
  it('supports Google Drive OAuth refresh, folder creation, multi-chunk resumable upload, dedup, list, and download', async () => {
    const dir = makeTmpDir();
    const stateDir = join(dir, 'state');
    const samplePath = join(dir, 'sample-archive.zip');
    const dlPath = join(dir, 'downloaded.zip');
    const secPath = join(dir, '.env');
    writeFileSync(samplePath, '0123456789ABCDEF-MULTI-CHUNK-PAYLOAD-TEST', 'utf8');
    writeFileSync(secPath, 'SECRET=123', 'utf8');

    const storedFiles = new Map<string, { id: string; name: string; parents: string[]; appProperties: Record<string, string>; data: Buffer }>();
    const sessions = new Map<string, { meta: any; total: number; parts: Buffer[] }>();
    let chunkCalls = 0;

    const { baseUrl } = await startMockServer(async (req, res, url) => {
      if (req.method === 'POST' && url.pathname === '/token') {
        const body = (await readBody(req)).toString('utf8');
        expect(body).toContain('grant_type=refresh_token');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ access_token: 'mock-access-tok', expires_in: 3600 }));
        return;
      }

      if (url.pathname === '/drive/v3/files' && req.method === 'GET') {
        const q = url.searchParams.get('q') || '';
        const shaMatch = q.match(/value='([a-f0-9]{64})'/);
        let files = [...storedFiles.values()];
        if (q.includes('mimeType=')) {
          files = files.filter((f) => f.name === 'crossmem-cold-archive');
        } else if (shaMatch) {
          files = files.filter((f) => f.appProperties?.sha256 === shaMatch[1]);
        } else {
          files = files.filter((f) => f.parents.includes('folder-1'));
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ files: files.map((f) => ({ id: f.id, name: f.name, size: String(f.data.byteLength), appProperties: f.appProperties })) }));
        return;
      }

      if (url.pathname === '/drive/v3/files' && req.method === 'POST') {
        await readBody(req);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id: 'folder-1' }));
        return;
      }

      if (url.pathname === '/upload/drive/v3/files' && req.method === 'POST') {
        const meta = JSON.parse((await readBody(req)).toString('utf8'));
        const total = Number(req.headers['x-upload-content-length'] || 0);
        sessions.set('sess-1', { meta, total, parts: [] });
        res.writeHead(200, { Location: `${baseUrl}/upload-session/sess-1` });
        res.end();
        return;
      }

      if (url.pathname === '/upload-session/sess-1' && req.method === 'PUT') {
        chunkCalls++;
        const sess = sessions.get('sess-1')!;
        const chunk = await readBody(req);
        sess.parts.push(chunk);
        const range = String(req.headers['content-range'] || '');
        const m = range.match(/bytes \d+-(\d+)\/(\d+)/);
        const end = m ? Number(m[1]) : 0;
        const total = m ? Number(m[2]) : 0;
        if (end + 1 < total) {
          res.writeHead(308);
          res.end();
          return;
        }
        const full = Buffer.concat(sess.parts);
        storedFiles.set('file-1', {
          id: 'file-1',
          name: sess.meta.name,
          parents: sess.meta.parents || [],
          appProperties: sess.meta.appProperties || {},
          data: full,
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id: 'file-1', name: sess.meta.name, size: String(full.byteLength) }));
        return;
      }

      if (url.pathname.startsWith('/drive/v3/files/') && req.method === 'GET') {
        const id = url.pathname.split('/').pop()!;
        const f = storedFiles.get(id);
        if (!f) { res.writeHead(404); res.end(); return; }
        res.writeHead(200);
        res.end(f.data);
        return;
      }

      res.writeHead(404);
      res.end();
    });

    const cfg = buildConfig({
      vaultDir: join(dir, 'vault'),
      stateDir,
      coldArchive: {
        enabled: true,
        provider: 'google-drive',
        googleDrive: {
          folderName: 'crossmem-cold-archive',
          secretName: 'google_drive_token',
          apiBaseUrl: baseUrl,
          oauthTokenUrl: `${baseUrl}/token`,
          chunkSizeBytes: 16,
        },
      },
    });
    const secrets = createSecretStore(stateDir);
    await secrets.set('google_drive_token', JSON.stringify({ clientId: 'cid', clientSecret: 'csec', refreshToken: 'rtok' }));

    const provider = createCloudDriveProvider(cfg, secrets)!;
    expect((await provider.testConnection()).ok).toBe(true);

    const up1 = await provider.upload(samplePath);
    expect(up1.provider).toBe('google-drive');
    expect(up1.deduplicated).toBe(false);
    expect(chunkCalls).toBeGreaterThanOrEqual(3); // Multi-chunk 308 flow verified

    const up2 = await provider.upload(samplePath);
    expect(up2.deduplicated).toBe(true);

    const listed = await provider.list();
    expect(listed.length).toBe(1);
    expect(listed[0].sha256).toBe(up1.sha256);

    const dl = await provider.download(up1.id, dlPath);
    expect(dl.sha256).toBe(up1.sha256);
    expect(readFileSync(dlPath, 'utf8')).toBe(readFileSync(samplePath, 'utf8'));

    await expect(provider.upload(secPath)).rejects.toThrow(/sensitive|credential/i);
  });

  it('supports WebDAV MKCOL, PUT, PROPFIND, HEAD dedup, and GET download', async () => {
    const dir = makeTmpDir();
    const stateDir = join(dir, 'state');
    const samplePath = join(dir, 'backup.zip');
    const dlPath = join(dir, 'dl-webdav.zip');
    const xmlSec = join(dir, 'pks-runtime.xml');
    writeFileSync(samplePath, 'WEBDAV-ARCHIVE-PAYLOAD-12345', 'utf8');
    writeFileSync(xmlSec, '<Objs/>', 'utf8');

    const files = new Map<string, Buffer>();
    const { baseUrl } = await startMockServer(async (req, res, url) => {
      expect(req.headers.authorization).toMatch(/^Basic /);
      const name = decodeURIComponent(url.pathname.split('/').pop() || '');
      if (req.method === 'MKCOL') {
        res.writeHead(201);
        res.end();
        return;
      }
      if (req.method === 'HEAD') {
        res.writeHead(files.has(name) ? 200 : 404);
        res.end();
        return;
      }
      if (req.method === 'PUT') {
        files.set(name, await readBody(req));
        res.writeHead(201);
        res.end();
        return;
      }
      if (req.method === 'PROPFIND') {
        const itemsXml = [...files.entries()]
          .map(([n, buf]) => `<d:response><d:href>/dav/archive/${n}</d:href><d:propstat><d:prop><d:getcontentlength>${buf.byteLength}</d:getcontentlength></d:prop></d:propstat></d:response>`)
          .join('');
        res.writeHead(207, { 'Content-Type': 'application/xml' });
        res.end(`<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${itemsXml}</d:multistatus>`);
        return;
      }
      if (req.method === 'GET') {
        const buf = files.get(name);
        if (!buf) { res.writeHead(404); res.end(); return; }
        res.writeHead(200);
        res.end(buf);
        return;
      }
      res.writeHead(405);
      res.end();
    });

    const cfg = buildConfig({
      vaultDir: join(dir, 'vault'),
      stateDir,
      coldArchive: {
        enabled: true,
        provider: 'webdav',
        webdav: {
          baseUrl: `${baseUrl}/dav`,
          remoteDir: 'archive',
          username: 'tester',
          secretName: 'webdav_secret',
        },
      },
    });
    const secrets = createSecretStore(stateDir);
    await secrets.set('webdav_secret', 'pass123');

    const provider = createCloudDriveProvider(cfg, secrets)!;
    expect((await provider.testConnection()).ok).toBe(true);

    const up1 = await provider.upload(samplePath);
    expect(up1.deduplicated).toBe(false);
    expect((await provider.upload(samplePath)).deduplicated).toBe(true);

    const list = await provider.list();
    expect(list.length).toBe(1);
    expect(list[0].sha256).toBe(up1.sha256);

    const dl = await provider.download(up1.name, dlPath);
    expect(dl.sha256).toBe(await fileSha256(samplePath));

    await expect(provider.upload(xmlSec)).rejects.toThrow(/sensitive|credential/i);
  });

  it('supports S3/R2 SigV4 signed requests, HEAD dedup, ListObjectsV2, and GET download', async () => {
    const dir = makeTmpDir();
    const stateDir = join(dir, 'state');
    const samplePath = join(dir, 'r2-archive.zip');
    const dlPath = join(dir, 'dl-s3.zip');
    const settingsSec = join(dir, 'settings.json');
    writeFileSync(samplePath, 'S3-R2-ARCHIVE-PAYLOAD-98765', 'utf8');
    writeFileSync(settingsSec, '{}', 'utf8');

    const objects = new Map<string, Buffer>();
    const { baseUrl } = await startMockServer(async (req, res, url) => {
      expect(String(req.headers.authorization || '')).toMatch(/^AWS4-HMAC-SHA256 Credential=ak_test\//);
      expect(req.headers['x-amz-content-sha256']).toBeTruthy();

      const key = url.pathname.replace(/^\/my-bucket\/?/, '');
      if (req.method === 'GET' && url.searchParams.get('list-type') === '2') {
        const contents = [...objects.entries()]
          .map(([k, buf]) => `<Contents><Key>${k}</Key><Size>${buf.byteLength}</Size></Contents>`)
          .join('');
        res.writeHead(200, { 'Content-Type': 'application/xml' });
        res.end(`<?xml version="1.0"?><ListBucketResult>${contents}</ListBucketResult>`);
        return;
      }
      if (req.method === 'HEAD') {
        res.writeHead(objects.has(key) ? 200 : 404);
        res.end();
        return;
      }
      if (req.method === 'PUT') {
        objects.set(key, await readBody(req));
        res.writeHead(200);
        res.end();
        return;
      }
      if (req.method === 'GET') {
        const buf = objects.get(key);
        if (!buf) { res.writeHead(404); res.end(); return; }
        res.writeHead(200);
        res.end(buf);
        return;
      }
      res.writeHead(405);
      res.end();
    });

    const cfg = buildConfig({
      vaultDir: join(dir, 'vault'),
      stateDir,
      coldArchive: {
        enabled: true,
        provider: 's3',
        s3: {
          endpoint: baseUrl,
          region: 'auto',
          bucket: 'my-bucket',
          prefix: 'cold',
          secretName: 's3_secret',
        },
      },
    });
    const secrets = createSecretStore(stateDir);
    const invalid=createCloudDriveProvider(cfg,{...secrets, get:async()=>'invalid-example'})!;
    const failure=await invalid.testConnection().then(()=>'',err=>String(err.message));
    expect(failure.includes('JSON')&&!failure.includes('invalid-example')).toBe(true);
    await secrets.set('s3_secret', JSON.stringify({ accessKeyId: 'ak_test', secretAccessKey: 'sk_test_secret' }));

    const provider = createCloudDriveProvider(cfg, secrets)!;
    expect((await provider.testConnection()).ok).toBe(true);

    const up1 = await provider.upload(samplePath);
    expect(up1.deduplicated).toBe(false);
    expect((await provider.upload(samplePath)).deduplicated).toBe(true);

    const list = await provider.list();
    expect(list.length).toBe(1);
    expect(list[0].sha256).toBe(up1.sha256);

    const dl = await provider.download(up1.id, dlPath);
    expect(dl.sha256).toBe(await fileSha256(samplePath));

    await expect(provider.upload(settingsSec)).rejects.toThrow(/sensitive|credential/i);
  });
});
