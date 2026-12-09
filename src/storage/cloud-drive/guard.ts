import { stat } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { fileSha256 } from '../fs-utils.js';

const SENSITIVE_ARCHIVE_PATTERNS = [
  /^\.env/i,
  /\.xml$/i,
  /\.key$/i,
  /\.pem$/i,
  /\.p12$/i,
  /\.secret$/i,
  /^settings\.json$/i,
  /^credentials/i,
];

export interface ValidatedArchiveSource {
  fullPath: string;
  fileName: string;
  ext: string;
  bytes: number;
  sha256: string;
}

export async function assertSafeArchiveFile(localPath: string): Promise<ValidatedArchiveSource> {
  const fullPath = resolve(localPath);
  const fileName = basename(fullPath);
  if (SENSITIVE_ARCHIVE_PATTERNS.some((re) => re.test(fileName))) {
    throw new Error(`Refusing to archive sensitive/credential file: ${fileName}`);
  }
  const st = await stat(fullPath);
  if (!st.isFile()) {
    throw new Error(`Source is not a regular file: ${fullPath}`);
  }
  const hash = await fileSha256(fullPath);
  return {
    fullPath,
    fileName,
    ext: extname(fileName).toLowerCase(),
    bytes: st.size,
    sha256: hash,
  };
}
