#!/usr/bin/env node
import {handoffRule} from '../cli/client-config.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig } from '../config/loader.js';
import { createSecretStore } from '../config/secrets.js';
import { createCloudAdapter } from '../storage/cloud.js';
import { createCloudDriveProvider } from '../storage/cloud-drive/factory.js';
import {registerIdentityTools} from './tools/identity-tools.js';
import { registerArchiveTools } from './tools/archive-tools.js';
import { registerHandoffTools } from './tools/handoff-tools.js';
import { registerKnowledgeTools } from './tools/knowledge-tools.js';
import { registerMemoryTools } from './tools/memory-tools.js';
import { registerRecoveryTools } from './tools/recovery-tools.js';
import { registerSearchTools } from './tools/search-tools.js';
import { registerUiTools } from './tools/ui-tools.js';
import { readPackageVersion } from '../updater/service.js';
import {installUsage} from './telemetry.js';

export function createCrossmemServer() {
  const config = loadConfig();
  const secrets = createSecretStore(config.stateDir);
  const cloud = createCloudAdapter(config.cloud, secrets);
  const cloudDrive = createCloudDriveProvider(config, secrets);

  const server = new McpServer({ name: 'crossmem', version: readPackageVersion() }, {instructions:handoffRule});
  installUsage(server,config.stateDir);
  registerIdentityTools(server,config);
  registerSearchTools(server, config, cloud);
  registerRecoveryTools(server, config);
  registerKnowledgeTools(server, config);
  registerMemoryTools(server, config);
  registerHandoffTools(server, config);
  registerArchiveTools(server, config, cloud, cloudDrive);
  registerUiTools(server, config);

  return server;
}

const server = createCrossmemServer();
await server.connect(new StdioServerTransport());
