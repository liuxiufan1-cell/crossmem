#!/usr/bin/env node
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { parse as parseToml } from 'smol-toml';
import {activateClients,configureHermes,hermesConfig,readHermes,handoffRule} from './client-config.js';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { development, loadConfig, resolveConfigPath } from '../config/loader.js';
import { buildLocalIndex } from '../storage/index-db.js';

export type ClientName = 'antigravity' | 'claude' | 'codex' | 'hermes';

export interface SetupOptions {
  repoDir?: string;
  homeDir?: string;
  vaultDir?: string;
  stateDir?: string;
  configPath?: string;
  nodePath?: string;
  clients?: ClientName[];
  dryRun?: boolean;
  forceConfig?: boolean;
}

export interface SetupResult {
  ok: boolean;
  dryRun: boolean;
  repoDir: string;
  homeDir: string;
  vaultDir: string;
  stateDir: string;
  configPath: string;
  installedClients: ClientName[];
  createdPaths: string[];
  backups: string[];
  indexDocs: number;
  warnings: string[];
}

export interface DoctorCheck {
  name: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  detail: string;
}

export interface DoctorResult {
  ok: boolean;
  checks: DoctorCheck[];
}

export const ALL_CLIENTS: ClientName[] = ['antigravity', 'claude', 'codex'];

export function toPosixPath(p: string): string {
  return resolve(p).replaceAll('\\', '/');
}

export function checkNodeVersion(versionStr = process.versions.node): { ok: boolean; version: string } {
  const [majorStr, minorStr] = versionStr.split('.');
  const major = Number(majorStr || 0);
  const minor = Number(minorStr || 0);
  const ok = major >= 24 || (major === 22 && minor >= 16);
  return { ok, version: versionStr };
}

function defaultRepoDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidate = existsSync(join(here, '../../package.json'))
    ? resolve(here, '../..')
    : resolve(here, '../../..');
  return existsSync(join(candidate, 'package.json')) ? candidate : process.cwd();
}

function ensureDir(dirPath: string, dryRun: boolean, createdPaths: string[]): void {
  if (!existsSync(dirPath)) {
    if (!dryRun) mkdirSync(dirPath, { recursive: true });
    createdPaths.push(dirPath);
  }
}

function backupIfExists(filePath: string, dryRun: boolean, backups: string[]): void {
  if (!existsSync(filePath)) return;
  const bakPath = filePath + '.bak';
  if (!dryRun) {
    if (!existsSync(bakPath)) copyFileSync(filePath,bakPath);
    else if (!readFileSync(filePath).equals(readFileSync(bakPath))) {
      const snapshot = filePath + '.' + Date.now() + '.bak';
      copyFileSync(filePath,snapshot);
      backups.push(snapshot);
      return;
    }
  }
  backups.push(bakPath);
}

function writeJsonFile(filePath: string, data: unknown, dryRun: boolean, createdPaths: string[], backups: string[]): void {
  ensureDir(dirname(filePath), dryRun, createdPaths);
  const serialized=JSON.stringify(data,null,2)+'\n';
  if(existsSync(filePath) && readFileSync(filePath,'utf8')===serialized)return;
  backupIfExists(filePath, dryRun, backups);
  if (!dryRun) {
    writeFileSync(filePath, serialized, 'utf8');
  }
  createdPaths.push(filePath);
}

function buildDefaultConfigJson(vaultDir: string, stateDir: string): Record<string, unknown> {
  return {
    vaultDir: toPosixPath(vaultDir),
    stateDir: toPosixPath(stateDir),
    preset: 'default',
    layout: {
      notes: '01_My_Space/notes',
      inbox: '00_AI_Knowledge/inbox',
      knowledge: '00_AI_Knowledge/cards',
      projects: '01_My_Space/tracking/projects',
      study: '01_My_Space/tracking/study',
      handbooks: '01_My_Space/summaries',
    },
    coldArchive: {
      enabled: false,
      provider: 'none',
    },
    cloud: {
      enabled: false,
      provider: 'none',
    },
  };
}

