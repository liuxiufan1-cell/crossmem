import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { development, loadConfig } from '../../config/loader.js';
import type { CrossmemConfig } from '../../config/schema.js';
import { handleUiAction, type UiActionName } from '../../ui/service.js';
import { checkForUpdate } from '../../updater/service.js';
import { errorResult, READ_ONLY_ANNOTATIONS, textResult } from '../helpers.js';

export const SETTINGS_UI_URI = 'ui://crossmem/settings.html';

export function resolveUiHtmlPath(): string {
  const override = process.env.CROSSMEM_UI_HTML?.trim();
  if (override && existsSync(override)) {
    return resolve(override);
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const pkgRoot = existsSync(join(here, '../../../package.json'))
    ? resolve(here, '../../..')
    : resolve(here, '../../../..');
  return join(pkgRoot, 'dist', 'ui', 'settings.html');
}

export function loadUiHtml(): string {
  const htmlPath = resolveUiHtmlPath();
  if (!existsSync(htmlPath)) {
    throw new Error(`Settings UI bundle not found at ${htmlPath}. Run "npm run build" first.`);
  }
  const html = readFileSync(htmlPath, 'utf8');
  if (!development) return html;
  return html.replace('<title>', '<title>Dev · 开发版 | ')
    .replace('<h1>', '<h1><span style="color:#fff;background:#a7430a;padding:4px 10px;border-radius:8px;font-size:13px">Dev · 开发版</span>')
    .replace('<div class="shell">','<div class="shell"><div style="background:#fff3dd;color:#843a09;padding:10px 16px;border-radius:10px;font-weight:600">开发测试 · 共用 Obsidian 知识库，仅写入开发分区。任务与索引独立，云端、在线更新和客户端接入已停用。</div>')
    .replace(/<(button|input|select) id="(btnApplyClients|btnApplyUpdate|btnCheckUpdate|updateEnabled|updateAutoApply|updateIntervalHours|updateRepo|vaultDir|stateDir|cloudProvider|archiveProvider|btnTestArchive|btnTestCloud|layout\w+)"/g,match=>match+' disabled');
}

export function registerUiTools(server: McpServer, config?: CrossmemConfig): void {
  server.registerResource(
    'crossmem-settings-ui',
    SETTINGS_UI_URI,
    {
      title: 'CrossMem Settings Center',
      description: 'Interactive CrossMem settings UI for Obsidian vault, cloud database, cold archive, and three-client setup.',
      mimeType: 'text/html;profile=mcp-app',
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
    async () => ({
      contents: [
        {
          uri: SETTINGS_UI_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: loadUiHtml(),
        },
      ],
    })
  );

  server.registerTool(
    'open_crossmem_settings',
    {
      title: 'CrossMem Settings',
      description: 'Open the interactive CrossMem visual settings center (Obsidian vault, Supabase cloud DB, cold archive, and three-client setup).',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        section: z.enum(['all', 'vault', 'cloud', 'archive', 'clients']).optional().describe('Optional section focus'),
      },
      _meta: {
        ui: {
          resourceUri: SETTINGS_UI_URI,
        },
        'com.google.antigravity/ui': {
          entrypoints: [
            { type: 'aux_pane', title: 'CrossMem Settings' },
            { type: 'global', title: 'CrossMem Settings' },
          ],
        },
      },
    },
    async () => {
      try {
        const state = await handleUiAction('getState');
        return {
          content: [
            {
              type: 'text',
              text: 'CrossMem Settings Center opened. For terminal or clients without embedded MCP Apps UI, run "npm run ui" in the CrossMem directory to open the identical web settings page locally.',
            },
          ],
          structuredContent: state,
        };
      } catch (err) {
        return errorResult(`Failed to load settings state: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'crossmem_ui_action',
    {
      title: 'CrossMem UI Action',
      description: 'Internal app-only action dispatcher for the CrossMem settings UI.',
      inputSchema: {
        action: z.enum([
          'taskLookup', 'dashboard', 'outcomeText', 'cardPage', 'cardEvents', 'identity', 'lessonPage', 'lessonReview', 'lessonCapture', 'lessonRetry', 'taskCreate', 'taskEdit', 'saveOutcome', 'modelStatus', 'modelInstall', 'modelPause', 'modelRemove', 'getState',
          'saveConfig',
          'saveSecret',
          'rebuildIndex',
          'testCloud',
          'testArchive',
          'applyClients',
          'runDoctor',
          'checkUpdate',
          'applyUpdate',
        ]),
        payload: z.record(z.string(), z.unknown()).optional(),
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    async ({ action, payload }) => {
      try {
        const result = await handleUiAction(action as UiActionName, payload ?? {});
        return {
          content: [{ type: 'text', text: String(result.message || 'ok') }],
          structuredContent: result,
        };
      } catch (err) {
        return errorResult((err as Error).message);
      }
    }
  );

  server.registerTool(
    'check_update',
    {
      title: 'Check CrossMem Update',
      description: 'Check GitHub Releases / Tags for a newer CrossMem version.',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        force: z.boolean().optional().describe('Bypass check interval cache and query GitHub immediately'),
      },
    },
    async ({ force }) => {
      try {
        const activeConfig = config ?? loadConfig();
        const res = await checkForUpdate({
          stateDir: activeConfig.stateDir,
          repo: activeConfig.update.repo,
          checkIntervalHours: activeConfig.update.checkIntervalHours,
          force: force ?? false,
        });
        return textResult({
          ...res,
          updateCommand: 'npm run update',
        });
      } catch (err) {
        return errorResult(`Failed to check updates: ${(err as Error).message}`);
      }
    }
  );
}
