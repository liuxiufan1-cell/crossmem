import type { CrossmemConfig } from '../../config/schema.js';
import type { SecretStore } from '../../config/secrets.js';
import { GoogleDriveProvider } from './google-drive.js';
import { LocalArchiveProvider } from './local.js';
import { S3Provider } from './s3.js';
import type { CloudDriveProvider } from './types.js';
import { WebDavProvider } from './webdav.js';

export function createCloudDriveProvider(
  config: CrossmemConfig,
  secrets: SecretStore
): CloudDriveProvider | null {
  const ca = config.coldArchive;

  // Backward compatibility: if archiveDir is set without explicit coldArchive provider, use local
  if ((!ca || !ca.enabled || ca.provider === 'none') && config.archiveDir) {
    return new LocalArchiveProvider(config.archiveDir);
  }
  if (!ca || !ca.enabled || ca.provider === 'none') {
    return null;
  }

  switch (ca.provider) {
    case 'google-drive':
      return new GoogleDriveProvider(
        {
          folderId: ca.googleDrive?.folderId,
          folderName: ca.googleDrive?.folderName ?? 'crossmem-cold-archive',
          secretName: ca.googleDrive?.secretName ?? 'google_drive_token',
          apiBaseUrl: ca.googleDrive?.apiBaseUrl ?? 'https://www.googleapis.com',
          oauthTokenUrl: ca.googleDrive?.oauthTokenUrl ?? 'https://oauth2.googleapis.com/token',
          chunkSizeBytes: ca.googleDrive?.chunkSizeBytes ?? 8 * 1024 * 1024,
        },
        secrets
      );

    case 'webdav':
      if (!ca.webdav?.baseUrl) throw new Error('coldArchive.webdav.baseUrl is required');
      return new WebDavProvider(
        {
          baseUrl: ca.webdav.baseUrl,
          remoteDir: ca.webdav.remoteDir ?? 'crossmem-cold-archive',
          username: ca.webdav.username,
          secretName: ca.webdav.secretName ?? 'webdav_secret',
        },
        secrets
      );

    case 's3':
      if (!ca.s3?.endpoint || !ca.s3?.bucket) {
        throw new Error('coldArchive.s3.endpoint and bucket are required');
      }
      return new S3Provider(
        {
          endpoint: ca.s3.endpoint,
          region: ca.s3.region ?? 'auto',
          bucket: ca.s3.bucket,
          prefix: ca.s3.prefix ?? 'crossmem-cold-archive',
          secretName: ca.s3.secretName ?? 's3_secret',
        },
        secrets
      );

    case 'local': {
      const dir = ca.localDir ?? config.archiveDir;
      if (!dir) throw new Error('coldArchive.localDir or archiveDir is required');
      return new LocalArchiveProvider(dir);
    }

    default:
      return null;
  }
}
