import React, { useEffect, useState } from 'react';
import {
  X,
  GitBranch,
  RefreshCw,
  ExternalLink,
  ArrowDownToLine,
  Settings2,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
} from 'lucide-react';
import { SyncLogEntry, SyncStatus } from '../types';
import { formatArchivalDateTime, formatBytes } from '../utils/format';

interface SyncDrawerProps {
  syncStatus: SyncStatus | null;
  hostedMode?: boolean;
  onClose: () => void;
  onSynced: (nextStatus: SyncStatus) => void;
  onToast: (message: string, ok?: boolean) => void;
}

export const SyncDrawer: React.FC<SyncDrawerProps> = ({
  syncStatus,
  hostedMode = false,
  onClose,
  onSynced,
  onToast,
}) => {
  const [scope, setScope] = useState<'all' | 'vault'>('all');
  const [commitMessage, setCommitMessage] = useState('');
  const [busy, setBusy] = useState<'push' | 'pull' | 'config' | null>(null);
  const [logs, setLogs] = useState<SyncLogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [repoUrlInput, setRepoUrlInput] = useState(syncStatus?.repoUrl || '');
  const [branchInput, setBranchInput] = useState(syncStatus?.branch || 'main');
  const [tokenInput, setTokenInput] = useState('');

  useEffect(() => {
    if (!syncStatus) return;
    setRepoUrlInput(syncStatus.repoUrl || '');
    setBranchInput(syncStatus.branch || 'main');

    const vaultCount = syncStatus.pendingFiles.filter((f) => f.isVault).length;
    const totalCount = syncStatus.pendingFiles.length;
    if (!commitMessage) {
      if (vaultCount > 0 && vaultCount === totalCount) {
        setCommitMessage(`vault: sync ${vaultCount} media file${vaultCount === 1 ? '' : 's'} to BatCave`);
      } else if (totalCount > 0) {
        setCommitMessage(`batcave: sync ${totalCount} local change${totalCount === 1 ? '' : 's'}`);
      } else {
        setCommitMessage('vault: sync BatCave archive');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncStatus]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('config');
    setError(null);
    setSuccessNote(null);
    try {
      const res = await fetch('/api/sync/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl: repoUrlInput.trim(),
          branch: branchInput.trim() || 'main',
          token: tokenInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save GitHub configuration.');
      } else {
        setTokenInput('');
        setSuccessNote('GitHub remote configuration saved locally.');
        if (data.status) onSynced(data.status);
        setShowSettings(false);
      }
    } catch {
      setError('Could not reach local BatCave server.');
    } finally {
      setBusy(null);
    }
  };

  const handleClearToken = async () => {
    setBusy('config');
    try {
      const res = await fetch('/api/sync/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearToken: true }),
      });
      const data = await res.json();
      if (res.ok && data.status) {
        onSynced(data.status);
        setSuccessNote('Cleared saved local Personal Access Token.');
      }
    } finally {
      setBusy(null);
    }
  };

  const handlePush = async () => {
    setBusy('push');
    setError(null);
    setSuccessNote(null);
    setLogs([
      {
        step: 'sync',
        status: 'running',
        detail: `Starting GitHub sync (${scope === 'vault' ? 'vault media only' : 'all local changes'})...`,
        timestamp: new Date().toISOString(),
      },
    ]);

    try {
      const res = await fetch('/api/sync/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: commitMessage.trim(),
          scope,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.logs)) setLogs(data.logs);
      if (data.status) onSynced(data.status);

      if (!res.ok || !data.ok) {
        setError(data.error || 'GitHub sync failed.');
      } else {
        const msg = data.commitHash
          ? `Synced cleanly to GitHub (${data.commitHash}).`
          : 'BatCave is fully synchronized with GitHub.';
        setSuccessNote(msg);
        onToast(msg, true);
      }
    } catch {
      setError('Could not reach local BatCave sync server.');
    } finally {
      setBusy(null);
    }
  };

  const handlePull = async () => {
    setBusy('pull');
    setError(null);
    setSuccessNote(null);
    try {
      const res = await fetch('/api/sync/pull', { method: 'POST' });
      const data = await res.json();
      if (Array.isArray(data.logs)) setLogs(data.logs);
      if (data.status) onSynced(data.status);
      if (!res.ok || !data.ok) {
        setError(data.error || 'Pull from GitHub failed.');
      } else {
        setSuccessNote('Pulled latest changes from GitHub.');
        onToast('Pulled latest BatCave vault from GitHub.', true);
      }
    } catch {
      setError('Could not reach local BatCave sync server.');
    } finally {
      setBusy(null);
    }
  };

  const pendingFiles = syncStatus?.pendingFiles || [];
  const filteredPending =
    scope === 'vault' ? pendingFiles.filter((f) => f.isVault) : pendingFiles;
  const pendingPayload = filteredPending.reduce((acc, f) => acc + (f.sizeBytes || 0), 0);

  return (
    <div
      className="overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="GitHub Sync Console"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <div className="drawer-title-group">
            <span className="section-eyebrow-jp" style={{ marginBottom: 0 }}>
              同期管理 // GITHUB REMOTE ENGINE
            </span>
            <h2>Sync With GitHub</h2>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={Boolean(busy)}
            aria-label="Close sync drawer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Connected Repo Box */}
          <div className="notice-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <GitBranch size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {syncStatus?.webUrl
                    ? syncStatus.webUrl.replace(/^https?:\/\/github\.com\//i, '')
                    : 'No GitHub Repo Connected'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {syncStatus?.webUrl && (
                  <a
                    href={syncStatus.webUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="icon-btn"
                    title="Open repository on GitHub"
                  >
                    <ExternalLink size={14} />
                  </a>
                )}
                {!hostedMode && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setShowSettings((prev) => !prev)}
                    title="Configure GitHub remote URL or token"
                    aria-expanded={showSettings}
                  >
                    <Settings2 size={15} />
                  </button>
                )}
              </div>
            </div>

            <div
              className="mono"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 16,
                fontSize: '0.68rem',
                color: 'var(--ink-secondary)',
              }}
            >
              <span>BRANCH: {syncStatus?.branch || 'main'}</span>
              <span>VAULT: {formatBytes(syncStatus?.vaultDiskBytes ?? 0)}</span>
              <span>LAST COMMIT: {formatArchivalDateTime(syncStatus?.lastSyncAt)}</span>
            </div>
          </div>

          {hostedMode ? (
            <>
              <div className="notice-box ok" style={{ display: 'flex', gap: 10 }}>
                <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  <strong>Hosted Live on GitHub Pages.</strong> Every commit pushed from your local
                  BatCave server automatically triggers GitHub Actions to rebuild and publish new clips
                  here.
                </span>
              </div>

              <div className="notice-box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="mono" style={{ fontSize: '0.7rem', letterSpacing: '0.12em', color: 'var(--ink-secondary)' }}>
                  HOW TO SYNC NEW LOCAL VIDEOS TO THIS SITE
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: '0.82rem', color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <li>Run <code>npm start</code> inside your local <code>batcave</code> folder and open <code>http://127.0.0.1:4180</code>.</li>
                  <li>Upload local videos — BatCave copies them into <code>public/vault/videos/</code> (tracked with Git LFS).</li>
                  <li>Click <strong>Sync To GitHub</strong> — GitHub Actions automatically updates this live site.</li>
                </ol>
              </div>
            </>
          ) : (
            <>
              {/* Expandable Remote & PAT Config */}
              {(showSettings || !syncStatus?.repoUrl) && (
            <form
              onSubmit={handleSaveConfig}
              style={{
                padding: 16,
                border: '1px solid var(--line-strong)',
                background: 'var(--bg-void)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div className="mono" style={{ fontSize: '0.7rem', letterSpacing: '0.12em', color: 'var(--ink-secondary)' }}>
                REPOSITORY CONNECTION SETTINGS
              </div>
              <div className="field">
                <label htmlFor="sync-repo-url">GitHub Repository URL</label>
                <input
                  id="sync-repo-url"
                  value={repoUrlInput}
                  onChange={(e) => setRepoUrlInput(e.target.value)}
                  placeholder="https://github.com/sulakshana1461/BatCave.git"
                  required
                />
              </div>
              <div className="field-grid">
                <div className="field full">
                  <label htmlFor="sync-branch">Branch</label>
                  <input
                    id="sync-branch"
                    value={branchInput}
                    onChange={(e) => setBranchInput(e.target.value)}
                    placeholder="main"
                  />
                </div>
                <div className="field full">
                  <label htmlFor="sync-token">Optional Personal Access Token (Local Only)</label>
                  <input
                    id="sync-token"
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder={
                      syncStatus?.hasSavedToken
                        ? '•••••••• (saved locally)'
                        : 'Leave blank to use Windows Git Credential Manager'
                    }
                  />
                </div>
              </div>

              <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                <KeyRound size={12} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                By default BatCave uses your Windows Git Credential Manager. Optional tokens are stored
                only in gitignored <code>.batcave-sync.local.json</code> and never committed.
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
                {syncStatus?.hasSavedToken ? (
                  <button type="button" className="btn btn-danger" onClick={handleClearToken}>
                    Clear Saved Token
                  </button>
                ) : (
                  <span />
                )}
                <button type="submit" className="btn btn-subtle" disabled={busy === 'config'}>
                  {busy === 'config' ? 'Saving...' : 'Save Connection'}
                </button>
              </div>
            </form>
          )}

          {/* Sync Scope & Commit Message */}
          <div className="field-grid">
            <div className="field full">
              <label htmlFor="sync-scope">Sync Scope</label>
              <select
                id="sync-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as 'all' | 'vault')}
              >
                <option value="all">Entire BatCave Site + Internal Vault Media</option>
                <option value="vault">Internal Vault Media Only (public/vault/*)</option>
              </select>
            </div>
            <div className="field full">
              <label htmlFor="sync-msg">Commit Message</label>
              <input
                id="sync-msg"
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                placeholder="vault: sync clips to BatCave"
              />
            </div>
          </div>

          {/* Pending Queue Preview */}
          <div style={{ border: '1px solid var(--line-hairline)', background: 'var(--bg-void)' }}>
            <div className="ledger-panel-head" style={{ padding: '12px 14px' }}>
              <span className="ledger-panel-title">
                Pending Changes ({filteredPending.length})
              </span>
              <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink-secondary)' }}>
                PAYLOAD: {formatBytes(pendingPayload)}
              </span>
            </div>

            {filteredPending.length > 0 ? (
              <ul className="pending-file-list" style={{ maxHeight: 165, overflowY: 'auto' }}>
                {filteredPending.map((pf) => (
                  <li key={pf.path} className="pending-file-item" style={{ padding: '8px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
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
            ) : (
              <div className="mono" style={{ padding: '14px', fontSize: '0.74rem', color: 'var(--ink-secondary)' }}>
                {syncStatus && syncStatus.unpushedCommits > 0
                  ? `${syncStatus.unpushedCommits} local commit(s) ready to push to origin/${syncStatus.branch}.`
                  : 'Working tree clean — all local vault files are committed.'}
              </div>
            )}
          </div>

          {error && (
            <div className="notice-box error" style={{ display: 'flex', gap: 10 }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span style={{ wordBreak: 'break-word' }}>{error}</span>
            </div>
          )}

          {successNote && (
            <div className="notice-box ok" style={{ display: 'flex', gap: 10 }}>
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{successNote}</span>
            </div>
          )}

          {/* Live Sync Terminal */}
          {logs.length > 0 && (
            <div className="sync-terminal" aria-live="polite">
              {logs.map((entry, idx) => (
                <div key={`${entry.step}-${idx}`} className={`sync-log-line ${entry.status}`}>
                  <span className="sync-log-step">[{entry.step}]</span>
                  <span className="sync-log-detail">{entry.detail}</span>
                </div>
              ))}
            </div>
          )}
            </>
          )}
        </div>

        <div className="drawer-footer">
          {hostedMode ? (
            <>
              <a
                href={`${syncStatus?.webUrl || 'https://github.com/sulakshana1461/BatCave'}/actions`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-subtle"
              >
                <ExternalLink size={14} />
                <span>Deploy Workflow</span>
              </a>
              <a
                href={syncStatus?.webUrl || 'https://github.com/sulakshana1461/BatCave'}
                target="_blank"
                rel="noreferrer"
                className="btn btn-crimson"
                style={{ flex: 1 }}
              >
                <GitBranch size={14} />
                <span>Open GitHub Repository</span>
              </a>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-subtle"
                onClick={handlePull}
                disabled={Boolean(busy) || !syncStatus?.repoUrl}
              >
                <ArrowDownToLine size={14} />
                <span>{busy === 'pull' ? 'Pulling...' : 'Pull'}</span>
              </button>

              <button
                type="button"
                className="btn btn-crimson"
                style={{ flex: 1 }}
                onClick={handlePush}
                disabled={Boolean(busy) || !syncStatus?.repoUrl}
              >
                <RefreshCw size={14} className={busy === 'push' ? 'spin' : ''} />
                <span>{busy === 'push' ? 'Syncing To GitHub...' : 'Sync To GitHub'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
