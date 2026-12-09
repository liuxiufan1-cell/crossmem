import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { CrossmemConfig } from '../../config/schema.js';
import {
  getRecentProjectMemories,
  normalizeProjectTarget,
  saveExplicitMemory,
  searchSessionMemories,
} from '../../memory/store.js';
import { errorResult, READ_ONLY_ANNOTATIONS, textResult, WRITE_ANNOTATIONS } from '../helpers.js';

export function registerMemoryTools(server: McpServer, config: CrossmemConfig): void {
  const clientName = process.env.CROSSMEM_CLIENT || 'unknown-client';

  server.registerTool(
    'search_memories',
    {
      description: 'Search distilled cross-client session memories (or list recent project memories when query is omitted).',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        query: z.string().optional().describe('Optional search keywords; omit to return recent memories'),
        project: z.string().optional().describe('Optional project name filter'),
        cwd: z.string().optional().describe('Optional workspace path to match project'),
        limit: z.number().int().min(1).max(20).optional().describe('Max results, default 5'),
      },
    },
    async ({ query, project, cwd, limit = 5 }) => {
      try {
        const target = cwd || project ? normalizeProjectTarget(cwd, project) : null;
        if (query && query.trim()) {
          const items = searchSessionMemories(config.stateDir, query, {
            projectKey: target?.projectKey,
            projectName: target?.projectName,
            limit,
          });
          return textResult({ source: 'session_memories', query, count: items.length, items });
        }
        const items = getRecentProjectMemories(config.stateDir, {
          projectKey: target?.projectKey,
          projectName: target?.projectName,
          limit,
        });
        return textResult({ source: 'session_memories', mode: 'recent', count: items.length, items });
      } catch (err) {
        return errorResult(`Search memories failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'save_memory',
    {
      description: 'Save a distilled cross-client working memory item for the current project.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        title: z.string().min(1).describe('Short title of the decision, fix, or finding'),
        summary: z.string().min(1).describe('Concise distilled summary'),
        project: z.string().optional().describe('Project name'),
        cwd: z.string().optional().describe('Workspace path'),
        files: z.string().optional().describe('Comma-separated related file paths'),
      },
    },
    async ({ title, summary, project, cwd, files }) => {
      try {
        const res = saveExplicitMemory(config.stateDir, {
          cwd,
          projectName: project,
          client: clientName,
          title,
          summary,
          filesMentioned: files,
        });
        return textResult({ status: 'ok', ...res });
      } catch (err) {
        return errorResult(`Save memory failed: ${(err as Error).message}`);
      }
    }
  );
}