function buildHomeMarkdown(): string {
  return [
    '# Knowledge Base Home',
    '',
    '> **Two-Zone Convention**',
    '> - **`01_My_Space` (Human Zone)**: Concise domain summaries, personal notes, and project/study tracking.',
    '> - **`00_AI_Knowledge` (AI Zone)**: Atomic cards, inbox, and indexes. Collapse this folder in Obsidian.',
    '',
    '## Quick Links',
    '- [[01_My_Space/summaries/|Domain Summaries]]',
    '- [[01_My_Space/notes/|My Notes]]',
    '- [[01_My_Space/tracking/projects/|Projects]]',
    '- [[01_My_Space/tracking/study/|Study & Review]]',
    '',
  ].join('\n');
}

function installAntigravity(
  repoDir: string,
  homeDir: string,
  nodePosix: string,
  serverJs: string,
  runnerJs: string,
  configPosix: string,
  dryRun: boolean,
  createdPaths: string[],
  backups: string[],
  warnings: string[]
): void {
  const pluginDir = join(homeDir, '.gemini', 'config', 'plugins', 'crossmem');
  ensureDir(pluginDir, dryRun, createdPaths);

  const srcPluginJson = join(repoDir, 'plugin.json');
  const dstPluginJson = join(pluginDir, 'plugin.json');
  if (existsSync(srcPluginJson)) {
    backupIfExists(dstPluginJson, dryRun, backups);
    if (!dryRun) copyFileSync(srcPluginJson, dstPluginJson);
    createdPaths.push(dstPluginJson);
  } else {
    warnings.push(`Source plugin.json not found at ${srcPluginJson}`);
  }

  const srcSkill = join(repoDir, 'plugin', 'skills', 'crossmem', 'SKILL.md');
  const dstSkill = join(pluginDir, 'SKILL.md');
  if (existsSync(srcSkill)) {
    backupIfExists(dstSkill, dryRun, backups);
    if (!dryRun) copyFileSync(srcSkill, dstSkill);
    createdPaths.push(dstSkill);
  }

  const rule=join(pluginDir,'rules','crossmem-tasks.md');
  ensureDir(dirname(rule),dryRun,createdPaths);
  backupIfExists(rule,dryRun,backups);
  if(!dryRun)writeFileSync(rule,'---\ntrigger: always_on\n---\n'+handoffRule+'\n','utf8');
  createdPaths.push(rule);
  const srcLogo = join(repoDir, 'assets', 'logo.svg');
  const dstLogo = join(pluginDir, 'assets', 'logo.svg');
  if (existsSync(srcLogo)) {
    ensureDir(dirname(dstLogo), dryRun, createdPaths);
    backupIfExists(dstLogo, dryRun, backups);
    if (!dryRun) copyFileSync(srcLogo, dstLogo);
    createdPaths.push(dstLogo);
  }

  writeJsonFile(
    join(pluginDir, 'mcp_config.json'),
    {
      mcpServers: {
        crossmem: {
          command: nodePosix,
          args: [serverJs],
          env: {
            CROSSMEM_CONFIG: configPosix,
            CROSSMEM_CLIENT: 'antigravity',
          },
        },
      },
    },
    dryRun,
    createdPaths,
    backups
  );

  const nodeCmd = nodePosix.includes(' ') ? `"${nodePosix}"` : nodePosix;
  writeJsonFile(
    join(pluginDir, 'hooks.json'),
    {
      crossmem: {
        enabled: true,
        SessionStart: [
          {
            type: 'command',
            command: `${nodeCmd} "${runnerJs}" --config "${configPosix}" --client antigravity --event session-start`,
            timeout: 15,
          },
        ],
        PreInvocation: [
          {
            type: 'command',
            command: `${nodeCmd} "${runnerJs}" --config "${configPosix}" --client antigravity --event pre-invocation`,
            timeout: 15,
          },
        ],
        Stop: [
          {
            type: 'command',
            command: `${nodeCmd} "${runnerJs}" --config "${configPosix}" --client antigravity --event stop`,
            timeout: 15,
          },
        ],
      },
    },
    dryRun,
    createdPaths,
    backups
  );
}

