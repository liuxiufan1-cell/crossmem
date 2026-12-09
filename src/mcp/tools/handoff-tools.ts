import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { CrossmemConfig } from '../../config/schema.js';
import { loadManualHandoff, saveManualHandoff } from '../../handoff/store.js';
import { errorResult, textResult, WRITE_ANNOTATIONS } from '../helpers.js';

export function registerHandoffTools(server: McpServer, config: CrossmemConfig): void {
  const clientName = process.env.CROSSMEM_CLIENT || 'unknown-client';

  server.registerTool(
    'handoff_save',
    {
      description: 'Save a per-project cross-client handoff state so another AI client can resume seamlessly.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        project: z.string().min(1),
        cwd: z.string().optional(),
        summary: z.string().min(1),
        blockers: z.string().optional(),
        next_steps: z.string().min(1),
      },
    },
    async ({ project, cwd, summary, blockers, next_steps }) => {
      try {
        const res = await saveManualHandoff(config.stateDir, {
          project,
          cwd,
          fromClient: clientName,
          summary,
          blockers,
          nextSteps: next_steps,
        });
        return textResult({ status: 'ok', ...res });
      } catch (err) {
        return errorResult(`Save handoff failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'handoff_load',
    {
      description: 'Load a per-project handoff state and optionally clear it (plus auto-checkpoints).',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        clear: z.boolean().optional(),
        project: z.string().optional(),
        cwd: z.string().optional(),
      },
    },
    async ({ clear = false, project, cwd }) => {
      try {
        const ttlMs = config.handoff.ttlHours * 60 * 60 * 1000;
        const res = await loadManualHandoff(config.stateDir, {
          clear,
          project,
          cwd,
          consumerClient: clientName,
          ttlMs,
        });
        return textResult(res);
      } catch (err) {
        return errorResult(`Load handoff failed: ${(err as Error).message}`);
      }
    }
  );
}
