import { join, resolve } from 'node:path';
import { LocalArchiveProvider } from './cloud-drive/local.js';

export interface ColdArchiveResult {
  sha256: string;
  bytes: number;
  originalName: string;
  archivedPath: string;
  manifestPath: string;
  deduplicated: boolean;
}

export async function archiveFileToColdStorage(
  sourcePath: string,
  archiveDir: string
): Promise<ColdArchiveResult> {
  const provider = new LocalArchiveProvider(archiveDir);
  const res = await provider.upload(sourcePath);
  const destRoot = resolve(archiveDir);
  const archivedPath = join(destRoot, res.name);
  return {
    sha256: res.sha256,
    bytes: res.bytes,
    originalName: sourcePath.split(/[\\/]/).pop() || res.name,
    archivedPath,
    manifestPath: `${archivedPath}.manifest.json`,
    deduplicated: res.deduplicated,
  };
}