function installClaude(
  repoDir: string,
  homeDir: string,
  nodePosix: string,
  serverJs: string,
  runnerJs: string,
  configPosix: string,
  dryRun: boolean,
  createdPaths: string[],
  backups: string[],
  warnings: string[]
): void {
  writeJsonFile(
    join(repoDir, 'plugin', '.mcp.json'),
    {
      mcpServers: {
        crossmem: {
          command: nodePosix,
          args: [serverJs],
          env: {
            CROSSMEM_CONFIG: configPosix,
            CROSSMEM_CLIENT: 'claude',
          },
        },
      },
    },
    dryRun,
    createdPaths,
    backups
  );

  const nodeCmd = nodePosix.includes(' ') ? `"${nodePosix}"` : nodePosix;
  writeJsonFile(
    join(repoDir, 'plugin', 'hooks', 'hooks.json'),
    {
      description: 'CrossMem hooks for Claude Code',
      hooks: {
        SessionStart: [
          {
            matcher: '*',
            hooks: [
              {
                type: 'command',
                command: `${nodeCmd} "${runnerJs}" --config "${configPosix}" --client claude --event session-start`,
                timeout: 15,
              },
            ],
          },
        ],
        UserPromptSubmit: [
          {
            matcher: '*',
            hooks: [
              {
                type: 'command',
                command: `${nodeCmd} "${runnerJs}" --config "${configPosix}" --client claude --event user-prompt`,
                timeout: 15,
              },
            ],
          },
        ],
        PostCompact: [
          {
            matcher: '*',
            hooks: [
              {
                type: 'command',
                command: `${nodeCmd} "${runnerJs}" --config "${configPosix}" --client claude --event post-compact`,
                timeout: 15,
              },
            ],
          },
        ],
        Stop: [
          {
            matcher: '*',
            hooks: [
              {
                type: 'command',
                command: `${nodeCmd} "${runnerJs}" --config "${configPosix}" --client claude --event stop`,
                timeout: 15,
              },
            ],
          },
        ],
      },
    },
    dryRun,
    createdPaths,
    backups
  );

  const settingsPath = claudeSettings(homeDir);
  let settings: Record<string, any> = {};
  if (existsSync(settingsPath)) {
    try {
      settings = JSON.parse(readFileSync(settingsPath, 'utf8')) as Record<string, any>;
    } catch {
      warnings.push(`Could not parse existing ${settingsPath}; skipped modifying it to avoid data loss.`);
      return;
    }
  }
  settings.enabledPlugins = {
    ...(typeof settings.enabledPlugins === 'object' && settings.enabledPlugins ? settings.enabledPlugins : {}),
    'crossmem@crossmem-local': true,
  };
  settings.extraKnownMarketplaces = {
    ...(typeof settings.extraKnownMarketplaces === 'object' && settings.extraKnownMarketplaces
      ? settings.extraKnownMarketplaces
      : {}),
    'crossmem-local': {
      source: {
        source: 'directory',
        path: toPosixPath(repoDir),
      },
    },
  };
  writeJsonFile(settingsPath, settings, dryRun, createdPaths, backups);
}

function claudeSettings(home:string) {
  const base=home===resolve(homedir()) && process.env.CLAUDE_CONFIG_DIR ? process.env.CLAUDE_CONFIG_DIR : join(home,'.claude');
  return join(base,'settings.json');
}

function codexSettings(home:string) {
  const base=home===resolve(homedir()) && process.env.CODEX_HOME ? process.env.CODEX_HOME : join(home,'.codex');
  return join(base,'config.toml');
}

