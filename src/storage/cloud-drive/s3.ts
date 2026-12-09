import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { SecretStore } from '../../config/secrets.js';
import { atomicWrite, fileSha256, sha256 } from '../fs-utils.js';
import { assertSafeArchiveFile } from './guard.js';
import type {
  CloudDriveProvider,
  DownloadArchiveResult,
  RemoteArchiveItem,
  UploadArchiveResult,
} from './types.js';

export interface S3Options {
  endpoint: string;
  region: string;
  bucket: string;
  prefix: string;
  secretName: string;
}

interface S3Credentials {
  accessKeyId: string;
  secretAccessKey: string;
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

export class S3Provider implements CloudDriveProvider {
  readonly provider = 's3' as const;

  constructor(
    private readonly opts: S3Options,
    private readonly secrets: SecretStore
  ) {}

  private async getCredentials(): Promise<S3Credentials> {
    const raw = await this.secrets.get(this.opts.secretName, 'CROSSMEM_S3_SECRET');
    if (!raw) {
      throw new Error(`Missing S3 credentials in secret "${this.opts.secretName}"`);
    }
    const parsed = JSON.parse(raw) as Partial<S3Credentials>;
    if (!parsed.accessKeyId || !parsed.secretAccessKey) {
      throw new Error('S3 secret must be JSON with accessKeyId and secretAccessKey');
    }
    return { accessKeyId: parsed.accessKeyId, secretAccessKey: parsed.secretAccessKey };
  }

  private cleanPrefix(): string {
    return this.opts.prefix.replace(/^\/+|\/+$/g, '');
  }

  private async signedFetch(
    method: string,
    objectKey: string,
    query: Record<string, string> = {},
    body: Buffer = Buffer.alloc(0),
    extraHeaders: Record<string, string> = {}
  ): Promise<Response> {
    const creds = await this.getCredentials();
    const base = this.opts.endpoint.replace(/\/+$/, '');
    const keyPath = objectKey ? `/${objectKey.replace(/^\/+/, '')}` : '';
    const rawUrl = new URL(`${base}/${encodeURIComponent(this.opts.bucket)}${keyPath}`);
    const sortedQuery = Object.entries(query).sort(([a], [b]) => a.localeCompare(b));
    for (const [k, v] of sortedQuery) rawUrl.searchParams.set(k, v);

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256(body);

    const headersToSign: Record<string, string> = {
      host: rawUrl.host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    };
    for (const [k, v] of Object.entries(extraHeaders)) {
      headersToSign[k.toLowerCase()] = v.trim();
    }

    const signedKeys = Object.keys(headersToSign).sort();
    const canonicalHeaders = signedKeys.map((k) => `${k}:${headersToSign[k]}\n`).join('');
    const signedHeaders = signedKeys.join(';');
    const canonicalQuery = sortedQuery
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');

    const canonicalRequest = [
      method.toUpperCase(),
      rawUrl.pathname,
      canonicalQuery,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const scope = `${dateStamp}/${this.opts.region}/s3/aws4_request`;
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');

    const kDate = hmac(`AWS4${creds.secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, this.opts.region);
    const kService = hmac(kRegion, 's3');
    const kSigning = hmac(kService, 'aws4_request');
    const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

    const authorization = `AWS4-HMAC-SHA256 Credential=${creds.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    return await fetch(rawUrl.toString(), {
      method,
      headers: {
        ...extraHeaders,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
        Authorization: authorization,
      },
      body: method === 'PUT' || method === 'POST' ? new Uint8Array(body) : undefined,
      signal: AbortSignal.timeout(120_000),
    });
  }

  async testConnection(): Promise<{ ok: boolean; detail: string }> {
    const res = await this.signedFetch('GET', '', { 'list-type': '2', 'max-keys': '1' });
    if (!res.ok) {
      throw new Error(`S3 connection check failed: HTTP ${res.status}`);
    }
    return { ok: true, detail: `S3 connected (bucket=${this.opts.bucket})` };
  }

  async list(limit = 50): Promise<RemoteArchiveItem[]> {
    const prefix = this.cleanPrefix();
    const res = await this.signedFetch('GET', '', {
      'list-type': '2',
      'max-keys': String(Math.min(Math.max(limit, 1), 1000)),
      ...(prefix ? { prefix: `${prefix}/` } : {}),
    });
    if (!res.ok) {
      throw new Error(`S3 ListObjectsV2 failed: HTTP ${res.status}`);
    }
    const xml = await res.text();
    const items: RemoteArchiveItem[] = [];
    const blocks = xml.match(/<Contents>[\s\S]*?<\/Contents>/gi) || [];
    for (const block of blocks) {
      const keyMatch = block.match(/<Key>([\s\S]*?)<\/Key>/i);
      const sizeMatch = block.match(/<Size>(\d+)<\/Size>/i);
      const modMatch = block.match(/<LastModified>([\s\S]*?)<\/LastModified>/i);
      const key = keyMatch ? keyMatch[1].trim() : '';
      if (!key) continue;
      const name = key.split('/').pop() || key;
      const shaMatch = name.match(/^([a-f0-9]{64})(?:\.|$)/i);
      items.push({
        id: key,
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
    const prefix = this.cleanPrefix();
    const remoteName = `${src.sha256}${src.ext}`;
    const objectKey = prefix ? `${prefix}/${remoteName}` : remoteName;

    const headRes = await this.signedFetch('HEAD', objectKey);
    if (headRes.ok) {
      return {
        provider: this.provider,
        id: objectKey,
        name: remoteName,
        sha256: src.sha256,
        bytes: src.bytes,
        deduplicated: true,
      };
    }

    const payload = await readFile(src.fullPath);
    const putRes = await this.signedFetch('PUT', objectKey, {}, payload, {
      'Content-Type': 'application/octet-stream',
      'x-amz-meta-sha256': src.sha256,
      'x-amz-meta-original-name': encodeURIComponent(src.fileName),
    });
    if (!putRes.ok) {
      throw new Error(`S3 PUT failed: HTTP ${putRes.status}`);
    }
    return {
      provider: this.provider,
      id: objectKey,
      name: remoteName,
      sha256: src.sha256,
      bytes: src.bytes,
      deduplicated: false,
    };
  }

  async download(remoteIdOrName: string, destinationPath: string): Promise<DownloadArchiveResult> {
    const prefix = this.cleanPrefix();
    const key = remoteIdOrName.includes('/') || !prefix ? remoteIdOrName : `${prefix}/${remoteIdOrName}`;
    const res = await this.signedFetch('GET', key);
    if (!res.ok) {
      throw new Error(`S3 GET failed: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await atomicWrite(destinationPath, buf);
    const sha = await fileSha256(destinationPath);
    return {
      provider: this.provider,
      id: key,
      destinationPath,
      sha256: sha,
      bytes: buf.byteLength,
    };
  }
}
