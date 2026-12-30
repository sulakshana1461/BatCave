import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { ActiveTab, SyncStatus, VaultVideo } from './types';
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

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('vault');
  const [videos, setVideos] = useState<VaultVideo[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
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

  const fetchVaultData = useCallback(async () => {
    try {
      const [videosRes, syncRes] = await Promise.all([
        fetch('/api/videos'),
        fetch('/api/sync/status'),
      ]);
      if (videosRes.ok) {
        const vData = await videosRes.json();
        setVideos(Array.isArray(vData.videos) ? vData.videos : []);
      }
      if (syncRes.ok) {
        const sData = await syncRes.json();
        setSyncStatus(sData);
      }
    } catch {
      showToast('Local BatCave API server is unreachable.', false);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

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
            <span>BATCAVE // 秘密基地・映像保管庫 — LOCAL ANIME SCREENING ARCHIVE</span>
            <span>INTERNAL MEDIA PATH: public/vault/videos/</span>
          </div>
        </footer>
      </div>

      {screeningVideo && (
        <ScreeningModal
          video={screeningVideo}
          onClose={() => setScreeningVideo(null)}
          onUpdated={(updated) => {
            setScreeningVideo(updated);
            fetchVaultData();
          }}
          onDelete={handleDelete}
        />
      )}

      {uploadOpen && (
        <UploadDrawer
          initialFile={droppedFile}
          onClose={() => {
            setUploadOpen(false);
            setDroppedFile(null);
          }}
          onUploaded={async (video, copiedTo) => {
            setUploadOpen(false);
            setDroppedFile(null);
            await fetchVaultData();
            showToast(`Copied "${video.title}" → ${copiedTo}`, true);
          }}
        />
      )}

      {syncOpen && (
        <SyncDrawer
          syncStatus={syncStatus}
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