function installCodex(
  repoDir: string,
  homeDir: string,
  nodePosix: string,
  serverJs: string,
  runnerJs: string,
  configPosix: string,
  dryRun: boolean,
  createdPaths: string[],
  backups: string[]
): void {
  writeJsonFile(
    join(repoDir, 'plugin', '.codex-plugin', 'mcp.json'),
    {
      mcpServers: {
        crossmem: {
          type: 'stdio',
          command: nodePosix,
          args: [serverJs],
          env: {
            CROSSMEM_CONFIG: configPosix,
            CROSSMEM_CLIENT: 'codex',
          },
        },
      },
    },
    dryRun,
    createdPaths,
    backups
  );

  const nodeCmd = nodePosix.includes(' ') ? `"${nodePosix}"` : nodePosix;
  const makeCmd = (evt: string, windows = process.platform === 'win32') => {
    // A quoted executable at the start of a PowerShell command is parsed as a string.
    const executable = windows ? 'node' : nodeCmd;
    return `${executable} "${runnerJs}" --config "${configPosix}" --client codex --event ${evt}`;
  };
  writeJsonFile(
    join(repoDir, 'plugin', 'hooks', 'codex-hooks.json'),
    {
      description: 'CrossMem hooks for Codex',
      hooks: {
        SessionStart: [
          {
            hooks: [
              {
                type: 'command',
                command: makeCmd('session-start'),
                commandWindows: makeCmd('session-start', true),
                timeout: 15,
              },
            ],
          },
        ],
        UserPromptSubmit: [
          {
            hooks: [
              {
                type: 'command',
                command: makeCmd('user-prompt'),
                commandWindows: makeCmd('user-prompt', true),
                timeout: 15,
              },
            ],
          },
        ],
        PostCompact: [
          {
            hooks: [
              {
                type: 'command',
                command: makeCmd('post-compact'),
                commandWindows: makeCmd('post-compact', true),
                timeout: 15,
              },
            ],
          },
        ],
        Stop: [
          {
            hooks: [
              {
                type: 'command',
                command: makeCmd('stop'),
                commandWindows: makeCmd('stop', true),
                timeout: 15,
              },
            ],
          },
        ],
      },
    },
    dryRun,
    createdPaths,
    backups
  );

  const codexTomlPath = codexSettings(homeDir);
  ensureDir(dirname(codexTomlPath), dryRun, createdPaths);
  const existingToml = existsSync(codexTomlPath) ? readFileSync(codexTomlPath, 'utf8') : '';
  let nextToml = existingToml;
  function updateSection(header:string, fields:Record<string,string>) {
    const lines=nextToml.split(/\r?\n/);
    const normalize=(line:string)=>line.split('#')[0].trim().replace(/['"\s]/g,'');
    let start=lines.findIndex(line=>normalize(line)===normalize(header));
    if(start<0) {
      if(lines.at(-1)!=='')lines.push('');
      start=lines.push(header)-1;
    }
    let end=start+1;
    while(end<lines.length && !lines[end].trimStart().startsWith('['))end++;
    for(const [name,value] of Object.entries(fields)) {
      const index=lines.findIndex((line,i)=>i>start&&i<end&&line.split('=')[0].trim()===name);
      const assignment=name+' = '+value;
      if(index<0)lines.splice(start+1,0,assignment);
      else lines[index]=assignment;
      if(index<0)end++;
    }
    nextToml=lines.join(existingToml.includes('\r\n')?'\r\n':'\n');
  }
  updateSection('[marketplaces.crossmem-local]',{source_type:'"local"',source:JSON.stringify(resolve(repoDir))});
  updateSection('[plugins."crossmem@crossmem-local"]',{enabled:'true'});
  if(nextToml!==existingToml) {
    parseToml(nextToml);
    backupIfExists(codexTomlPath,dryRun,backups);
    if(!dryRun)writeFileSync(codexTomlPath,nextToml,'utf8');
    createdPaths.push(codexTomlPath);
  }
}

export function runSetup(options: SetupOptions = {}): SetupResult {
  const repoDir = resolve(options.repoDir ?? defaultRepoDir());
  const homeDir = resolve(options.homeDir ?? homedir());
  if (development && !options.dryRun && homeDir === resolve(homedir())) {
    throw new Error('Use the Stable checkout to register daily clients. For Dev tests supply an isolated homeDir.');
  }
  const vaultDir = resolve(options.vaultDir ?? join(homeDir, '.crossmem', 'vault'));
  const stateDir = resolve(options.stateDir ?? join(homeDir, '.crossmem', 'state'));
  const configPath = resolve(options.configPath ?? join(stateDir, 'config.json'));
  const nodePosix = (options.nodePath ?? process.execPath).replaceAll('\\', '/');
  const clients = options.clients?.length ? [...new Set(options.clients)] : [...ALL_CLIENTS];
  if(!options.clients?.length && existsSync(hermesConfig(homeDir))) clients.push('hermes');
  const dryRun = Boolean(options.dryRun);

  const createdPaths: string[] = [];
  const backups: string[] = [];
  const warnings: string[] = [];

  const nodeVer = checkNodeVersion();
  if (!nodeVer.ok) {
    throw new Error(`Node.js 22.16+ (22.x) or >=24.0.0 is required (found v${nodeVer.version})`);
  }

  const serverJsAbs = join(repoDir, 'dist', 'src', 'mcp', 'server.js');
  const runnerJsAbs = join(repoDir, 'dist', 'src', 'hooks', 'runner.js');
  if (!existsSync(serverJsAbs) || !existsSync(runnerJsAbs)) {
    throw new Error(`Compiled build artifacts missing in ${join(repoDir, 'dist')}. Run "npm run build" first.`);
  }

  const hermesFile=clients.includes('hermes')?hermesConfig(homeDir):'';
  const yaml=hermesFile ? configureHermes(hermesFile,nodePosix,toPosixPath(serverJsAbs),toPosixPath(configPath)) : '';
  if(clients.includes('codex')) {
    const file=codexSettings(homeDir);
    if(existsSync(file)) {
      try { parseToml(readFileSync(file,'utf8')); } catch { throw new Error('Invalid Codex TOML: '+file); }
    }
  }
  if(clients.includes('claude')) {
    const file=claudeSettings(homeDir);
    if(existsSync(file)) {
      try { JSON.parse(readFileSync(file,'utf8')); } catch { throw new Error('Invalid Claude settings: '+file); }
    }
  }

  const existing = existsSync(configPath) && !options.forceConfig ? loadConfig(configPath) : undefined;
  if (!existing) {
  // 1. Initialize two-zone Obsidian vault directories
  const vaultSubdirs = [
    '00_AI_Knowledge/cards',
    '00_AI_Knowledge/inbox',
    '00_AI_Knowledge/index',
    '00_AI_Knowledge/templates',
    '01_My_Space/summaries',
    '01_My_Space/notes',
    '01_My_Space/tracking/projects',
    '01_My_Space/tracking/study',
  ];
  ensureDir(vaultDir, dryRun, createdPaths);
  for (const sub of vaultSubdirs) {
    ensureDir(join(vaultDir, sub), dryRun, createdPaths);
  }
  const homeMdPath = join(vaultDir, '01_My_Space', 'Home.md');
  if (!existsSync(homeMdPath)) {
    if (!dryRun) writeFileSync(homeMdPath, buildHomeMarkdown(), 'utf8');
    createdPaths.push(homeMdPath);
  }

  }
  // 2. Initialize stateDir & config.json (preserve existing unless forceConfig=true)
  ensureDir(stateDir, dryRun, createdPaths);
  if (!existsSync(configPath) || options.forceConfig) {
    writeJsonFile(configPath, buildDefaultConfigJson(vaultDir, stateDir), dryRun, createdPaths, backups);
  } else {
    warnings.push(`Preserved existing config.json at ${configPath}`);
  }

  // 3. Install selected clients
  const serverJs = toPosixPath(serverJsAbs);
  const runnerJs = toPosixPath(runnerJsAbs);
  const configPosix = toPosixPath(configPath);

  if (clients.includes('antigravity')) {
    installAntigravity(repoDir, homeDir, nodePosix, serverJs, runnerJs, configPosix, dryRun, createdPaths, backups, warnings);
  }
  if (clients.includes('claude')) {
    installClaude(repoDir, homeDir, nodePosix, serverJs, runnerJs, configPosix, dryRun, createdPaths, backups, warnings);
  }
  if (clients.includes('codex')) {
    installCodex(repoDir, homeDir, nodePosix, serverJs, runnerJs, configPosix, dryRun, createdPaths, backups);
  }

  if(hermesFile) {
    const skill=join(dirname(hermesFile),'skills','crossmem-tasks','SKILL.md');
    const content=['---','name: crossmem-tasks','description: CrossMem shared task cards, multilingual follow-ups and cross-client handoffs.','---',
      handoffRule,'For read-only shared task status, use the CrossMem task_list tool. Do not execute any task or change status.', ''].join('\n');
    if(!existsSync(skill)||readFileSync(skill,'utf8')!==content){
      ensureDir(dirname(skill),dryRun,createdPaths);
      backupIfExists(skill,dryRun,backups);
      if(!dryRun)writeFileSync(skill,content,'utf8');
      createdPaths.push(skill);
    }
    ensureDir(dirname(hermesFile),dryRun,createdPaths);
    if(!existsSync(hermesFile)||readFileSync(hermesFile,'utf8')!==yaml){
      backupIfExists(hermesFile,dryRun,backups);
      if(!dryRun)writeFileSync(hermesFile,yaml,'utf8');
      createdPaths.push(hermesFile);
    }
  }

  // 4. Build initial FTS5 index
  let indexDocs = 0;
  if (!dryRun && !(existing && existsSync(join(existing.stateDir, "kb-index.db")))) {
    const cfg = loadConfig(configPath);
    const idx = buildLocalIndex(cfg);
    indexDocs = idx.docCount;
  }

  return {
    ok: true,
    dryRun,
    repoDir,
    homeDir,
    vaultDir,
    stateDir,
    configPath,
    installedClients: clients,
    createdPaths,
    backups,
    indexDocs,
    warnings,
  };
}

export function runDoctor(options: SetupOptions = {}): DoctorResult {
  const repoDir = resolve(options.repoDir ?? defaultRepoDir());
  const homeDir = resolve(options.homeDir ?? homedir());
  const configPath = options.configPath ? resolve(options.configPath) : options.stateDir
    ? resolve(options.stateDir, 'config.json')
    : resolveConfigPath(homeDir, repoDir);
  const stateDir = dirname(configPath);
  const checks: DoctorCheck[] = [];

  const nodeVer = checkNodeVersion();
  checks.push({
    name: 'Node.js 22.16+ (22.x) or >=24.0.0',
    status: nodeVer.ok ? 'PASS' : 'FAIL',
    detail: `v${nodeVer.version}`,
  });

  const serverOk = existsSync(join(repoDir, 'dist', 'src', 'mcp', 'server.js'));
  const runnerOk = existsSync(join(repoDir, 'dist', 'src', 'hooks', 'runner.js'));
  checks.push({
    name: 'Build artifacts (dist/)',
    status: serverOk && runnerOk ? 'PASS' : 'FAIL',
    detail: serverOk && runnerOk ? 'server.js & runner.js found' : 'Run "npm run build" first',
  });

  let parsedVaultDir = resolve(options.vaultDir ?? join(homeDir, '.crossmem', 'vault'));
  let parsedStateDir = stateDir;
  if (existsSync(configPath)) {
    try {
      const cfg = loadConfig(configPath);
      parsedVaultDir = cfg.vaultDir;
      parsedStateDir = cfg.stateDir;
      checks.push({ name: 'config.json', status: 'PASS', detail: configPath });
    } catch (err) {
      checks.push({ name: 'config.json', status: 'FAIL', detail: (err as Error).message });
    }
  } else {
    checks.push({ name: 'config.json', status: 'FAIL', detail: `Missing at ${configPath}` });
  }

  checks.push({
    name: 'Obsidian Vault directory',
    status: existsSync(parsedVaultDir) ? 'PASS' : 'WARN',
    detail: parsedVaultDir,
  });

  const indexPath = join(parsedStateDir, 'kb-index.db');
  checks.push({
    name: 'Local FTS5 index (kb-index.db)',
    status: existsSync(indexPath) ? 'PASS' : 'WARN',
    detail: existsSync(indexPath) ? indexPath : 'Not built yet (run setup or rebuild_index)',
  });

  const pluginKey = 'crossmem@crossmem-local';
  const agDir = join(homeDir, '.gemini', 'config', 'plugins', 'crossmem');
  const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
  function checkClient(name: string, manifest: string, enabled: () => boolean) {
    if (!existsSync(manifest)) {
      checks.push({ name, status: 'WARN', detail: 'Plugin manifest not installed' });
      return;
    }
    try {
      const server = readJson(manifest).mcpServers?.crossmem;
      const valid = typeof server?.command === 'string' && server.command.trim() &&
        Array.isArray(server.args) && typeof server.args[0] === 'string' && existsSync(server.args[0]) &&
        typeof server.env?.CROSSMEM_CONFIG === 'string' && existsSync(server.env.CROSSMEM_CONFIG) &&
        resolve(server.env.CROSSMEM_CONFIG)===resolve(configPath) &&
        resolve(server.args[0])===join(repoDir,'dist','src','mcp','server.js');
      if (!valid) throw new Error('Invalid server configuration');
      const identity=name.split(' ')[0].toLowerCase();
      const active = enabled() && server.env.CROSSMEM_CLIENT===identity;
      checks.push({ name, status: active ? 'PASS' : 'FAIL', detail: active ? manifest : 'Plugin disabled or missing enabled setting' });
    } catch {
      checks.push({ name, status: 'FAIL', detail: 'Invalid or missing plugin configuration: ' + manifest });
    }
  }
  checkClient('Antigravity plugin', join(agDir, 'mcp_config.json'), () =>
    readJson(join(agDir, 'hooks.json')).crossmem?.enabled === true);
  checkClient('Claude Code plugin', join(repoDir, 'plugin', '.mcp.json'), () =>
    readJson(claudeSettings(homeDir)).enabledPlugins?.[pluginKey] === true);
  checkClient('Codex plugin', join(repoDir, 'plugin', '.codex-plugin', 'mcp.json'), () => {
    const settings = parseToml(readFileSync(codexSettings(homeDir), 'utf8')) as {
      plugins?: Record<string, { enabled?: boolean }>;
    };
    return settings.plugins?.[pluginKey]?.enabled === true;
  });

  const hf=hermesConfig(homeDir);
  if(existsSync(hf)||options.clients?.includes('hermes')){
    let status:DoctorCheck['status']='WARN';
    try {
      const settings=readHermes(hf).toJS();
      const server=settings?.mcp_servers?.crossmem;
      if(server)status=server.enabled!==false && server.env?.CROSSMEM_CLIENT==='hermes' && resolve(server.args[0])===join(repoDir,'dist','src','mcp','server.js') &&
        resolve(server.env.CROSSMEM_CONFIG)===resolve(configPath) && existsSync(server.args[0]) &&
        !settings.platform_toolsets?.cli?.includes('no_mcp')?'PASS':'FAIL';
    }catch{status='FAIL';}
    checks.push({name:'Hermes plugin',status,detail:hf});
  }
  return {
    ok: checks.every((c) => c.status !== 'FAIL'),
    checks,
  };
}

export interface ParsedCliArgs {
  doctor: boolean;
  help: boolean;
  dryRun: boolean;
  forceConfig: boolean;
  vaultDir?: string;
  stateDir?: string;
  clients?: ClientName[];
}

export function parseCliArgs(argv: string[]): ParsedCliArgs {
  const out: ParsedCliArgs = {
    doctor: false,
    help: false,
    dryRun: false,
    forceConfig: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--doctor') out.doctor = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--force-config') out.forceConfig = true;
    else if (a === '--vault' && argv[i + 1]) out.vaultDir = argv[++i];
    else if (a === '--state' && argv[i + 1]) out.stateDir = argv[++i];
    else if (a === '--clients') {
      const list = (argv[++i]??'').split(',').map(s=>s.trim().toLowerCase());
      if(!list.every((s):s is ClientName=>s==='antigravity'||s==='claude'||s==='codex'||s==='hermes')){
        throw new Error('Invalid --clients selection. Use antigravity,claude,codex,hermes.');
      }
      out.clients = list;
    }
  }
  return out;
}

function printHelp(): void {
  console.log(`CrossMem One-Command Plugin Installer

Usage:
  npm run setup [-- [options]]
  npm run doctor [-- [--state <dir>]]

Options:
  --vault <dir>       Path to your Obsidian vault (default: ~/.crossmem/vault)
  --state <dir>       Path to CrossMem state & config (default: ~/.crossmem/state)
  --clients <list>    Comma-separated: antigravity,claude,codex,hermes (Hermes when detected)
  --dry-run           Preview changes without writing files
  --force-config      Overwrite existing config.json (creates .bak backup first)
  --doctor            Run environment & client configuration diagnostics
  -h, --help          Show this help message
`);
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  try {
    const argHref = pathToFileURL(realpathSync(resolve(process.argv[1]))).href;
    const metaHref = pathToFileURL(realpathSync(fileURLToPath(import.meta.url))).href;
    return argHref === metaHref;
  } catch {
    return pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
  }
}

if (isMainModule()) {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    process.exit(0);
  }
  if (args.doctor) {
    const report = runDoctor({ vaultDir: args.vaultDir, stateDir: args.stateDir });
    for (const c of report.checks) {
      console.log(`[${c.status}] ${c.name}: ${c.detail}`);
    }
    process.exit(report.ok ? 0 : 1);
  }
  try {
    const res = runSetup({
      vaultDir: args.vaultDir,
      stateDir: args.stateDir,
      clients: args.clients,
      dryRun: args.dryRun,
      forceConfig: args.forceConfig,
    });
    if(!res.dryRun) {
      const pending=activateClients(res.repoDir,homedir(),res.installedClients);
      if(pending.length)res.warnings.push('Client activation pending: '+pending.join(', '));
    }
    console.log(
      `[CrossMem] ${res.dryRun ? 'Dry-run complete' : 'Setup complete'} for: ${res.installedClients.join(', ')}`
    );
    console.log(`  Vault:  ${res.vaultDir}`);
    console.log(`  Config: ${res.configPath}`);
    if (!res.dryRun && res.indexDocs) console.log(`  Index:  ${res.indexDocs} document(s) indexed`);
    if (res.backups.length) console.log(`  Backups created: ${res.backups.length}`);
    for (const w of res.warnings) console.log(`  [WARN] ${w}`);
    console.log('Restart your AI client(s) and ask: "Run system_status from crossmem."');
  } catch (err) {
    console.error(`[CrossMem] Setup failed: ${(err as Error).message}`);
    process.exit(1);
  }
}
