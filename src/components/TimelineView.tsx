import React, { useMemo } from 'react';
import { Play, Upload } from 'lucide-react';
import { VaultVideo } from '../types';
import { formatArchivalDate, formatBytes, formatDuration, resolveAssetUrl } from '../utils/format';

interface TimelineViewProps {
  videos: VaultVideo[];
  onPlay: (video: VaultVideo) => void;
  onOpenUpload: () => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  videos,
  onPlay,
  onOpenUpload,
}) => {
  const groupedByYear = useMemo(() => {
    const groups = new Map<number, VaultVideo[]>();
    const sorted = [...videos].sort(
      (a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
    );
    for (const v of sorted) {
      const yr = v.year || new Date(v.addedAt).getFullYear();
      const bucket = groups.get(yr) || [];
      bucket.push(v);
      groups.set(yr, bucket);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0] - a[0]);
  }, [videos]);

  return (
    <section className="timeline-section container" aria-label="Chronological anime filmography timeline">
      <div className="section-header-row">
        <div>
          <span className="section-eyebrow-jp">沿革・収録年表 // STUDIO ARCHIVAL CHRONOLOGY</span>
          <h2 className="section-heading">Screening Timeline</h2>
        </div>

        <button type="button" className="btn btn-ghost" onClick={onOpenUpload}>
          <Upload size={14} />
          <span>Add Reel To Timeline</span>
        </button>
      </div>

      {groupedByYear.length === 0 ? (
        <div className="notice-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
          <span>No reels archived yet. Upload a local clip to start your chronological ledger.</span>
          <button type="button" className="btn btn-crimson" onClick={onOpenUpload}>
            Upload Clip
          </button>
        </div>
      ) : (
        groupedByYear.map(([year, items]) => (
          <div key={year} className="timeline-year-group">
            <div className="timeline-year-anchor">
              <div className="timeline-year-num tabular">{year}</div>
              <span className="timeline-year-count">
                {String(items.length).padStart(2, '0')} REEL{items.length === 1 ? '' : 'S'}
              </span>
            </div>

            <div className="timeline-entries">
              {items.map((video) => (
                <article key={video.id} className="timeline-row">
                  <div className="timeline-date">{formatArchivalDate(video.addedAt)}</div>

                  <button
                    type="button"
                    className="timeline-thumb"
                    onClick={() => onPlay(video)}
                    aria-label={`Play ${video.title}`}
                  >
                    {video.posterUrl ? (
                      <img src={resolveAssetUrl(video.posterUrl)} alt={video.title} loading="lazy" />
                    ) : (
                      <video
                        src={`${resolveAssetUrl(video.videoUrl)}#t=0.5`}
                        muted
                        playsInline
                        preload="metadata"
                      />
                    )}
                  </button>

                  <div className="timeline-info">
                    <div
                      className="mono"
                      style={{
                        fontSize: '0.68rem',
                        color: 'var(--ink-muted)',
                        letterSpacing: '0.12em',
                        textTransform: 'uppercase',
                        marginBottom: 4,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <span className={`status-dot ${video.syncStatus}`} />
                      <span>{video.category}</span>
                      <span>·</span>
                      <span>{video.studio}</span>
                      {video.jpTitle && (
                        <>
                          <span>·</span>
                          <span className="jp">{video.jpTitle}</span>
                        </>
                      )}
                    </div>
                    <h3>{video.title}</h3>
                    <p className="mono" style={{ fontSize: '0.72rem', marginTop: 4 }}>
                      {video.relativePath} · {formatDuration(video.durationSec)} ·{' '}
                      {formatBytes(video.sizeBytes)}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-subtle"
                    onClick={() => onPlay(video)}
                  >
                    <Play size={13} fill="currentColor" />
                    <span>Screen</span>
                  </button>
                </article>
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
};
