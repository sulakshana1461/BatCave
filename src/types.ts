export type SyncState = 'synced' | 'local' | 'modified' | 'pending_push';

export type VideoCategory =
  | 'Sakuga'
  | 'OVA'
  | 'Opening'
  | 'AMV'
  | 'Short'
  | 'Archive';

export interface VaultVideo {
  id: string;
  title: string;
  jpTitle: string;
  category: string;
  studio: string;
  year: number;
  notes: string;
  filename: string;
  relativePath: string;
  videoUrl: string;
  posterFilename: string | null;
  posterUrl: string | null;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  featured: boolean;
  addedAt: string;
  syncStatus: SyncState;
}

export interface PendingFile {
  status: string;
  path: string;
  sizeBytes: number;
  isVault: boolean;
  blocked?: boolean;
}

export interface CommitRecord {
  hash: string;
  shortHash: string;
  subject: string;
  author: string;
  date: string;
  summary: string;
}

export interface SyncStatus {
  isGitRepo: boolean;
  repoUrl: string;
  webUrl: string;
  branch: string;
  hasUpstream: boolean;
  unpushedCommits: number;
  pendingFiles: PendingFile[];
  oversizedFiles: PendingFile[];
  recentCommits: CommitRecord[];
  hasSavedToken: boolean;
  lastSyncAt: string | null;
  vaultDiskBytes: number;
  internalFolder: string;
  absoluteVaultPath: string;
}

export interface SyncLogEntry {
  step: string;
  status: 'running' | 'done' | 'error';
  detail: string;
  timestamp: string;
}

export type ActiveTab = 'vault' | 'timeline' | 'synclog';
