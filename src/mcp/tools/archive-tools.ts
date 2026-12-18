import { existsSync } from 'node:fs';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { CrossmemConfig } from '../../config/schema.js';
import type { CloudSyncAdapter } from '../../storage/cloud.js';
import type { CloudDriveProvider } from '../../storage/cloud-drive/types.js';
import { buildLocalIndex, indexDbPath } from '../../storage/index-db.js';
import { countSessionMemories } from '../../memory/store.js';
import { defaultSnapshotPath, extractSnapshotFromZip } from '../../storage/snapshot.js';
import { readVaultNote, writeVaultNote } from '../../storage/vault.js';
import { errorResult, READ_ONLY_ANNOTATIONS, textResult, WRITE_ANNOTATIONS } from '../helpers.js';

function compactCloudStats(raw: Record<string, unknown>): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, unknown> = {};
  for (const key of ['enabled', 'mode', 'knowledge', 'messages', 'pending', 'events', 'repeated_total']) {
    if (key in raw) out[key] = raw[key];
  }
  return Object.keys(out).length ? out : raw;
}

export function registerArchiveTools(
  server: McpServer,
  config: CrossmemConfig,
  cloud: CloudSyncAdapter,
  cloudDrive: CloudDriveProvider | null
): void {
  server.registerTool(
    'rebuild_index',
    {
      description: 'Rebuild the local SQLite FTS5 index from vault notes and lightweight conversation snapshot.',
      annotations: WRITE_ANNOTATIONS,
    },
    async () => {
      try {
        const res = buildLocalIndex(config);
        return textResult({ status: 'ok', ...res });
      } catch (err) {
        return errorResult(`Rebuild index failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'archive_test',
    {
      description: 'Test connectivity to the configured direct cloud-drive or local cold-archive provider.',
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => {
      try {
        if (!cloudDrive) {
          return errorResult('Cold archive provider is not configured');
        }
        const res = await cloudDrive.testConnection();
        return textResult({ provider: cloudDrive.provider, ...res });
      } catch (err) {
        return errorResult(`Archive connection test failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'archive_list',
    {
      description: 'List archived raw bundles stored in the configured cloud-drive or local cold archive.',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        limit: z.number().int().min(1).max(200).optional().describe('Max items to return, default 50'),
      },
    },
    async ({ limit = 50 }) => {
      try {
        if (!cloudDrive) {
          return errorResult('Cold archive provider is not configured');
        }
        const items = await cloudDrive.list(limit);
        return textResult({ provider: cloudDrive.provider, count: items.length, items });
      } catch (err) {
        return errorResult(`Archive list failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'archive_file',
    {
      description: 'Upload a raw export archive or backup directly to the configured cloud drive (Google Drive / WebDAV / S3) or local cold archive with SHA-256 verification.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        source_path: z.string().min(1).describe('Local file path to archive'),
      },
    },
    async ({ source_path }) => {
      try {
        if (!cloudDrive) {
          return errorResult('Cold archive provider is not configured');
        }
        const res = await cloudDrive.upload(source_path);
        return textResult({ status: 'ok', ...res });
      } catch (err) {
        return errorResult(`Archive upload failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'archive_download',
    {
      description: 'Download a raw archive bundle from the configured cloud drive to a local destination path and verify SHA-256.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        remote_id_or_name: z.string().min(1).describe('Remote file ID, object key, or filename'),
        destination_path: z.string().min(1).describe('Local destination file path'),
      },
    },
    async ({ remote_id_or_name, destination_path }) => {
      try {
        if (!cloudDrive) {
          return errorResult('Cold archive provider is not configured');
        }
        const res = await cloudDrive.download(remote_id_or_name, destination_path);
        return textResult({ status: 'ok', ...res });
      } catch (err) {
        return errorResult(`Archive download failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'import_snapshot',
    {
      description: 'Extract a ChatGPT export ZIP into the lightweight local conversation snapshot and rebuild FTS5 index.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        zip_path: z.string().min(1).describe('Path to the ChatGPT export ZIP archive'),
        merge: z.boolean().optional().describe('Merge into existing snapshot by turn ID (default true)'),
      },
    },
    async ({ zip_path, merge = true }) => {
      try {
        const snap = await extractSnapshotFromZip(zip_path, defaultSnapshotPath(config.stateDir), {
          mergeExisting: merge,
        });
        const idx = buildLocalIndex(config);
        return textResult({ status: 'ok', snapshot: snap, index: idx });
      } catch (err) {
        return errorResult(`Import snapshot failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'cloud_sync_note',
    {
      description: 'On-demand sync of a single local Markdown knowledge card to the configured Supabase cloud backend.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        path: z.string().min(1).describe('Relative path of the note inside vault'),
        base_revision: z.number().int().min(0).optional().describe('Optional base revision override'),
      },
    },
    async ({ path, base_revision }) => {
      try {
        if (!cloud.enabled) {
          return errorResult('Cloud sync is disabled in config');
        }
        const note = await readVaultNote(config, path);
        const frontmatterRev = Number(note.meta?.sync_revision);
        const baseRevision =
          base_revision ?? (Number.isInteger(frontmatterRev) && frontmatterRev >= 0 ? frontmatterRev : 0);

        const syncRes = await cloud.upsertKnowledge({
          id: note.id,
          title: note.doc.title,
          content: note.doc.content,
          summary: note.doc.summary,
          tags: note.doc.tags,
          evidenceStatus: note.evidenceStatus,
          baseRevision,
          relPath: note.relPath,
        });

        await writeVaultNote(config, {
          path: note.relPath,
          content: note.doc.content,
          title: note.doc.title,
          summary: note.doc.summary,
          tags: note.doc.tags,
          mode: 'overwrite',
          evidenceStatus: note.evidenceStatus,
          extraMeta: {
            sync_revision: syncRes.syncRevision,
            ...(syncRes.canonicalKey ? { canonical_key: syncRes.canonicalKey } : {}),
            last_synced_at: new Date().toISOString(),
          },
        }, note.raw);

        return textResult({ status: 'ok', path: note.relPath, id: note.id, ...syncRes });
      } catch (err) {
        return errorResult(`Cloud sync note failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'system_status',
    {
      description: 'Report Local-First storage, index, snapshot, direct cloud-drive archive, and optional cloud DB status.',
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => {
      try {
        const rawStats = await cloud.stats().catch((e) => ({ error: (e as Error).message }));
        return textResult({
          preset: config.preset,
          vaultDirExists: existsSync(config.vaultDir),
          indexExists: existsSync(indexDbPath(config)),
          snapshotExists: existsSync(defaultSnapshotPath(config.stateDir)),
          sessionMemoryCount: countSessionMemories(config.stateDir),
          coldArchiveConfigured: Boolean(cloudDrive),
          coldArchiveProvider: cloudDrive?.provider ?? 'none',
          cloudEnabled: cloud.enabled,
          cloudStats: compactCloudStats(rawStats as Record<string, unknown>),
        });
      } catch (err) {
        return errorResult(`Status check failed: ${(err as Error).message}`);
      }
    }
  );
}
