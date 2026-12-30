import React, { useEffect, useRef, useState } from 'react';
import { Search, LayoutGrid, Rows2, ChevronDown, Check } from 'lucide-react';
import { SyncStatus } from '../types';
import { CATEGORIES, formatBytes } from '../utils/format';

export type SortMode = 'newest' | 'title' | 'size' | 'duration';
export type SyncFilter = 'all' | 'synced' | 'unsynced';

interface DropdownOption<T extends string> {
  value: T;
  label: string;
}

interface ArchivalDropdownProps<T extends string> {
  value: T;
  options: DropdownOption<T>[];
  onChange: (val: T) => void;
  ariaLabel: string;
}

function ArchivalDropdown<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: ArchivalDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const active = options.find((o) => o.value === value) || options[0];

  return (
    <div ref={rootRef} className="archival-dropdown">
      <button
        type="button"
        className={`archival-dropdown-trigger ${open ? 'open' : ''}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{active.label}</span>
        <ChevronDown size={13} className={`dropdown-chevron ${open ? 'rotated' : ''}`} />
      </button>

      {open && (
        <ul className="archival-dropdown-menu" role="listbox" aria-label={ariaLabel}>
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  className={`archival-dropdown-item ${selected ? 'selected' : ''}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span>{opt.label}</span>
                  {selected && <Check size={12} style={{ color: 'var(--accent)' }} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const SYNC_OPTIONS: DropdownOption<SyncFilter>[] = [
  { value: 'all', label: 'All Sync States' },
  { value: 'synced', label: 'GitHub Synced' },
  { value: 'unsynced', label: 'Local / Unsynced' },
];

const SORT_OPTIONS: DropdownOption<SortMode>[] = [
  { value: 'newest', label: 'Newest Added' },
  { value: 'title', label: 'Title A–Z' },
  { value: 'size', label: 'File Size' },
  { value: 'duration', label: 'Runtime' },
];

interface FilterBarProps {
  totalCount: number;
  visibleCount: number;
  category: string;
  onCategoryChange: (cat: string) => void;
  syncFilter: SyncFilter;
  onSyncFilterChange: (f: SyncFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortMode: SortMode;
  onSortChange: (s: SortMode) => void;
  columns: 2 | 3;
  onColumnsChange: (c: 2 | 3) => void;
  syncStatus: SyncStatus | null;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  totalCount,
  visibleCount,
  category,
  onCategoryChange,
  syncFilter,
  onSyncFilterChange,
  searchQuery,
  onSearchChange,
  sortMode,
  onSortChange,
  columns,
  onColumnsChange,
  syncStatus,
}) => {
  const pendingCount =
    (syncStatus?.pendingFiles.length ?? 0) + (syncStatus?.unpushedCommits ?? 0);

  return (
    <section className="catalog-head" aria-label="Vault catalog filters and metrics">
      <div className="container">
        <div className="section-header-row">
          <div>
            <span className="section-eyebrow-jp">映像収録目録 // INTERNAL FOLDER INDEX</span>
            <h2 className="section-heading">
              Vault Archive{' '}
              <span className="mono" style={{ fontSize: '0.9rem', color: 'var(--ink-muted)', fontWeight: 400 }}>
                [{String(visibleCount).padStart(2, '0')} / {String(totalCount).padStart(2, '0')}]
              </span>
            </h2>
          </div>

          <div className="telemetry-strip">
            <div className="telemetry-cell">
              <span className="telemetry-label">Internal Folder</span>
              <span className="telemetry-value">public/vault/videos</span>
            </div>
            <div className="telemetry-cell">
              <span className="telemetry-label">Vault Disk</span>
              <span className="telemetry-value">{formatBytes(syncStatus?.vaultDiskBytes ?? 0)}</span>
            </div>
            <div className="telemetry-cell">
              <span className="telemetry-label">GitHub Queue</span>
              <span className="telemetry-value" style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <span className={`status-dot ${pendingCount === 0 && syncStatus?.hasUpstream ? 'synced' : 'pending'}`} />
                {pendingCount === 0 && syncStatus?.hasUpstream
                  ? 'UP TO DATE'
                  : `${pendingCount} PENDING`}
              </span>
            </div>
          </div>
        </div>

        <div className="filter-bar">
          <div className="category-tabs" role="tablist" aria-label="Filter by anime category">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                className={`cat-tab ${category === cat ? 'active' : ''}`}
                onClick={() => onCategoryChange(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="filter-controls">
            <div className="search-box">
              <Search size={14} />
              <input
                type="search"
                className="search-input"
                placeholder="Search reels..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                aria-label="Search vault videos"
              />
            </div>

            <ArchivalDropdown
              value={syncFilter}
              options={SYNC_OPTIONS}
              onChange={onSyncFilterChange}
              ariaLabel="Filter by GitHub sync status"
            />

            <ArchivalDropdown
              value={sortMode}
              options={SORT_OPTIONS}
              onChange={onSortChange}
              ariaLabel="Sort vault clips"
            />

            <div className="density-toggle" aria-label="Grid column density">
              <button
                type="button"
                className={`density-btn ${columns === 2 ? 'active' : ''}`}
                onClick={() => onColumnsChange(2)}
                title="Widescreen 2-column screening grid"
                aria-label="2 columns"
              >
                <Rows2 size={15} />
              </button>
              <button
                type="button"
                className={`density-btn ${columns === 3 ? 'active' : ''}`}
                onClick={() => onColumnsChange(3)}
                title="Compact 3-column index grid"
                aria-label="3 columns"
              >
                <LayoutGrid size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
