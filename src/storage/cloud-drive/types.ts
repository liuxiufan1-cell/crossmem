export type CloudDriveProviderName = 'google-drive' | 'webdav' | 's3' | 'local';

export interface RemoteArchiveItem {
  id: string;
  name: string;
  size: number;
  sha256?: string;
  modifiedAt?: string;
}

export interface UploadArchiveResult {
  provider: CloudDriveProviderName;
  id: string;
  name: string;
  sha256: string;
  bytes: number;
  deduplicated: boolean;
}

export interface DownloadArchiveResult {
  provider: CloudDriveProviderName;
  id: string;
  destinationPath: string;
  sha256: string;
  bytes: number;
}

export interface CloudDriveProvider {
  readonly provider: CloudDriveProviderName;
  testConnection(): Promise<{ ok: boolean; detail: string }>;
  list(limit?: number): Promise<RemoteArchiveItem[]>;
  upload(localPath: string): Promise<UploadArchiveResult>;
  download(remoteIdOrName: string, destinationPath: string): Promise<DownloadArchiveResult>;
}
