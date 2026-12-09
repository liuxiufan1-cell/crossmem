import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { CrossmemConfig } from '../../config/schema.js';
import type { CloudSyncAdapter } from '../../storage/cloud.js';
import { searchLocalHistory, searchLocalKnowledge } from '../../storage/index-db.js';
import { errorResult, READ_ONLY_ANNOTATIONS, textResult } from '../helpers.js';

export function registerSearchTools(
  server: McpServer,
  config: CrossmemConfig,
  cloud: CloudSyncAdapter
): void {
  server.registerTool(
    'search_knowledge',
    {
      description: 'Search local FTS5 + synonym-expanded knowledge cards (verified > handbook > unverified). Falls back to cloud if enabled.',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        query: z.string().min(1).describe('Search query'),
        limit: z.number().int().min(1).max(30).optional().describe('Max results, default from config'),
        max_chars: z.number().int().min(100).max(2000).optional().describe('Max excerpt chars per item'),
        include_cloud: z.boolean().optional().describe('Also query cloud adapter if enabled'),
      },
    },
    async ({ query, limit, max_chars, include_cloud = false }) => {
      try {
        const localHits = searchLocalKnowledge(config, query, {
          limit: limit ?? config.search.defaultLimit,
          maxChars: max_chars ?? config.search.maxCharsPerItem,
          allowShortQuery: true,
        });
        let cloudHits: unknown[] = [];
        if (include_cloud && cloud.enabled) {
          cloudHits = await cloud.searchKnowledge(query, limit ?? config.search.defaultLimit).catch(() => []);
        }
        return textResult({
          source: cloudHits.length ? 'local+cloud' : 'local',
          query,
          count: localHits.length,
          notice: 'Items marked unverified have not been manually confirmed; use verify_note after confirmation.',
          items: localHits,
          ...(cloudHits.length ? { cloudItems: cloudHits } : {}),
        });
      } catch (err) {
        return errorResult(`Search failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'search_history',
    {
      description: 'Offline search across compressed historical conversation turns (conv-turns.jsonl.gz).',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        query: z.string().min(2).describe('Search query'),
        limit: z.number().int().min(1).max(30).optional().describe('Max results, default 5'),
        max_chars: z.number().int().min(100).max(2000).optional().describe('Max answer chars per turn, default 600'),
      },
    },
    async ({ query, limit = 5, max_chars = 600 }) => {
      try {
        const items = searchLocalHistory(config, query, limit, max_chars);
        return textResult({ source: 'local_snapshot', query, count: items.length, items });
      } catch (err) {
        return errorResult(`History search failed: ${(err as Error).message}`);
      }
    }
  );
}
