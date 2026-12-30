import React, { useState } from 'react';
import { Play, Star, Trash2, Upload, FolderOpen, ArrowUpRight } from 'lucide-react';
import { VaultVideo } from '../types';
import { formatArchivalDate, formatBytes, formatDuration, resolveAssetUrl } from '../utils/format';

interface VideoGridProps {
  videos: VaultVideo[];
  hasAnyVideos: boolean;
  columns: 2 | 3;
  hostedMode?: boolean;
  onPlay: (video: VaultVideo) => void;
  onFeature: (video: VaultVideo) => void;
  onDelete: (video: VaultVideo) => void;
  onDropFile: (file: File) => void;
  onOpenUpload: () => void;
  onResetFilters: () => void;
}

export const VideoGrid: React.FC<VideoGridProps> = ({
  videos,
  hasAnyVideos,
  columns,
  hostedMode = false,
  onPlay,
  onFeature,
  onDelete,
  onDropFile,
  onOpenUpload,
  onResetFilters,
}) => {
  const [dragOver, setDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onDropFile(file);
    }
  };

  return (
    <section className="vault-grid-section" aria-label="Local anime video vault">
      <div className="container">
        {videos.length > 0 ? (
          <div className={`vault-grid ${columns === 3 ? 'cols-3' : ''}`}>
            {videos.map((video) => {
              const isSynced = video.syncStatus === 'synced';
              return (
                <article key={video.id} className="still-card">
                  <button
                    type="button"
                    className="still-media-btn"
                    onClick={() => onPlay(video)}
                    aria-label={`Play ${video.title}`}
                  >
                    {video.posterUrl ? (
                      <img
                        className="still-poster"
                        src={resolveAssetUrl(video.posterUrl)}
                        alt={video.title}
                        loading="lazy"
                      />
                    ) : (
                      <video
                        className="still-video-preview"
                        src={`${resolveAssetUrl(video.videoUrl)}#t=0.5`}
                        muted
                        playsInline
                        preload="metadata"
                      />
                    )}

                    <div className="still-scrim" />

                    <div className="still-top-bar">
                      <span className="still-sync-tag">
                        <span className={`status-dot ${video.syncStatus}`} />
                        {isSynced ? 'SYNCED' : 'LOCAL'}
                      </span>

                      <span className="still-duration">
                        {formatDuration(video.durationSec)} · {formatBytes(video.sizeBytes)}
                      </span>
                    </div>

                    <div className="still-center-play">
                      <span className="play-circle">
                        <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
                      </span>
                    </div>

                    <div className="still-overlay-caption">
                      <h3 className="still-title">{video.title}</h3>
                      <div className="still-subline">
                        <strong>{video.studio}</strong>
                        <span>{video.category}</span>
                        <span className="mono">{video.year}</span>
                        <span className="mono" style={{ opacity: 0.72 }}>
                          {formatArchivalDate(video.addedAt)}
                        </span>
                        {video.jpTitle && <span className="jp-tag">{video.jpTitle}</span>}
                      </div>
                    </div>
                  </button>

                  <div className="still-footer">
                    <span className="still-path" title={video.relativePath}>
                      {video.relativePath}
                    </span>

                    <div className="still-quick-actions">
                      {(!hostedMode || video.id.startsWith('session-')) && (
                        <>
                          <button
                            type="button"
                            className="icon-btn"
                            title={video.featured ? 'Featured on screening hero' : 'Set as hero feature'}
                            aria-label={`Feature ${video.title}`}
                            onClick={() => onFeature(video)}
                            style={video.featured ? { color: 'var(--accent)' } : undefined}
                          >
                            <Star size={14} fill={video.featured ? 'currentColor' : 'none'} />
                          </button>

                          <button
                            type="button"
                            className="icon-btn danger"
                            title={hostedMode ? 'Remove session preview' : 'Remove video from internal vault folder'}
                            aria-label={`Delete ${video.title}`}
                            onClick={() => onDelete(video)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : hasAnyVideos ? (
          <div className="notice-box" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <span>No archived reels match your active category or search filter.</span>
            <button type="button" className="btn btn-ghost" onClick={onResetFilters}>
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="chamber-banner">
            <div className="chamber-visual">
              <img
                src={resolveAssetUrl('art/vault-chamber.jpg')}
                alt="Subterranean concrete BatCave screening vault chamber"
              />
            </div>
            <div className="chamber-body">
              <span className="section-eyebrow-jp">保管庫待機中 // CHAMBER READY</span>
              <h3 className="chamber-title">The Screening Vault Is Ready For Local Media</h3>
              <p className="chamber-desc">
                Select or drop any local video file (MP4, WebM, MOV, or MKV — unlimited local size).
                BatCave copies the file straight into its internal website folder, extracts a crisp
                16:9 anime frame thumbnail, and queues it for one-click GitHub sync via Git LFS.
              </p>
              <div className="chamber-path-chip">
                <FolderOpen size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <span>batcave/public/vault/videos/</span>
              </div>
              <div style={{ marginTop: 6 }}>
                <button type="button" className="btn btn-crimson" onClick={onOpenUpload}>
                  <Upload size={14} />
                  <span>Upload Local Video</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <div
          className={`quick-drop-strip ${dragOver ? 'drag-over' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="quick-drop-left">
            <span className="circle-arrow-badge" aria-hidden="true">
              <ArrowUpRight size={17} />
            </span>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.88rem', letterSpacing: '0.04em' }}>
                DROP LOCAL VIDEO DIRECTLY INTO INTERNAL VAULT
              </div>
              <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                MP4 / WEBM / MOV / MKV · COPIED TO public/vault/videos/ · UNLIMITED LOCAL SIZE
              </div>
            </div>
          </div>

          <button type="button" className="btn btn-ghost" onClick={onOpenUpload}>
            <Upload size={14} />
            <span>Browse Local Files</span>
          </button>
        </div>
      </div>
    </section>
  );
};
