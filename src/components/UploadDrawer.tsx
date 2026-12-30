import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, Film, CheckCircle2, AlertTriangle, FolderOpen } from 'lucide-react';
import { VaultVideo } from '../types';
import { CATEGORIES, formatBytes, formatDuration } from '../utils/format';

interface UploadDrawerProps {
  initialFile: File | null;
  hostedMode?: boolean;
  onClose: () => void;
  onUploaded: (video: VaultVideo, copiedTo: string) => void;
}

export const UploadDrawer: React.FC<UploadDrawerProps> = ({
  initialFile,
  hostedMode = false,
  onClose,
  onUploaded,
}) => {
  const [file, setFile] = useState<File | null>(initialFile);
  const [dragActive, setDragActive] = useState(false);

  const [title, setTitle] = useState('');
  const [jpTitle, setJpTitle] = useState('収録映像');
  const [category, setCategory] = useState('Sakuga');
  const [studio, setStudio] = useState('BatCave Local');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [notes, setNotes] = useState('');
  const [featured, setFeatured] = useState(false);

  const [durationSec, setDurationSec] = useState(0);
  const [dimensions, setDimensions] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [captureTime, setCaptureTime] = useState(0);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoObjectUrlRef = useRef<string | null>(null);
  const submittingRef = useRef(false);

  const selectFile = (chosen: File | null) => {
    setError(null);
    setPosterBlob(null);
    setPosterPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setDurationSec(0);
    setDimensions({ w: 0, h: 0 });

    if (!chosen) {
      setFile(null);
      return;
    }

    setFile(chosen);
    const stem = chosen.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().toUpperCase();
    setTitle(stem || 'UNTITLED REEL');
  };

  useEffect(() => {
    if (initialFile) {
      selectFile(initialFile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  // Load selected local file into hidden <video> to extract duration, resolution, and a 16:9 poster frame
  useEffect(() => {
    if (!file) return;

    const url = URL.createObjectURL(file);
    videoObjectUrlRef.current = url;
    const vid = hiddenVideoRef.current;
    if (!vid) return;

    vid.src = url;
    vid.load();

    const handleLoadedMetadata = () => {
      const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
      setDurationSec(dur);
      setDimensions({ w: vid.videoWidth || 0, h: vid.videoHeight || 0 });
      const targetTime = dur > 0 ? Math.min(1.5, dur * 0.2) : 0;
      setCaptureTime(targetTime);
      try {
        vid.currentTime = targetTime;
      } catch {
        // ignore seek restrictions
      }
    };

    const handleSeeked = () => {
      if (!vid.videoWidth || !vid.videoHeight) return;
      const canvas = document.createElement('canvas');
      const targetW = 1280;
      const targetH = 720;
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Center-crop cover into crisp 16:9 widescreen still
      const srcAspect = vid.videoWidth / vid.videoHeight;
      const dstAspect = targetW / targetH;
      let sx = 0;
      let sy = 0;
      let sw = vid.videoWidth;
      let sh = vid.videoHeight;
      if (srcAspect > dstAspect) {
        sw = vid.videoHeight * dstAspect;
        sx = (vid.videoWidth - sw) / 2;
      } else {
        sh = vid.videoWidth / dstAspect;
        sy = (vid.videoHeight - sh) / 2;
      }

      ctx.fillStyle = '#08090B';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, targetW, targetH);

      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          setPosterBlob(blob);
          setPosterPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
        },
        'image/jpeg',
        0.86
      );
    };

    vid.addEventListener('loadedmetadata', handleLoadedMetadata);
    vid.addEventListener('seeked', handleSeeked);

    return () => {
      vid.removeEventListener('loadedmetadata', handleLoadedMetadata);
      vid.removeEventListener('seeked', handleSeeked);
      URL.revokeObjectURL(url);
      videoObjectUrlRef.current = null;
    };
  }, [file]);

  const handleScrubFrame = (time: number) => {
    setCaptureTime(time);
    const vid = hiddenVideoRef.current;
    if (vid && Number.isFinite(time)) {
      try {
        vid.currentTime = time;
      } catch {
        // ignore
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!file) {
      setError('Choose a local video file first.');
      return;
    }

    if (hostedMode) {
      // Static GitHub Pages mode: create an instant local-session theater entry using object URLs
      const sessionVideoUrl = URL.createObjectURL(file);
      const sessionPosterUrl = posterBlob ? URL.createObjectURL(posterBlob) : null;
      const previewVideo: VaultVideo = {
        id: `session-${Date.now().toString(36)}`,
        title: title.trim() || file.name,
        jpTitle: jpTitle.trim() || 'プレビュー映像',
        category,
        studio: studio.trim() || 'Browser Session',
        year: Number(year) || new Date().getFullYear(),
        notes: notes.trim() || 'Loaded in browser preview mode. Run BatCave locally (npm start) to copy into public/vault/videos/ and sync to GitHub.',
        filename: file.name,
        relativePath: `session-preview/${file.name}`,
        videoUrl: sessionVideoUrl,
        posterFilename: null,
        posterUrl: sessionPosterUrl,
        sizeBytes: file.size,
        durationSec,
        width: dimensions.w,
        height: dimensions.h,
        featured,
        addedAt: new Date().toISOString(),
        syncStatus: 'local',
      };
      submittingRef.current = false;
      onUploaded(previewVideo, 'browser session preview');
      return;
    }

    submittingRef.current = true;
    setUploading(true);
    setProgress(0);
    setError(null);

    const form = new FormData();
    form.append('video', file, file.name);
    if (posterBlob) {
      const posterName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
      form.append('poster', posterBlob, posterName);
    }
    form.append('title', title.trim() || file.name);
    form.append('jpTitle', jpTitle.trim());
    form.append('category', category);
    form.append('studio', studio.trim() || 'BatCave Local');
    form.append('year', year);
    form.append('notes', notes.trim());
    form.append('durationSec', String(durationSec));
    form.append('width', String(dimensions.w));
    form.append('height', String(dimensions.h));
    form.append('featured', String(featured));

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/videos/upload');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      submittingRef.current = false;
      setUploading(false);
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.video) {
          onUploaded(data.video, data.relativePath || data.copiedTo);
        } else {
          setError(data.error || 'Upload failed.');
        }
      } catch {
        setError('Invalid response from local BatCave server.');
      }
    };

    xhr.onerror = () => {
      submittingRef.current = false;
      setUploading(false);
      setError('Could not reach the local BatCave server on port 4180.');
    };

    xhr.send(form);
  };

  return (
    <div
      className="overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Upload local video to BatCave vault"
      onClick={(e) => {
        if (e.target === e.currentTarget && !uploading) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <div className="drawer-title-group">
            <span className="section-eyebrow-jp" style={{ marginBottom: 0 }}>
              映像登録 // LOCAL FOLDER COPY
            </span>
            <h2>Ingest Local Video</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={uploading}
            aria-label="Close upload drawer"
          >
            <X size={18} />
          </button>
        </div>

        <form className="drawer-body" onSubmit={handleSubmit}>
          {/* Hidden video used solely for client-side frame extraction */}
          <video ref={hiddenVideoRef} muted playsInline preload="auto" style={{ display: 'none' }} />

          <div
            className={`dropzone ${dragActive ? 'active' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) selectFile(dropped);
            }}
          >
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-matroska,.mp4,.webm,.mov,.m4v,.ogv,.mkv"
              onChange={(e) => selectFile(e.target.files?.[0] || null)}
              disabled={uploading}
            />
            <Film size={24} style={{ color: 'var(--accent)', marginBottom: 8 }} />
            <div style={{ fontWeight: 600, fontSize: '0.88rem', letterSpacing: '0.04em' }}>
              {file ? file.name : 'DROP LOCAL VIDEO OR CLICK TO BROWSE'}
            </div>
            <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
              {file
                ? `${formatBytes(file.size)} · ${formatDuration(durationSec)}${
                    dimensions.w ? ` · ${dimensions.w}×${dimensions.h}` : ''
                  }`
                : 'COPIED DIRECTLY TO batcave/public/vault/videos/ · UNLIMITED SIZE'}
            </div>
          </div>

          <div className="notice-box" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FolderOpen size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span className="mono" style={{ fontSize: '0.72rem' }}>
              {hostedMode ? (
                <>
                  Hosted preview mode: plays locally in your browser. Run <strong>npm start</strong> locally
                  to copy into <strong>public/vault/videos/</strong> &amp; sync to GitHub.
                </>
              ) : (
                <>
                  Target internal folder: <strong>public/vault/videos/</strong> (Git LFS enabled)
                </>
              )}
            </span>
          </div>

          {error && (
            <div className="notice-box error" style={{ display: 'flex', gap: 10 }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          {posterPreviewUrl && (
            <div className="poster-preview-box">
              <div
                className="mono"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.68rem',
                  color: 'var(--ink-secondary)',
                }}
              >
                <span>AUTO-CAPTURED 16:9 KEYFRAME POSTER</span>
                <span>FRAME @ {formatDuration(captureTime)}</span>
              </div>
              <img className="poster-preview-frame" src={posterPreviewUrl} alt="Extracted video poster" />
              {durationSec > 0.5 && (
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.1, durationSec - 0.1)}
                  step={0.1}
                  value={captureTime}
                  onChange={(e) => handleScrubFrame(Number(e.target.value))}
                  aria-label="Pick poster frame timestamp"
                  style={{ width: '100%', accentColor: '#E01E2F' }}
                />
              )}
            </div>
          )}

          <div className="field-grid">
            <div className="field full">
              <label htmlFor="up-title">Clip Title</label>
              <input
                id="up-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. AKIRA HIGHWAY CHASE CUT"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="up-jp">Japanese Label</label>
              <input
                id="up-jp"
                value={jpTitle}
                onChange={(e) => setJpTitle(e.target.value)}
                placeholder="作画クリップ"
              />
            </div>

            <div className="field">
              <label htmlFor="up-cat">Category</label>
              <select id="up-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="up-studio">Studio / Creator</label>
              <input
                id="up-studio"
                value={studio}
                onChange={(e) => setStudio(e.target.value)}
                placeholder="Studio Khara / Science SARU"
              />
            </div>

            <div className="field">
              <label htmlFor="up-year">Release Year</label>
              <input
                id="up-year"
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </div>

            <div className="field full">
              <label htmlFor="up-notes">Archival Notes (Optional)</label>
              <textarea
                id="up-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Key animator credit, episode reference, or source cut notes..."
              />
            </div>
          </div>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              fontSize: '0.8rem',
              color: 'var(--ink-secondary)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              style={{ accentColor: '#E01E2F' }}
            />
            <span>Pin as featured screening reel on the hero stage</span>
          </label>

          {uploading && (
            <div>
              <div
                className="mono"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.72rem',
                  marginBottom: 6,
                }}
              >
                <span>COPYING TO INTERNAL VAULT FOLDER...</span>
                <span>{progress}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <div className="drawer-footer" style={{ margin: 'auto -24px -24px' }}>
            <button type="button" className="btn btn-subtle" onClick={onClose} disabled={uploading}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-crimson"
              disabled={!file || uploading}
            >
              {uploading ? <CheckCircle2 size={14} /> : <Upload size={14} />}
              <span>
                {uploading
                  ? `Copying ${progress}%`
                  : hostedMode
                    ? 'Load Into Screening Vault'
                    : 'Copy To Vault Folder'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
