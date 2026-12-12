import { z } from 'zod';

export const layoutSchema = z.object({
  notes: z.string().min(1).default('notes'),
  inbox: z.string().min(1).default('inbox'),
  knowledge: z.string().min(1).default('knowledge'),
  projects: z.string().min(1).default('projects'),
  study: z.string().min(1).default('study'),
  handbooks: z.string().min(1).default('handbooks'),
});

export const cloudConfigSchema = z.object({
  enabled: z.boolean().default(false),
  provider: z.enum(['none', 'supabase']).default('none'),
  url: z.string().default(''),
  publishableKey: z.string().default(''),
  secretName: z.string().default('cloud_token'),
});

export const searchConfigSchema = z.object({
  semanticModelDir: z.string().min(1).optional(),
  compactRecall: z.boolean().default(false),
  maxCharsPerItem: z.number().int().min(100).max(4000).default(600),
  defaultLimit: z.number().int().min(1).max(50).default(10),
});

export const handoffConfigSchema = z.object({
  ttlHours: z.number().min(1).max(168).default(6),
  autoTtlHours: z.number().min(1).max(168).default(24),
});

export const updateConfigSchema = z.object({
  enabled: z.boolean().default(true),
  autoApply: z.boolean().default(false),
  checkIntervalHours: z.number().min(1).max(720).default(24),
  repo: z.string().min(1).default('liuxiufan1-cell/crossmem'),
});

export const coldArchiveSchema = z.object({
  enabled: z.boolean().default(false),
  provider: z.enum(['none', 'google-drive', 'webdav', 's3', 'local']).default('none'),
  localDir: z.string().optional(),
  googleDrive: z
    .object({
      folderId: z.string().optional(),
      folderName: z.string().default('crossmem-cold-archive'),
      secretName: z.string().default('google_drive_token'),
      apiBaseUrl: z.string().default('https://www.googleapis.com'),
      oauthTokenUrl: z.string().default('https://oauth2.googleapis.com/token'),
      chunkSizeBytes: z.number().int().min(16).default(8 * 1024 * 1024),
    })
    .optional(),
  webdav: z
    .object({
      baseUrl: z.string().min(1),
      remoteDir: z.string().default('crossmem-cold-archive'),
      username: z.string().optional(),
      secretName: z.string().default('webdav_secret'),
    })
    .optional(),
  s3: z
    .object({
      endpoint: z.string().min(1),
      region: z.string().default('auto'),
      bucket: z.string().min(1),
      prefix: z.string().default('crossmem-cold-archive'),
      secretName: z.string().default('s3_secret'),
    })
    .optional(),
});

export const crossmemConfigSchema = z.object({
  vaultDir: z.string().min(1),
  stateDir: z.string().min(1),
  archiveDir: z.string().optional(),
  coldArchive: coldArchiveSchema.default(() => coldArchiveSchema.parse({})),
  preset: z.enum(['default', 'developer', 'language-learner']).default('default'),
  layout: layoutSchema.default(() => layoutSchema.parse({})),
  categories: z.array(z.string().min(1)).default(['general', 'programming', 'language', 'life', 'technology']),
  synonyms: z.array(z.array(z.string().min(1)).min(2)).default([]),
  cloud: cloudConfigSchema.default(() => cloudConfigSchema.parse({})),
  search: searchConfigSchema.default(() => searchConfigSchema.parse({})),
  handoff: handoffConfigSchema.default(() => handoffConfigSchema.parse({})),
  update: updateConfigSchema.default(() => updateConfigSchema.parse({})),
});

export type LayoutConfig = z.infer<typeof layoutSchema>;
export type CloudConfig = z.infer<typeof cloudConfigSchema>;
export type UpdateConfig = z.infer<typeof updateConfigSchema>;
export type CrossmemConfig = z.infer<typeof crossmemConfigSchema>;
export type CrossmemConfigInput = z.input<typeof crossmemConfigSchema>;

export interface PresetDefinition {
  name: string;
  description: string;
  layout: LayoutConfig;
  categories: string[];
  synonyms: string[][];
}
