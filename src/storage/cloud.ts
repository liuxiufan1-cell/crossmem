import { randomUUID } from 'node:crypto';
import type { CloudConfig } from '../config/schema.js';
import type { SecretStore } from '../config/secrets.js';
import { truncateText } from '../search/ranker.js';
import type { EvidenceStatus } from './vault.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface CloudKnowledgeSummary {
  id: string;
  canonicalKey: string;
  title: string;
  category: string;
  evidenceStatus: EvidenceStatus;
  askCount: number;
  mastery: number | null;
  archiveRef?: string;
  summary: string;
  contentExcerpt: string;
}

export interface UpsertKnowledgeInput {
  id: string;
  title: string;
  content: string;
  summary: string;
  tags: string[];
  evidenceStatus: EvidenceStatus;
  archiveRef?: string;
  baseRevision?: number;
  relPath?: string;
}

export interface UpsertKnowledgeResult {
  syncRevision: number;
  canonicalKey: string;
  noteLinkSynced?: boolean;
}

export interface CloudSyncAdapter {
  readonly enabled: boolean;
  searchKnowledge(query: string, limit?: number): Promise<CloudKnowledgeSummary[]>;
  upsertKnowledge(card: UpsertKnowledgeInput): Promise<UpsertKnowledgeResult>;
  stats(): Promise<Record<string, unknown>>;
}

export class NoopCloudAdapter implements CloudSyncAdapter {
  readonly enabled = false;

  async searchKnowledge(): Promise<CloudKnowledgeSummary[]> {
    return [];
  }

  async upsertKnowledge(): Promise<UpsertKnowledgeResult> {
    throw new Error('Cloud sync is disabled (Local-First mode)');
  }

  async stats(): Promise<Record<string, unknown>> {
    return { enabled: false, mode: 'local-first' };
  }
}

export class SlimSupabaseAdapter implements CloudSyncAdapter {
  readonly enabled: boolean;
  private readonly url: string;
  private readonly publishableKey: string;
  private readonly secretName: string;
  private readonly secrets: SecretStore;

  constructor(config: CloudConfig, secrets: SecretStore) {
    this.enabled = config.enabled && config.provider === 'supabase' && Boolean(config.url);
    this.url = config.url.replace(/\/+$/, '');
    this.publishableKey = config.publishableKey;
    this.secretName = config.secretName;
    this.secrets = secrets;
  }

  private async rpc<T>(method: string, args: Record<string, unknown>): Promise<T> {
    if (!this.enabled) throw new Error('Supabase cloud adapter is not enabled');
    const token = await this.secrets.get(this.secretName, 'CROSSMEM_CLOUD_TOKEN');
    if (!token) throw new Error('Cloud runtime secret is not configured');

    const res = await fetch(`${this.url}/rest/v1/rpc/pks_gateway`, {
      method: 'POST',
      headers: {
        apikey: this.publishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_token: token, p_method: method, p_args: args }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      throw new Error(`Cloud gateway error: HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  async searchKnowledge(query: string, limit = 10): Promise<CloudKnowledgeSummary[]> {
    const raw = await this.rpc<Record<string, any>[]>('pks_search', { p_query: query, p_limit: limit, p_offset: 0 });
    const list = Array.isArray(raw) ? raw : [];
    // Never forward full raw message trees into model context
    return list.slice(0, limit).map((it) => ({
      id: String(it.id || ''),
      canonicalKey: String(it.canonical_key || ''),
      title: String(it.title || ''),
      category: String(it.category || 'general'),
      evidenceStatus: (it.evidence_status || 'unverified') as EvidenceStatus,
      askCount: Number(it.ask_count || 0),
      mastery: it.mastery ?? null,
      archiveRef: typeof it.metadata?.archive_ref === 'string' ? it.metadata.archive_ref : undefined,
      summary: truncateText(String(it.summary || ''), 240),
      contentExcerpt: truncateText(String(it.content || ''), 600),
    }));
  }

  async upsertKnowledge(card: UpsertKnowledgeInput): Promise<UpsertKnowledgeResult> {
    if (!UUID_RE.test(card.id)) {
      throw new Error(`Invalid knowledge UUID: "${card.id}"`);
    }
    const res = await this.rpc<Record<string, any>>('pks_sync_write', {
      p_id: card.id,
      p_base_revision: card.baseRevision ?? 0,
      p_operation: randomUUID(),
      p_document: {
        title: card.title,
        content: card.content,
        summary: card.summary,
        tags: card.tags,
      },
      p_base: {},
      p_device: 'crossmem-client',
    });
    const syncRevision = Number(res?.remote?.sync_revision || 1);
    const canonicalKey = String(res?.remote?.canonical_key || '');
    let noteLinkSynced: boolean | undefined;
    if (card.relPath) {
      try {
        await this.rpc('pks_sync_note', {
          p_id: card.id,
          p_path: card.relPath,
          p_revision: syncRevision,
          p_status: 'synced',
        });
        noteLinkSynced = true;
      } catch {
        noteLinkSynced = false;
      }
    }
    return {
      syncRevision,
      canonicalKey,
      ...(noteLinkSynced !== undefined ? { noteLinkSynced } : {}),
    };
  }

  async stats(): Promise<Record<string, unknown>> {
    return await this.rpc<Record<string, unknown>>('pks_stats', { p_category: '' });
  }
}

export function createCloudAdapter(config: CloudConfig, secrets: SecretStore): CloudSyncAdapter {
  if (config.enabled && config.provider === 'supabase' && config.url) {
    return new SlimSupabaseAdapter(config, secrets);
  }
  return new NoopCloudAdapter();
}
