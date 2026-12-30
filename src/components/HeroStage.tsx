import React from 'react';
import { Play, Upload, GitBranch, HardDrive, ExternalLink } from 'lucide-react';
import { SyncStatus, VaultVideo } from '../types';
import {
  formatArchivalDate,
  formatBytes,
  formatDuration,
  formatResolution,
  resolveAssetUrl,
} from '../utils/format';

interface HeroStageProps {
  featuredVideo: VaultVideo | null;
  totalClips: number;
  syncStatus: SyncStatus | null;
  onPlayVideo: (video: VaultVideo) => void;
  onOpenUpload: () => void;
  onOpenSync: () => void;
}

export const HeroStage: React.FC<HeroStageProps> = ({
  featuredVideo,
  totalClips,
  syncStatus,
  onPlayVideo,
  onOpenUpload,
  onOpenSync,
}) => {
  const repoLabel = syncStatus?.webUrl
    ? syncStatus.webUrl.replace(/^https?:\/\/github\.com\//i, '')
    : 'NOT LINKED';

  return (
    <section className="hero-stage" id="top" aria-label="Featured screening stage">
      <div className="hero-media">
        {featuredVideo ? (
          featuredVideo.posterUrl ? (
            <img src={resolveAssetUrl(featuredVideo.posterUrl)} alt={featuredVideo.title} />
          ) : (
            <video
              src={`${resolveAssetUrl(featuredVideo.videoUrl)}#t=0.5`}
              muted
              playsInline
              preload="metadata"
            />
          )
        ) : (
          <img
            src={resolveAssetUrl('art/hero-vault.jpg')}
            alt="Rain-slicked midnight Tokyo brutalist rooftop observatory"
          />
        )}
      </div>

      <div className="hero-scrim" />

      <span className="reg-mark tl" aria-hidden="true">
        + 01 / SCREENING STAGE
      </span>
      <span className="reg-mark tr" aria-hidden="true">
        24FPS · LOCAL VAULT +
      </span>

      <div className="container hero-inner">
        <div className="hero-copy">
          {featuredVideo ? (
            <>
              <div className="hero-kicker">
                <span className="hero-kicker-jp">{featuredVideo.jpTitle || '注目収録作品'}</span>
                <span className="hero-kicker-rule" />
                <span className="hero-kicker-meta">
                  FEATURED REEL · {featuredVideo.category} · {featuredVideo.year}
                </span>
              </div>

              <h1 className="hero-title">{featuredVideo.title}</h1>

              <p className="hero-deck">
                {featuredVideo.notes ||
                  `Archived locally inside ${featuredVideo.relativePath}. Ready for full-theater playback and direct GitHub synchronization.`}
              </p>

              <div className="hero-actions">
                <button
                  type="button"
                  className="hero-play-btn"
                  onClick={() => onPlayVideo(featuredVideo)}
                >
                  <span className="play-circle">
                    <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
                  </span>
                  <span>Screen Reel</span>
                </button>

                <button type="button" className="btn btn-ghost" onClick={onOpenUpload}>
                  <Upload size={14} />
                  <span>Copy Local Video</span>
                </button>
              </div>

              <div className="hero-meta-bar">
                <span className="hero-meta-item">
                  <span className="hero-meta-label">STUDIO</span>
                  <span>{featuredVideo.studio}</span>
                </span>
                <span className="hero-meta-item">
                  <span className="hero-meta-label">RUNTIME</span>
                  <span className="tabular">{formatDuration(featuredVideo.durationSec)}</span>
                </span>
                <span className="hero-meta-item">
                  <span className="hero-meta-label">FORMAT</span>
                  <span className="tabular">
                    {formatResolution(featuredVideo.width, featuredVideo.height)} ·{' '}
                    {formatBytes(featuredVideo.sizeBytes)}
                  </span>
                </span>
                <span className="hero-meta-item">
                  <span className={`status-dot ${featuredVideo.syncStatus}`} />
                  <span>
                    {featuredVideo.syncStatus === 'synced' ? 'GITHUB SYNCED' : 'LOCAL / PENDING SYNC'}
                  </span>
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="hero-kicker">
                <span className="hero-kicker-jp">秘密基地・映像保管庫</span>
                <span className="hero-kicker-rule" />
                <span className="hero-kicker-meta">PRIVATE ANIME ARCHIVE // BATCAVE</span>
              </div>

              <h1 className="hero-title">
                MIDNIGHT ANIME
                <span className="muted-line">SCREENING VAULT</span>
              </h1>

              <p className="hero-deck">
                Copy local anime clips, sakuga cuts, openings, and short reels straight into
                BatCave&apos;s internal folder, inspect frames in a dark-room theater, and sync your
                vault directly to GitHub in one click.
              </p>

              <div className="hero-actions">
                <button type="button" className="hero-play-btn" onClick={onOpenUpload}>
                  <span className="play-circle">
                    <Upload size={18} />
                  </span>
                  <span>Ingest First Local Video</span>
                </button>

                <button type="button" className="btn btn-ghost" onClick={onOpenSync}>
                  <GitBranch size={14} />
                  <span>GitHub Sync Console</span>
                </button>
              </div>

              <div className="hero-meta-bar">
                <span className="hero-meta-item">
                  <HardDrive size={13} />
                  <span className="hero-meta-label">VAULT DIR</span>
                  <span>public/vault/videos/</span>
                </span>
                <span className="hero-meta-item">
                  <span className="hero-meta-label">CLIPS</span>
                  <span className="tabular">{String(totalClips).padStart(2, '0')}</span>
                </span>
                <span className="hero-meta-item">
                  <span className="hero-meta-label">GITHUB</span>
                  {syncStatus?.webUrl ? (
                    <a
                      href={syncStatus.webUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--ink-primary)' }}
                    >
                      <span>{repoLabel}</span>
                      <ExternalLink size={11} />
                    </a>
                  ) : (
                    <span>{repoLabel}</span>
                  )}
                </span>
                <span className="hero-meta-item">
                  <span className="hero-meta-label">UPDATED</span>
                  <span className="tabular">{formatArchivalDate(syncStatus?.lastSyncAt)}</span>
                </span>
              </div>
            </>
          )}
        </div>

        <aside className="hero-tategaki" aria-hidden="true">
          <span className="hero-tategaki-code">零壱</span>
          <span className="hero-tategaki-jp">バットケイブ映像庫</span>
          <span className="hero-tategaki-code">二〇二六</span>
        </aside>
      </div>
    </section>
  );
};
