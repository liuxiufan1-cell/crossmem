import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  crossmemConfigSchema,
  type CrossmemConfig,
  type CrossmemConfigInput,
  type PresetDefinition,
} from './schema.js';

const HERE = dirname(fileURLToPath(import.meta.url));
// Works from both src/config/ and dist/src/config/
const PKG_ROOT = existsSync(join(HERE, '../../presets'))
  ? resolve(HERE, '../..')
  : resolve(HERE, '../../..');

export function loadPreset(presetName: string): PresetDefinition {
  const safeName = /^[a-z0-9-]+$/i.test(presetName) ? presetName : 'default';
  const candidate = join(PKG_ROOT, 'presets', `${safeName}.json`);
  const fallback = join(PKG_ROOT, 'presets', 'default.json');
  const filePath = existsSync(candidate) ? candidate : fallback;
  return JSON.parse(readFileSync(filePath, 'utf8')) as PresetDefinition;
}

export function defaultHomeRoot(): string {
  return join(homedir(), '.crossmem');
}

function configuredPath(homeDir: string, repoDir: string): string | undefined {
  if (process.env.CROSSMEM_CONFIG?.trim()) {
    return resolve(process.env.CROSSMEM_CONFIG.trim());
  }
  const root = join(homeDir, '.crossmem');
  const legacy = join(root, 'config.json');
  if (existsSync(legacy)) return legacy;
  // Setup records the selected config in the generated local plugin manifest.
  const manifests = [
    join(repoDir, 'plugin', '.mcp.json'),
    join(repoDir, 'plugin', '.codex-plugin', 'mcp.json'),
    join(homeDir, '.gemini', 'config', 'plugins', 'crossmem', 'mcp_config.json'),
  ];
  for (const manifest of manifests) {
    if (!existsSync(manifest)) continue;
    let plugin;
    try {
      plugin = JSON.parse(readFileSync(manifest, 'utf8'));
    } catch {
      continue; // doctor reports malformed client manifests individually
    }
    const installed = plugin?.mcpServers?.crossmem?.env?.CROSSMEM_CONFIG;
    if (typeof installed === 'string' && installed.trim()) return resolve(installed);
  }
}

export function resolveConfigPath(homeDir = homedir(), repoDir = PKG_ROOT): string {
  return configuredPath(homeDir, repoDir) ?? join(homeDir, '.crossmem', 'state', 'config.json');
}

export function buildConfig(overrides: Partial<CrossmemConfigInput> = {}): CrossmemConfig {
  const presetName = overrides.preset ?? 'default';
  const preset = loadPreset(presetName);
  const homeRoot = defaultHomeRoot();

  const merged: CrossmemConfigInput = {
    vaultDir: overrides.vaultDir ?? join(homeRoot, 'vault'),
    stateDir: overrides.stateDir ?? join(homeRoot, 'state'),
    archiveDir: overrides.archiveDir,
    coldArchive: overrides.coldArchive,
    preset: presetName,
    layout: { ...preset.layout, ...(overrides.layout ?? {}) },
    categories: overrides.categories ?? preset.categories,
    synonyms: overrides.synonyms ?? preset.synonyms,
    cloud: overrides.cloud,
    search: overrides.search,
    handoff: overrides.handoff,
    update: overrides.update,
  };
  return crossmemConfigSchema.parse(merged);
}

export function loadConfig(configPath?: string): CrossmemConfig {
  const selected = configPath ?? configuredPath(homedir(), PKG_ROOT);
  const target = resolve(selected ?? join(defaultHomeRoot(), 'state', 'config.json'));
  if (!existsSync(target)) {
    if (selected !== undefined) {
      throw new Error(`Configuration file not found: ${target}`);
    }
    return buildConfig();
  }
  const raw = JSON.parse(readFileSync(target, 'utf8')) as Partial<CrossmemConfigInput>;
  return buildConfig(raw);
}
