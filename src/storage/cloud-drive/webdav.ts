import { readFile } from 'node:fs/promises';
import type { SecretStore } from '../../config/secrets.js';
import { atomicWrite, fileSha256 } from '../fs-utils.js';
import { assertSafeArchiveFile } from './guard.js';
import type {
  CloudDriveProvider,
  DownloadArchiveResult,
  RemoteArchiveItem,
  UploadArchiveResult,
} from './types.js';

export interface WebDavOptions {
  baseUrl: string;
  remoteDir: string;
  username?: string;
  secretName: string;
}

export class WebDavProvider implements CloudDriveProvider {
  readonly provider = 'webdav' as const;

  constructor(
    private readonly opts: WebDavOptions,
    private readonly secrets: SecretStore
  ) {}

  private async authHeader(): Promise<Record<string, string>> {
    const secret = await this.secrets.get(this.opts.secretName, 'CROSSMEM_WEBDAV_SECRET');
    if (!secret) return {};
    if (this.opts.username) {
      const token = Buffer.from(`${this.opts.username}:${secret}`, 'utf8').toString('base64');
      return { Authorization: `Basic ${token}` };
    }
    return { Authorization: `Bearer ${secret}` };
  }

  private remoteBaseUrl(): string {
    const base = this.opts.baseUrl.replace(/\/+$/, '');
    const dir = this.opts.remoteDir.replace(/^\/+|\/+$/g, '');
    return dir ? `${base}/${dir}` : base;
  }

  private async ensureRemoteDir(): Promise<void> {
    const headers = await this.authHeader();
    const url = `${this.remoteBaseUrl()}/`;
    const res = await fetch(url, {
      method: 'MKCOL',
      headers,
      signal: AbortSignal.timeout(15_000),
    });
    // 201 Created, 405 Method Not Allowed (already exists), 301/409
    if (!res.ok && res.status !== 405) {
      throw new Error(`WebDAV MKCOL failed: HTTP ${res.status}`);
    }
  }

  async testConnection(): Promise<{ ok: boolean; detail: string }> {
    await this.ensureRemoteDir();
    return { ok: true, detail: `WebDAV connected (${this.remoteBaseUrl()})` };
  }

  async list(limit = 50): Promise<RemoteArchiveItem[]> {
    await this.ensureRemoteDir();
    const headers = await this.authHeader();
    const url = `${this.remoteBaseUrl()}/`;
    const res = await fetch(url, {
      method: 'PROPFIND',
      headers: { ...headers, Depth: '1' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok && res.status !== 207) {
      throw new Error(`WebDAV PROPFIND failed: HTTP ${res.status}`);
    }
    const xml = await res.text();
    const items: RemoteArchiveItem[] = [];
    const blocks = xml.match(/<(?:[a-z0-9]+:)?response\b[\s\S]*?<\/(?:[a-z0-9]+:)?response>/gi) || [];

    for (const block of blocks) {
      if (items.length >= limit) break;
      const hrefMatch = block.match(/<(?:[a-z0-9]+:)?href>([\s\S]*?)<\/(?:[a-z0-9]+:)?href>/i);
      const href = hrefMatch ? decodeURIComponent(hrefMatch[1].trim()) : '';
      if (!href || href.endsWith('/')) continue;
      const name = href.split('/').filter(Boolean).pop() || '';
      if (!name) continue;
      const sizeMatch = block.match(/<(?:[a-z0-9]+:)?getcontentlength>(\d+)<\/(?:[a-z0-9]+:)?getcontentlength>/i);
      const modMatch = block.match(/<(?:[a-z0-9]+:)?getlastmodified>([\s\S]*?)<\/(?:[a-z0-9]+:)?getlastmodified>/i);
      const shaMatch = name.match(/^([a-f0-9]{64})(?:\.|$)/i);
      items.push({
        id: name,
        name,
        size: sizeMatch ? Number(sizeMatch[1]) : 0,
        sha256: shaMatch ? shaMatch[1].toLowerCase() : undefined,
        modifiedAt: modMatch ? modMatch[1].trim() : undefined,
      });
    }
    return items;
  }

  async upload(localPath: string): Promise<UploadArchiveResult> {
    const src = await assertSafeArchiveFile(localPath);
    await this.ensureRemoteDir();
    const headers = await this.authHeader();
    const remoteName = `${src.sha256}${src.ext}`;
    const targetUrl = `${this.remoteBaseUrl()}/${encodeURIComponent(remoteName)}`;

    const headRes = await fetch(targetUrl, {
      method: 'HEAD',
      headers,
      signal: AbortSignal.timeout(15_000),
    });
    if (headRes.ok) {
      return {
        provider: this.provider,
        id: remoteName,
        name: remoteName,
        sha256: src.sha256,
        bytes: src.bytes,
        deduplicated: true,
      };
    }

    const payload = await readFile(src.fullPath);
    const putRes = await fetch(targetUrl, {
      method: 'PUT',
      headers: {
        ...headers,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(payload.byteLength),
      },
      body: payload,
      signal: AbortSignal.timeout(120_000),
    });
    if (!putRes.ok) {
      throw new Error(`WebDAV PUT failed: HTTP ${putRes.status}`);
    }

    return {
      provider: this.provider,
      id: remoteName,
      name: remoteName,
      sha256: src.sha256,
      bytes: src.bytes,
      deduplicated: false,
    };
  }

  async download(remoteIdOrName: string, destinationPath: string): Promise<DownloadArchiveResult> {
    const cleanName = remoteIdOrName.replace(/^\/+/, '');
    const headers = await this.authHeader();
    const targetUrl = `${this.remoteBaseUrl()}/${encodeURIComponent(cleanName)}`;
    const res = await fetch(targetUrl, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) {
      throw new Error(`WebDAV GET failed: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await atomicWrite(destinationPath, buf);
    const sha = await fileSha256(destinationPath);
    return {
      provider: this.provider,
      id: cleanName,
      destinationPath,
      sha256: sha,
      bytes: buf.byteLength,
    };
  }
}
