import React, { useEffect, useRef, useState } from 'react';
import { X, Star, Trash2, Save, HardDrive, Check } from 'lucide-react';
import { VaultVideo } from '../types';
import {
  CATEGORIES,
  formatArchivalDate,
  formatBytes,
  formatDuration,
  formatResolution,
  resolveAssetUrl,
} from '../utils/format';

interface ScreeningModalProps {
  video: VaultVideo;
  hostedMode?: boolean;
  onClose: () => void;
  onUpdated: (updated: VaultVideo) => void;
  onDelete: (video: VaultVideo) => void;
}

export const ScreeningModal: React.FC<ScreeningModalProps> = ({
  video,
  hostedMode = false,
  onClose,
  onUpdated,
  onDelete,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [title, setTitle] = useState(video.title);
  const [jpTitle, setJpTitle] = useState(video.jpTitle);
  const [category, setCategory] = useState(video.category);
  const [studio, setStudio] = useState(video.studio);
  const [year, setYear] = useState(String(video.year));
  const [notes, setNotes] = useState(video.notes);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') onClose();
        return;
      }

      const el = videoRef.current;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ' && el) {
        e.preventDefault();
        if (el.paused) el.play().catch(() => {});
        else el.pause();
      } else if ((e.key === 'f' || e.key === 'F') && el) {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          el.requestFullscreen().catch(() => {});
        }
      } else if ((e.key === 'm' || e.key === 'M') && el) {
        el.muted = !el.muted;
      } else if (e.key === 'ArrowRight' && el) {
        el.currentTime = Math.min(el.duration || 0, el.currentTime + 5);
      } else if (e.key === 'ArrowLeft' && el) {
        el.currentTime = Math.max(0, el.currentTime - 5);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/videos/${encodeURIComponent(video.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          jpTitle,
          category,
          studio,
          year: Number(year) || video.year,
          notes,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        onUpdated({ ...video, ...data.video });
        setSavedFlag(true);
        setTimeout(() => setSavedFlag(false), 1800);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleFeature = async () => {
    const res = await fetch(`/api/videos/${encodeURIComponent(video.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ featured: true }),
    });
    if (res.ok) {
      const data = await res.json();
      onUpdated({ ...video, ...data.video, featured: true });
    }
  };

  return (
    <div
      className="screening-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Screening ${video.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="screening-shell">
        <div className="screening-stage">
          <video
            ref={videoRef}
            className="screening-video"
            src={resolveAssetUrl(video.videoUrl)}
            poster={video.posterUrl ? resolveAssetUrl(video.posterUrl) : undefined}
            controls
            autoPlay
            playsInline
          />

          <div className="screening-shortcuts">
            <span>SPACE PLAY/PAUSE · ←/→ ±5S · M MUTE · F FULLSCREEN · ESC CLOSE</span>
            <span>{video.relativePath}</span>
          </div>
        </div>

        <aside className="screening-inspector">
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <span className="section-eyebrow-jp" style={{ marginBottom: 4 }}>
                {video.jpTitle || '上映室 // INSPECTOR'}
              </span>
              <h2
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.15rem',
                  textTransform: 'uppercase',
                  lineHeight: 1.15,
                }}
              >
                {video.title}
              </h2>
            </div>

            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close screening theater">
              <X size={18} />
            </button>
          </div>

          <div className="inspector-kv">
            <div>
              <span className="kv-label">Runtime</span>
              <span className="kv-val">{formatDuration(video.durationSec)}</span>
            </div>
            <div>
              <span className="kv-label">File Size</span>
              <span className="kv-val">{formatBytes(video.sizeBytes)}</span>
            </div>
            <div>
              <span className="kv-label">Resolution</span>
              <span className="kv-val">{formatResolution(video.width, video.height)}</span>
            </div>
            <div>
              <span className="kv-label">Sync Status</span>
              <span className="kv-val" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className={`status-dot ${video.syncStatus}`} />
                {video.syncStatus === 'synced' ? 'SYNCED' : 'LOCAL'}
              </span>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <span className="kv-label">Internal Folder Path</span>
              <span className="kv-val" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, wordBreak: 'break-all' }}>
                <HardDrive size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                {video.relativePath}
              </span>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <span className="kv-label">Archived On</span>
              <span className="kv-val">{formatArchivalDate(video.addedAt)}</span>
            </div>
          </div>

          {hostedMode && !video.id.startsWith('session-') ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="notice-box" style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                <strong>Hosted Archive Screening:</strong> Playing synced reel directly from GitHub
                Pages. Edit metadata or remove files from your local BatCave studio (<code>npm start</code>)
                and sync to update the hosted vault.
              </div>
              {video.notes && (
                <div>
                  <span className="kv-label" style={{ marginBottom: 4 }}>Archival Notes</span>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                    {video.notes}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <>
              <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="field">
                  <label htmlFor="edit-title">Title</label>
                  <input
                    id="edit-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="edit-jp">Japanese Subtitle</label>
                  <input
                    id="edit-jp"
                    value={jpTitle}
                    onChange={(e) => setJpTitle(e.target.value)}
                    placeholder="深夜の記録"
                  />
                </div>

                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="edit-cat">Category</label>
                    <select id="edit-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                      {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="edit-year">Year</label>
                    <input
                      id="edit-year"
                      type="number"
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="edit-studio">Studio / Source</label>
                  <input
                    id="edit-studio"
                    value={studio}
                    onChange={(e) => setStudio(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="edit-notes">Archival Notes</label>
                  <textarea
                    id="edit-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                {!hostedMode && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button type="submit" className="btn btn-crimson" style={{ flex: 1 }} disabled={saving}>
                      {savedFlag ? <Check size={14} /> : <Save size={14} />}
                      <span>{savedFlag ? 'Saved' : saving ? 'Saving...' : 'Save Info'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-subtle"
                      onClick={handleFeature}
                      title="Feature this video on the hero screening stage"
                    >
                      <Star size={14} fill={video.featured ? '#E01E2F' : 'none'} />
                    </button>
                  </div>
                )}
              </form>

              <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--line-hairline)' }}>
                {confirmDelete ? (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ flex: 1 }}
                      onClick={() => onDelete(video)}
                    >
                      {hostedMode ? 'Confirm Remove Preview' : 'Confirm Delete File'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-subtle"
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ width: '100%' }}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={14} />
                    <span>{hostedMode ? 'Remove Session Preview' : 'Delete From Local Folder'}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
