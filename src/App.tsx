import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { ActiveTab, CommitRecord, SyncStatus, VaultVideo } from './types';
import {
  GITHUB_OWNER,
  GITHUB_REPO,
  GITHUB_WEB_URL,
  resolveAssetUrl,
  resolveGitHubMediaUrl,
} from './utils/format';
import { Header } from './components/Header';
import { HeroStage } from './components/HeroStage';
import { FilterBar, SortMode, SyncFilter } from './components/FilterBar';
import { VideoGrid } from './components/VideoGrid';
import { TimelineView } from './components/TimelineView';
import { SyncLogView } from './components/SyncLogView';
import { ScreeningModal } from './components/ScreeningModal';
import { UploadDrawer } from './components/UploadDrawer';
import { SyncDrawer } from './components/SyncDrawer';

interface ToastState {
  message: string;
  ok: boolean;
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return res.ok && ct.toLowerCase().includes('application/json');
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('vault');
  const [videos, setVideos] = useState<VaultVideo[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [hostedMode, setHostedMode] = useState(false);
  const [loading, setLoading] = useState(true);

  // Filters
  const [category, setCategory] = useState<string>('All');
  const [syncFilter, setSyncFilter] = useState<SyncFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [columns, setColumns] = useState<2 | 3>(2);

  // Modals & Drawers
  const [screeningVideo, setScreeningVideo] = useState<VaultVideo | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, ok = true) => {
    setToast({ message, ok });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const loadHostedFallback = useCallback(async () => {
    setHostedMode(true);

    // 1. Read static synced catalog.json deployed alongside GitHub Pages
    let staticVideos: VaultVideo[] = [];
    try {
      const catRes = await fetch(resolveAssetUrl('vault/catalog.json'), { cache: 'no-cache' });
      if (catRes.ok) {
        const catData = await catRes.json();
        if (Array.isArray(catData.videos)) {
          staticVideos = catData.videos.map((v: VaultVideo) => {
            const rel = v.relativePath || `public/vault/videos/${v.filename}`;
            return {
              ...v,
              videoUrl: resolveGitHubMediaUrl(rel),
              syncStatus: 'synced',
            };
          });
        }
      }
    } catch {
      // empty catalog fallback
    }

    setVideos((prev) => {
      const sessionPreviews = prev.filter((v) => v.id.startsWith('session-'));
      return [...sessionPreviews, ...staticVideos];
    });

    const totalDiskBytes = staticVideos.reduce((acc, v) => acc + (v.sizeBytes || 0), 0);

    // 2. Fetch live recent commits directly from GitHub public REST API
    let recentCommits: CommitRecord[] = [];
    try {
      const ghRes = await fetch(
        `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/commits?per_page=15`
      );
      if (ghRes.ok) {
        const rawCommits = await ghRes.json();
        if (Array.isArray(rawCommits)) {
          recentCommits = rawCommits.map((item: {
            sha: string;
            commit?: {
              message?: string;
              author?: { name?: string; date?: string };
            };
          }) => ({
            hash: item.sha,
            shortHash: item.sha.slice(0, 7),
            subject: (item.commit?.message || '').split('\n')[0],
            author: item.commit?.author?.name || GITHUB_OWNER,
            date: item.commit?.author?.date || '',
            summary: '',
          }));
        }
      }
    } catch {
      // rate limit or offline — keep clean fallback
    }

    setSyncStatus({
      isGitRepo: true,
      repoUrl: `${GITHUB_WEB_URL}.git`,
      webUrl: GITHUB_WEB_URL,
      branch: 'main',
      hasUpstream: true,
      unpushedCommits: 0,
      pendingFiles: [],
      oversizedFiles: [],
      recentCommits,
      hasSavedToken: false,
      lastSyncAt: recentCommits[0]?.date || null,
      vaultDiskBytes: totalDiskBytes,
      internalFolder: 'public/vault/videos',
      absoluteVaultPath: 'GitHub Pages · public/vault/videos',
    });
  }, []);

  const fetchVaultData = useCallback(async () => {
    try {
      const [videosRes, syncRes] = await Promise.all([
        fetch('/api/videos'),
        fetch('/api/sync/status'),
      ]);

      if (isJsonResponse(videosRes) && isJsonResponse(syncRes)) {
        setHostedMode(false);
        const [vData, sData] = await Promise.all([videosRes.json(), syncRes.json()]);
        setVideos(Array.isArray(vData.videos) ? vData.videos : []);
        setSyncStatus(sData);
        return;
      }

      // Running on static host (GitHub Pages) where Express /api is not mounted
      await loadHostedFallback();
    } catch {
      await loadHostedFallback();
    } finally {
      setLoading(false);
    }
  }, [loadHostedFallback]);

  useEffect(() => {
    fetchVaultData();
  }, [fetchVaultData]);

  const featuredVideo = useMemo(() => {
    if (videos.length === 0) return null;
    return videos.find((v) => v.featured) || videos[0];
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = videos.filter((v) => {
      if (category !== 'All' && v.category.toLowerCase() !== category.toLowerCase()) {
        return false;
      }
      if (syncFilter === 'synced' && v.syncStatus !== 'synced') return false;
      if (syncFilter === 'unsynced' && v.syncStatus === 'synced') return false;
      if (q) {
        const hay = `${v.title} ${v.jpTitle} ${v.studio} ${v.category} ${v.notes} ${v.filename}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortMode === 'title') return a.title.localeCompare(b.title);
      if (sortMode === 'size') return b.sizeBytes - a.sizeBytes;
      if (sortMode === 'duration') return b.durationSec - a.durationSec;
      return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
    });
    return list;
  }, [videos, category, syncFilter, searchQuery, sortMode]);

  const handleFeature = async (video: VaultVideo) => {
    if (hostedMode) {
      setVideos((prev) => prev.map((v) => ({ ...v, featured: v.id === video.id })));
      showToast(`Pinned "${video.title}" to the screening hero for this session.`);
      return;
    }

    const res = await fetch(`/api/videos/${encodeURIComponent(video.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ featured: true }),
    });
    if (res.ok) {
      await fetchVaultData();
      showToast(`Pinned "${video.title}" to the screening hero.`);
    }
  };

  const handleDelete = async (video: VaultVideo) => {
    if (hostedMode || video.id.startsWith('session-')) {
      setVideos((prev) => prev.filter((v) => v.id !== video.id));
      if (screeningVideo?.id === video.id) setScreeningVideo(null);
      showToast(`Removed "${video.title}" from browser session preview.`);
      return;
    }

    const res = await fetch(`/api/videos/${encodeURIComponent(video.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      if (screeningVideo?.id === video.id) setScreeningVideo(null);
      await fetchVaultData();
      showToast(`Removed "${video.title}" from public/vault/videos/.`);
    } else {
      showToast('Failed to delete video from vault.', false);
    }
  };

  const handleOpenUploadWithFile = (file: File) => {
    setDroppedFile(file);
    setUploadOpen(true);
  };

  return (
    <>
      <div className="vault-atmosphere" aria-hidden="true" />
      <div className="vault-grain" aria-hidden="true" />

      <div className="app-shell">
        <Header
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onOpenUpload={() => {
            setDroppedFile(null);
            setUploadOpen(true);
          }}
          onOpenSync={() => setSyncOpen(true)}
          syncStatus={syncStatus}
          isSyncing={false}
          hostedMode={hostedMode}
        />

        <main className="vault-main">
          {activeTab === 'vault' && (
            <>
              <HeroStage
                featuredVideo={featuredVideo}
                totalClips={videos.length}
                syncStatus={syncStatus}
                onPlayVideo={(v) => setScreeningVideo(v)}
                onOpenUpload={() => {
                  setDroppedFile(null);
                  setUploadOpen(true);
                }}
                onOpenSync={() => setSyncOpen(true)}
              />

              <FilterBar
                totalCount={videos.length}
                visibleCount={filteredVideos.length}
                category={category}
                onCategoryChange={setCategory}
                syncFilter={syncFilter}
                onSyncFilterChange={setSyncFilter}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                sortMode={sortMode}
                onSortChange={setSortMode}
                columns={columns}
                onColumnsChange={setColumns}
                syncStatus={syncStatus}
              />

              {loading ? (
                <div className="container" style={{ paddingTop: 48 }}>
                  <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                    INITIALIZING BATCAVE VAULT INDEX...
                  </div>
                </div>
              ) : (
                <VideoGrid
                  videos={filteredVideos}
                  hasAnyVideos={videos.length > 0}
                  columns={columns}
                  hostedMode={hostedMode}
                  onPlay={(v) => setScreeningVideo(v)}
                  onFeature={handleFeature}
                  onDelete={handleDelete}
                  onDropFile={handleOpenUploadWithFile}
                  onOpenUpload={() => {
                    setDroppedFile(null);
                    setUploadOpen(true);
                  }}
                  onResetFilters={() => {
                    setCategory('All');
                    setSyncFilter('all');
                    setSearchQuery('');
                  }}
                />
              )}
            </>
          )}

          {activeTab === 'timeline' && (
            <TimelineView
              videos={videos}
              onPlay={(v) => setScreeningVideo(v)}
              onOpenUpload={() => {
                setDroppedFile(null);
                setUploadOpen(true);
              }}
            />
          )}

          {activeTab === 'synclog' && (
            <SyncLogView
              syncStatus={syncStatus}
              videos={videos}
              onOpenSync={() => setSyncOpen(true)}
              onRefresh={fetchVaultData}
            />
          )}
        </main>

        <footer className="site-footer">
          <div className="container footer-inner">
            <span>BATCAVE // 秘密基地・映像保管庫 — {hostedMode ? 'HOSTED ON GITHUB PAGES' : 'LOCAL ANIME SCREENING ARCHIVE'}</span>
            <span>INTERNAL MEDIA PATH: public/vault/videos/</span>
          </div>
        </footer>
      </div>

      {screeningVideo && (
        <ScreeningModal
          video={screeningVideo}
          hostedMode={hostedMode}
          onClose={() => setScreeningVideo(null)}
          onUpdated={(updated) => {
            setScreeningVideo(updated);
            if (!hostedMode) fetchVaultData();
          }}
          onDelete={handleDelete}
        />
      )}

      {uploadOpen && (
        <UploadDrawer
          initialFile={droppedFile}
          hostedMode={hostedMode}
          onClose={() => {
            setUploadOpen(false);
            setDroppedFile(null);
          }}
          onUploaded={async (video, copiedTo) => {
            setUploadOpen(false);
            setDroppedFile(null);
            if (hostedMode) {
              setVideos((prev) => {
                const cleared = video.featured ? prev.map((v) => ({ ...v, featured: false })) : prev;
                return [video, ...cleared];
              });
              showToast(`Loaded "${video.title}" in browser preview mode.`, true);
            } else {
              await fetchVaultData();
              showToast(`Copied "${video.title}" → ${copiedTo}`, true);
            }
          }}
        />
      )}

      {syncOpen && (
        <SyncDrawer
          syncStatus={syncStatus}
          hostedMode={hostedMode}
          onClose={() => setSyncOpen(false)}
          onSynced={async (nextStatus) => {
            setSyncStatus(nextStatus);
            await fetchVaultData();
          }}
          onToast={showToast}
        />
      )}

      {toast && (
        <div className={`toast-banner ${toast.ok ? 'ok' : ''}`} role="status">
          {toast.ok ? (
            <CheckCircle2 size={16} style={{ color: 'var(--sync-ok)', flexShrink: 0 }} />
          ) : (
            <AlertCircle size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
