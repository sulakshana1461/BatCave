import React from 'react';
import { ExternalLink, GitBranch, RefreshCw, HardDrive } from 'lucide-react';
import { SyncStatus, VaultVideo } from '../types';
import { formatArchivalDateTime, formatBytes } from '../utils/format';

interface SyncLogViewProps {
  syncStatus: SyncStatus | null;
  videos: VaultVideo[];
  onOpenSync: () => void;
  onRefresh: () => void;
}

export const SyncLogView: React.FC<SyncLogViewProps> = ({
  syncStatus,
  videos,
  onOpenSync,
  onRefresh,
}) => {
  const pendingCount = syncStatus?.pendingFiles.length ?? 0;

  return (
    <section className="synclog-section container" aria-label="GitHub sync ledger and commit history">
      <div className="section-header-row">
        <div>
          <span className="section-eyebrow-jp">同期記録 // GITHUB REPOSITORY LEDGER</span>
          <h2 className="section-heading">GitHub Sync Log</h2>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {syncStatus?.webUrl && (
            <a
              href={syncStatus.webUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-ghost"
            >
              <ExternalLink size={14} />
              <span>Open GitHub Repo</span>
            </a>
          )}
          <button type="button" className="btn btn-subtle" onClick={onRefresh}>
            <RefreshCw size={14} />
            <span>Refresh Status</span>
          </button>
          <button type="button" className="btn btn-crimson" onClick={onOpenSync}>
            <GitBranch size={14} />
            <span>Sync Now</span>
          </button>
        </div>
      </div>

      <div className="telemetry-strip" style={{ paddingBottom: 24, borderBottom: '1px solid var(--line-hairline)' }}>
        <div className="telemetry-cell">
          <span className="telemetry-label">Remote Repository</span>
          <span className="telemetry-value">
            {syncStatus?.webUrl ? syncStatus.webUrl.replace(/^https?:\/\/github\.com\//i, '') : 'Unlinked'}
          </span>
        </div>
        <div className="telemetry-cell">
          <span className="telemetry-label">Branch</span>
          <span className="telemetry-value">{syncStatus?.branch || 'main'}</span>
        </div>
        <div className="telemetry-cell">
          <span className="telemetry-label">Pending Local Files</span>
          <span className="telemetry-value">{pendingCount}</span>
        </div>
        <div className="telemetry-cell">
          <span className="telemetry-label">Vault Disk Payload</span>
          <span className="telemetry-value">{formatBytes(syncStatus?.vaultDiskBytes ?? 0)}</span>
        </div>
        <div className="telemetry-cell">
          <span className="telemetry-label">Internal Media Path</span>
          <span className="telemetry-value path-wrap">
            {syncStatus?.absoluteVaultPath || 'public/vault/videos'}
          </span>
        </div>
      </div>

      <div className="ledger-grid">
        <div className="ledger-panel">
          <div className="ledger-panel-head">
            <h3 className="ledger-panel-title">Recent Commits</h3>
            <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
              {syncStatus?.recentCommits.length ?? 0} RECORDED
            </span>
          </div>

          {syncStatus && syncStatus.recentCommits.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="commit-table">
                <thead>
                  <tr>
                    <th>Hash</th>
                    <th>Commit Message</th>
                    <th className="col-hide-sm">Author</th>
                    <th className="col-hide-sm">Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {syncStatus.recentCommits.map((commit) => (
                    <tr key={commit.hash}>
                      <td className="commit-hash">{commit.shortHash}</td>
                      <td>
                        <div style={{ wordBreak: 'break-word' }}>{commit.subject}</div>
                        {commit.summary && (
                          <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                            {commit.summary}
                          </div>
                        )}
                        <div className="commit-meta-mobile mono">
                          {commit.author} · {formatArchivalDateTime(commit.date)}
                        </div>
                      </td>
                      <td className="mono col-hide-sm" style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)' }}>
                        {commit.author}
                      </td>
                      <td className="mono col-hide-sm" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                        {formatArchivalDateTime(commit.date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 20, color: 'var(--ink-secondary)', fontSize: '0.84rem' }}>
              No commits recorded yet. Use <strong>Sync Now</strong> to push BatCave to GitHub.
            </div>
          )}
        </div>

        <div className="ledger-panel">
          <div className="ledger-panel-head">
            <h3 className="ledger-panel-title">
              <HardDrive size={13} style={{ verticalAlign: '-2px', marginRight: 7 }} />
              Internal Vault Inventory
            </h3>
            <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
              {videos.length} VIDEO{videos.length === 1 ? '' : 'S'}
            </span>
          </div>

          {videos.length > 0 ? (
            <ul className="pending-file-list">
              {videos.map((v) => (
                <li key={v.id} className="pending-file-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <span className={`status-dot ${v.syncStatus}`} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {v.relativePath}
                    </span>
                  </div>
                  <span style={{ color: 'var(--ink-secondary)', flexShrink: 0 }}>
                    {formatBytes(v.sizeBytes)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div style={{ padding: 20, color: 'var(--ink-secondary)', fontSize: '0.84rem' }}>
              <code>public/vault/videos/</code> currently has no local video files.
            </div>
          )}

          {syncStatus && syncStatus.pendingFiles.length > 0 && (
            <>
              <div className="ledger-panel-head" style={{ borderTop: '1px solid var(--line-hairline)' }}>
                <h3 className="ledger-panel-title">Uncommitted Workspace Queue</h3>
                <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--sync-pending)' }}>
                  {syncStatus.pendingFiles.length} FILE{syncStatus.pendingFiles.length === 1 ? '' : 'S'}
                </span>
              </div>
              <ul className="pending-file-list">
                {syncStatus.pendingFiles.slice(0, 12).map((pf) => (
                  <li key={pf.path} className="pending-file-item">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <span className="git-code-badge">{pf.status}</span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {pf.path}
                      </span>
                    </div>
                    <span style={{ color: 'var(--ink-muted)', flexShrink: 0 }}>
                      {pf.sizeBytes > 0 ? formatBytes(pf.sizeBytes) : '--'}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
