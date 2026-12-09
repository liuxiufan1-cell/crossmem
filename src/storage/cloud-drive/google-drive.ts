import { open as fsOpen } from 'node:fs/promises';
import type { SecretStore } from '../../config/secrets.js';
import { atomicWrite, fileSha256 } from '../fs-utils.js';
import { assertSafeArchiveFile } from './guard.js';
import type {
  CloudDriveProvider,
  DownloadArchiveResult,
  RemoteArchiveItem,
  UploadArchiveResult,
} from './types.js';

export interface GoogleDriveOptions {
  folderId?: string;
  folderName: string;
  secretName: string;
  apiBaseUrl: string;
  oauthTokenUrl: string;
  chunkSizeBytes: number;
}

interface GoogleCredentialJson {
  accessToken?: string;
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
}

export class GoogleDriveProvider implements CloudDriveProvider {
  readonly provider = 'google-drive' as const;
  private cachedAccessToken: { token: string; expiresAt: number } | null = null;
  private resolvedFolderId: string | null = null;

  constructor(
    private readonly opts: GoogleDriveOptions,
    private readonly secrets: SecretStore
  ) {
    if (opts.folderId) this.resolvedFolderId = opts.folderId;
  }

  private async getAccessToken(): Promise<string> {
    if (this.cachedAccessToken && Date.now() < this.cachedAccessToken.expiresAt - 30_000) {
      return this.cachedAccessToken.token;
    }
    const rawSecret = await this.secrets.get(this.opts.secretName, 'CROSSMEM_GDRIVE_SECRET');
    if (!rawSecret) {
      throw new Error(`Missing Google Drive credentials in secret "${this.opts.secretName}"`);
    }

    let cred: GoogleCredentialJson;
    try {
      cred = JSON.parse(rawSecret) as GoogleCredentialJson;
    } catch {
      cred = { accessToken: rawSecret };
    }

    if (cred.accessToken && !cred.refreshToken) {
      this.cachedAccessToken = { token: cred.accessToken, expiresAt: Date.now() + 45 * 60_000 };
      return cred.accessToken;
    }
    if (!cred.clientId || !cred.clientSecret || !cred.refreshToken) {
      throw new Error('Google Drive secret must provide accessToken or {clientId, clientSecret, refreshToken}');
    }

    const body = new URLSearchParams({
      client_id: cred.clientId,
      client_secret: cred.clientSecret,
      refresh_token: cred.refreshToken,
      grant_type: 'refresh_token',
    });
    const res = await fetch(this.opts.oauthTokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      throw new Error(`Google OAuth token exchange failed: HTTP ${res.status}`);
    }
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) {
      throw new Error('Google OAuth response missing access_token');
    }
    const ttlMs = Math.max(60, Number(data.expires_in || 3600)) * 1000;
    this.cachedAccessToken = { token: data.access_token, expiresAt: Date.now() + ttlMs };
    return data.access_token;
  }

  private async apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
    const token = await this.getAccessToken();
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
      signal: init.signal ?? AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      throw new Error(`Google Drive API error: HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  private async ensureFolder(): Promise<string> {
    if (this.resolvedFolderId) return this.resolvedFolderId;
    const base = this.opts.apiBaseUrl.replace(/\/+$/, '');
    const safeName = this.opts.folderName.replace(/'/g, "\\'");
    const q = `name='${safeName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const searchUrl = `${base}/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5`;
    const found = await this.apiJson<{ files?: { id: string; name: string }[] }>(searchUrl);
    if (found.files && found.files.length > 0) {
      this.resolvedFolderId = found.files[0].id;
      return this.resolvedFolderId;
    }

    const created = await this.apiJson<{ id: string }>(`${base}/drive/v3/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: this.opts.folderName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    });
    this.resolvedFolderId = created.id;
    return this.resolvedFolderId;
  }

  async testConnection(): Promise<{ ok: boolean; detail: string }> {
    const folderId = await this.ensureFolder();
    return { ok: true, detail: `Google Drive connected (folderId=${folderId})` };
  }

  async list(limit = 50): Promise<RemoteArchiveItem[]> {
    const folderId = await this.ensureFolder();
    const base = this.opts.apiBaseUrl.replace(/\/+$/, '');
    const q = `'${folderId}' in parents and trashed=false`;
    const url = `${base}/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,size,modifiedTime,appProperties)&pageSize=${Math.min(Math.max(limit, 1), 100)}`;
    const data = await this.apiJson<{
      files?: { id: string; name: string; size?: string; modifiedTime?: string; appProperties?: Record<string, string> }[];
    }>(url);
    return (data.files || []).map((f) => ({
      id: f.id,
      name: f.name,
      size: Number(f.size || 0),
      sha256: f.appProperties?.sha256,
      modifiedAt: f.modifiedTime,
    }));
  }

  async upload(localPath: string): Promise<UploadArchiveResult> {
    const src = await assertSafeArchiveFile(localPath);
    const folderId = await this.ensureFolder();
    const base = this.opts.apiBaseUrl.replace(/\/+$/, '');

    // Check deduplication by appProperties.sha256
    const q = `'${folderId}' in parents and trashed=false and appProperties has { key='sha256' and value='${src.sha256}' }`;
    const dupUrl = `${base}/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,size)&pageSize=1`;
    const existing = await this.apiJson<{ files?: { id: string; name: string; size?: string }[] }>(dupUrl);
    if (existing.files && existing.files.length > 0) {
      const f = existing.files[0];
      return {
        provider: this.provider,
        id: f.id,
        name: f.name,
        sha256: src.sha256,
        bytes: Number(f.size || src.bytes),
        deduplicated: true,
      };
    }

    const token = await this.getAccessToken();
    const remoteName = `${src.sha256}${src.ext}`;
    const initRes = await fetch(`${base}/upload/drive/v3/files?uploadType=resumable&fields=id,name,size`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(src.bytes),
      },
      body: JSON.stringify({
        name: remoteName,
        parents: [folderId],
        appProperties: {
          sha256: src.sha256,
          originalName: src.fileName,
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!initRes.ok) {
      throw new Error(`Google Drive resumable init failed: HTTP ${initRes.status}`);
    }
    const sessionUri = initRes.headers.get('location');
    if (!sessionUri) {
      throw new Error('Google Drive resumable upload missing Location header');
    }

    const chunkSize = Math.max(16, this.opts.chunkSizeBytes);
    const handle = await fsOpen(src.fullPath, 'r');
    let uploadedResult: { id?: string; name?: string; size?: string } | null = null;
    try {
      let offset = 0;
      while (offset < src.bytes || (src.bytes === 0 && offset === 0)) {
        const toRead = Math.min(chunkSize, Math.max(0, src.bytes - offset));
        const buf = Buffer.allocUnsafe(toRead);
        if (toRead > 0) {
          await handle.read(buf, 0, toRead, offset);
        }
        const end = offset + toRead - 1;
        const rangeHeader = src.bytes === 0 ? 'bytes */0' : `bytes ${offset}-${end}/${src.bytes}`;
        const chunkRes = await fetch(sessionUri, {
          method: 'PUT',
          headers: {
            'Content-Length': String(toRead),
            'Content-Range': rangeHeader,
          },
          body: buf,
          signal: AbortSignal.timeout(120_000),
        });
        if (chunkRes.status === 308) {
          offset += toRead;
          continue;
        }
        if (chunkRes.ok) {
          uploadedResult = (await chunkRes.json().catch(() => ({}))) as { id?: string; name?: string; size?: string };
          break;
        }
        throw new Error(`Google Drive chunk upload failed: HTTP ${chunkRes.status}`);
      }
    } finally {
      await handle.close();
    }

    if (!uploadedResult?.id) {
      throw new Error('Google Drive upload completed without file id');
    }

    return {
      provider: this.provider,
      id: uploadedResult.id,
      name: uploadedResult.name || remoteName,
      sha256: src.sha256,
      bytes: src.bytes,
      deduplicated: false,
    };
  }

  async download(remoteIdOrName: string, destinationPath: string): Promise<DownloadArchiveResult> {
    let targetId = remoteIdOrName.trim();
    if (!targetId) throw new Error('Remote file id or name is required');

    // If caller passed a filename or sha256 instead of fileId, resolve via list
    if (targetId.includes('.') || /^[a-f0-9]{64}$/i.test(targetId)) {
      const items = await this.list(100);
      const hit = items.find((i) => i.id === targetId || i.name === targetId || i.sha256 === targetId);
      if (hit) targetId = hit.id;
    }

    const token = await this.getAccessToken();
    const base = this.opts.apiBaseUrl.replace(/\/+$/, '');
    const res = await fetch(`${base}/drive/v3/files/${encodeURIComponent(targetId)}?alt=media`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) {
      throw new Error(`Google Drive download failed: HTTP ${res.status}`);
    }
    const data = Buffer.from(await res.arrayBuffer());
    await atomicWrite(destinationPath, data);
    const sha = await fileSha256(destinationPath);
    return {
      provider: this.provider,
      id: targetId,
      destinationPath,
      sha256: sha,
      bytes: data.byteLength,
    };
  }
}
