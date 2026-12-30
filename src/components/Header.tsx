import React, { useState } from 'react';
import { Upload, GitBranch, Menu, X, RefreshCw } from 'lucide-react';
import { ActiveTab, SyncStatus } from '../types';
import { BatCrest } from './BatCrest';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenUpload: () => void;
  onOpenSync: () => void;
  syncStatus: SyncStatus | null;
  isSyncing: boolean;
  hostedMode?: boolean;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; jp: string }> = [
  { id: 'vault', label: 'Vault', jp: '映像庫' },
  { id: 'timeline', label: 'Timeline', jp: '沿革' },
  { id: 'synclog', label: 'Sync Log', jp: '同期記録' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  onOpenUpload,
  onOpenSync,
  syncStatus,
  isSyncing,
  hostedMode = false,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const pendingCount =
    (syncStatus?.pendingFiles.length ?? 0) + (syncStatus?.unpushedCommits ?? 0);
  const hasRemote = Boolean(syncStatus?.repoUrl);
  const isSynced = hasRemote && pendingCount === 0 && Boolean(syncStatus?.hasUpstream);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <a
          href="#top"
          className="brand-mark"
          onClick={(e) => {
            e.preventDefault();
            onTabChange('vault');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <BatCrest size={26} />
          <span className="brand-wordmark">
            <span className="brand-title">BATCAVE</span>
            <span className="brand-jp">秘密基地</span>
          </span>
        </a>

        <nav className="header-nav" aria-label="Primary archive sections">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-tab ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => onTabChange(item.id)}
            >
              <span>{item.label}</span>
              <span className="nav-tab-jp">{item.jp}</span>
            </button>
          ))}
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onOpenUpload}
            title="Copy a local video into BatCave's internal vault folder"
          >
            <Upload size={14} />
            <span className="btn-label-hide-xs">Upload</span>
          </button>

          <button
            type="button"
            className={`btn ${isSynced ? 'btn-subtle' : 'btn-crimson'}`}
            onClick={onOpenSync}
            title="Sync local BatCave videos with GitHub"
          >
            {isSyncing ? (
              <RefreshCw size={14} className="spin" />
            ) : (
              <span className={`status-dot ${isSynced ? 'synced' : 'pending'}`} />
            )}
            <GitBranch size={14} />
            <span className="btn-label-hide-xs">{hostedMode ? 'GitHub Live' : 'Sync GitHub'}</span>
            {pendingCount > 0 && (
              <span className="sync-count-pill tabular">{pendingCount}</span>
            )}
          </button>

          <button
            type="button"
            className="mobile-menu-btn"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      <div className={`mobile-nav-drawer ${mobileOpen ? 'open' : ''}`}>
        <div className="mobile-nav-list">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => {
                onTabChange(item.id);
                setMobileOpen(false);
              }}
            >
              <span>{item.label}</span>
              <span className="jp" style={{ color: 'var(--ink-muted)', fontSize: '0.76rem' }}>
                {item.jp}
              </span>
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};
