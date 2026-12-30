import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import crypto from 'node:crypto';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const VAULT_DIR = path.join(PUBLIC_DIR, 'vault');
const VIDEOS_DIR = path.join(VAULT_DIR, 'videos');
const POSTERS_DIR = path.join(VAULT_DIR, 'posters');
const CATALOG_PATH = path.join(VAULT_DIR, 'catalog.json');
const LOCAL_SYNC_CONFIG_PATH = path.join(ROOT_DIR, '.batcave-sync.local.json');

const PORT = Number(process.env.PORT || 4180);

const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.mkv']);
const MIME_BY_EXT = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.ogv': 'video/ogg',
  '.mkv': 'video/x-matroska',
};

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const inFlightUploads = new Set();

async function ensureVaultDirectories() {
  await fs.mkdir(VIDEOS_DIR, { recursive: true });
  await fs.mkdir(POSTERS_DIR, { recursive: true });
  try {
    await fs.access(CATALOG_PATH);
  } catch {
    const initialCatalog = {
      vaultName: 'BatCave',
      jpName: '秘密基地・映像保管庫',
      updatedAt: new Date().toISOString(),
      videos: [],
    };
    await fs.writeFile(CATALOG_PATH, JSON.stringify(initialCatalog, null, 2) + '\n', 'utf8');
  }
}

function slugify(input) {
  return String(input || 'clip')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'clip';
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

async function readCatalog() {
  await ensureVaultDirectories();
  const raw = await fs.readFile(CATALOG_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed.videos)) parsed.videos = [];
  return parsed;
}

async function writeCatalog(catalog) {
  catalog.updatedAt = new Date().toISOString();
  await fs.writeFile(CATALOG_PATH, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
}

/**
 * Mirrors vault catalog.json and lightweight posters/ into docs/vault/
 * so GitHub Pages (serving main /docs) updates automatically on every Sync GitHub push.
 */
async function mirrorVaultMetadataToDocs() {
  if (!fsSync.existsSync(DOCS_DIR)) return;
  const docsVaultDir = path.join(DOCS_DIR, 'vault');
  const docsPostersDir = path.join(docsVaultDir, 'posters');
  await fs.mkdir(docsPostersDir, { recursive: true });
  await fs.copyFile(CATALOG_PATH, path.join(docsVaultDir, 'catalog.json'));

  const srcPosters = new Set(
    (await fs.readdir(POSTERS_DIR).catch(() => [])).filter((f) => f !== '.gitkeep')
  );
  const existingDocsPosters = await fs.readdir(docsPostersDir).catch(() => []);
  for (const oldFile of existingDocsPosters) {
    if (oldFile !== '.gitkeep' && !srcPosters.has(oldFile)) {
      await fs.unlink(path.join(docsPostersDir, oldFile)).catch(() => {});
    }
  }
  for (const file of srcPosters) {
    await fs.copyFile(path.join(POSTERS_DIR, file), path.join(docsPostersDir, file));
  }
}

async function readLocalSyncConfig() {
  try {
    const raw = await fs.readFile(LOCAL_SYNC_CONFIG_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { token: '' };
  }
}

async function writeLocalSyncConfig(config) {
  await fs.writeFile(LOCAL_SYNC_CONFIG_PATH, JSON.stringify(config, null, 2) + '\n', 'utf8');
}

async function runGit(args, extraArgsPrefix = [], options = {}) {
  const fullArgs = [...extraArgsPrefix, ...args];
  const preserveLeading = Boolean(options.preserveLeadingWhitespace);
  try {
    const { stdout, stderr } = await execFileAsync('git', fullArgs, {
      cwd: ROOT_DIR,
      maxBuffer: 50 * 1024 * 1024,
      windowsHide: true,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
      },
    });
    return {
      ok: true,
      stdout: preserveLeading ? stdout.replace(/[\r\n]+$/, '') : stdout.trim(),
      stderr: stderr.trim(),
    };
  } catch (err) {
    return {
      ok: false,
      code: err.code,
      stdout: preserveLeading
        ? String(err.stdout || '').replace(/[\r\n]+$/, '')
        : String(err.stdout || '').trim(),
      stderr: String(err.stderr || err.message || '').trim(),
    };
  }
}

function remoteToWebUrl(remoteUrl) {
  if (!remoteUrl) return '';
  let clean = remoteUrl.trim();
  // Strip embedded credentials if any exist in remote URL
  clean = clean.replace(/^(https?:\/\/)([^@/]+@)/i, '$1');
  if (clean.startsWith('git@github.com:')) {
    clean = 'https://github.com/' + clean.slice('git@github.com:'.length);
  }
  clean = clean.replace(/\.git$/i, '');
  return clean;
}

function sanitizeRemoteUrl(remoteUrl) {
  if (!remoteUrl) return '';
  return remoteUrl.trim().replace(/^(https?:\/\/)([^@/]+@)/i, '$1');
}

async function getVaultDiskBytes() {
  let total = 0;
  async function walk(dir) {
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile() && entry.name !== '.gitkeep') {
        try {
          const stat = await fs.stat(full);
          total += stat.size;
        } catch {
          // ignore race
        }
      }
    }
  }
  await walk(VAULT_DIR);
  return total;
}

async function getGitFileSyncMap() {
  const statusMap = new Map();
  const isRepo = await runGit(['rev-parse', '--is-inside-work-tree']);
  if (!isRepo.ok || isRepo.stdout !== 'true') {
    return { isRepo: false, hasUpstream: false, statusMap };
  }

  const upstreamCheck = await runGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  const hasUpstream = upstreamCheck.ok && Boolean(upstreamCheck.stdout);

  // Unpushed committed files
  if (hasUpstream) {
    const unpushed = await runGit(['diff', '--name-only', '@{u}..HEAD', '--', 'public/vault']);
    if (unpushed.ok && unpushed.stdout) {
      for (const line of unpushed.stdout.split(/\r?\n/).filter(Boolean)) {
        statusMap.set(line.trim(), 'pending_push');
      }
    }
  } else {
    // No upstream configured yet -> any tracked file in vault is pending_push
    const tracked = await runGit(['ls-files', 'public/vault']);
    if (tracked.ok && tracked.stdout) {
      for (const line of tracked.stdout.split(/\r?\n/).filter(Boolean)) {
        statusMap.set(line.trim(), 'pending_push');
      }
    }
  }

  // Working tree uncommitted changes override
  const porcelain = await runGit(['status', '--porcelain=v1', '-uall', '--', 'public/vault'], [], {
    preserveLeadingWhitespace: true,
  });
  if (porcelain.ok && porcelain.stdout) {
    for (const line of porcelain.stdout.split(/\r?\n/).filter((l) => l.length >= 4)) {
      const code = line.slice(0, 2);
      let filePath = line.slice(3).trim();
      if (filePath.startsWith('"') && filePath.endsWith('"')) {
        filePath = filePath.slice(1, -1);
      }
      if (filePath.includes(' -> ')) {
        filePath = filePath.split(' -> ').pop().trim();
      }
      statusMap.set(filePath, code === '??' ? 'local' : 'modified');
    }
  }

  return { isRepo: true, hasUpstream, statusMap };
}

async function reconcileCatalogWithDisk() {
  const catalog = await readCatalog();
  const entries = await fs.readdir(VIDEOS_DIR, { withFileTypes: true });
  const diskVideoFiles = entries
    .filter((e) => e.isFile() && VIDEO_EXTENSIONS.has(path.extname(e.name).toLowerCase()))
    .map((e) => e.name);

  const diskSet = new Set(diskVideoFiles);
  let dirty = false;

  // Keep only entries whose file still exists on disk
  const kept = [];
  for (const item of catalog.videos) {
    if (item.filename && diskSet.has(item.filename)) {
      // Refresh exact file size from disk
      try {
        const stat = await fs.stat(path.join(VIDEOS_DIR, item.filename));
        if (stat.size !== item.sizeBytes) {
          item.sizeBytes = stat.size;
          dirty = true;
        }
      } catch {
        // ignore
      }
      kept.push(item);
    } else {
      dirty = true;
    }
  }

  const knownFilenames = new Set(kept.map((v) => v.filename));

  // Auto-discover any local video files copied directly into public/vault/videos/
  for (const filename of diskVideoFiles) {
    if (!knownFilenames.has(filename) && !inFlightUploads.has(filename)) {
      const fullPath = path.join(VIDEOS_DIR, filename);
      const stat = await fs.stat(fullPath);
      const base = path.basename(filename, path.extname(filename));
      const prettyTitle = base
        .replace(/^\d{10,}-/, '')
        .replace(/[-_]+/g, ' ')
        .trim()
        .toUpperCase() || filename;

      kept.unshift({
        id: 'vid-' + crypto.randomBytes(4).toString('hex'),
        title: prettyTitle,
        jpTitle: 'ローカル収録映像',
        category: 'Archive',
        studio: 'Local Vault',
        year: new Date(stat.mtimeMs).getFullYear(),
        notes: 'Discovered directly in internal vault folder.',
        filename,
        relativePath: `public/vault/videos/${filename}`,
        videoUrl: `/vault/videos/${encodeURIComponent(filename)}`,
        posterFilename: null,
        posterUrl: null,
        sizeBytes: stat.size,
        durationSec: 0,
        width: 0,
        height: 0,
        featured: kept.length === 0,
        addedAt: new Date(stat.birthtimeMs || stat.mtimeMs).toISOString(),
      });
      dirty = true;
    }
  }

  catalog.videos = kept;
  if (dirty) {
    await writeCatalog(catalog);
  }
  return catalog;
}

async function buildSyncStatus() {
  const isRepoRes = await runGit(['rev-parse', '--is-inside-work-tree']);
  const isGitRepo = isRepoRes.ok && isRepoRes.stdout === 'true';
  const localCfg = await readLocalSyncConfig();
  const vaultDiskBytes = await getVaultDiskBytes();

  if (!isGitRepo) {
    return {
      isGitRepo: false,
      repoUrl: '',
      webUrl: '',
      branch: 'main',
      hasUpstream: false,
      unpushedCommits: 0,
      pendingFiles: [],
      oversizedFiles: [],
      recentCommits: [],
      hasSavedToken: Boolean(localCfg.token),
      lastSyncAt: null,
      vaultDiskBytes,
      internalFolder: toPosix(path.relative(ROOT_DIR, VIDEOS_DIR)),
      absoluteVaultPath: VIDEOS_DIR,
    };
  }

  const [branchRes, remoteRes, upstreamRes, statusRes, logRes] = await Promise.all([
    runGit(['branch', '--show-current']),
    runGit(['remote', 'get-url', 'origin']),
    runGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']),
    runGit(['status', '--porcelain=v1', '-uall'], [], { preserveLeadingWhitespace: true }),
    runGit(['log', '-n', '15', '--pretty=format:%H%x1f%h%x1f%s%x1f%an%x1f%aI', '--shortstat']),
  ]);

  const branch = branchRes.ok && branchRes.stdout ? branchRes.stdout : 'main';
  const rawRemote = remoteRes.ok ? remoteRes.stdout : '';
  const repoUrl = sanitizeRemoteUrl(rawRemote);
  const webUrl = remoteToWebUrl(repoUrl);
  const hasUpstream = upstreamRes.ok && Boolean(upstreamRes.stdout);

  let unpushedCommits = 0;
  if (hasUpstream) {
    const revCount = await runGit(['rev-list', '--count', '@{u}..HEAD']);
    if (revCount.ok) {
      unpushedCommits = Number.parseInt(revCount.stdout, 10) || 0;
    }
  } else {
    const headCount = await runGit(['rev-list', '--count', 'HEAD']);
    if (headCount.ok) {
      unpushedCommits = Number.parseInt(headCount.stdout, 10) || 0;
    }
  }

  const pendingFiles = [];
  const oversizedFiles = [];
  if (statusRes.ok && statusRes.stdout) {
    const lines = statusRes.stdout.split(/\r?\n/).filter((l) => l.length >= 4);
    for (const line of lines) {
      const code = line.slice(0, 2).trim() || 'M';
      let rel = line.slice(3).trim();
      if (rel.startsWith('"') && rel.endsWith('"')) {
        rel = rel.slice(1, -1);
      }
      if (rel.includes(' -> ')) {
        rel = rel.split(' -> ').pop().trim();
      }
      let sizeBytes = 0;
      try {
        const stat = await fs.stat(path.join(ROOT_DIR, rel));
        if (stat.isFile()) sizeBytes = stat.size;
      } catch {
        // deleted file
      }
      const isVault = rel.startsWith('public/vault/');
      const entry = { status: code, path: rel, sizeBytes, isVault };
      pendingFiles.push(entry);
    }
  }

  const recentCommits = [];
  if (logRes.ok && logRes.stdout) {
    const lines = logRes.stdout.split(/\r?\n/);
    let current = null;
    for (const line of lines) {
      if (line.includes('\x1f')) {
        const [hash, shortHash, subject, author, date] = line.split('\x1f');
        current = { hash, shortHash, subject, author, date, summary: '' };
        recentCommits.push(current);
      } else if (line.trim() && current) {
        current.summary = line.trim();
      }
    }
  }

  return {
    isGitRepo: true,
    repoUrl,
    webUrl,
    branch,
    hasUpstream,
    unpushedCommits,
    pendingFiles,
    oversizedFiles,
    recentCommits,
    hasSavedToken: Boolean(localCfg.token),
    lastSyncAt: recentCommits[0]?.date || null,
    vaultDiskBytes,
    internalFolder: 'public/vault/videos',
    absoluteVaultPath: VIDEOS_DIR,
  };
}

// Configure Multer disk storage directly into internal vault folders
const uploadStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'poster') {
      cb(null, POSTERS_DIR);
    } else {
      cb(null, VIDEOS_DIR);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const base = slugify(path.basename(file.originalname || 'clip', ext));
    const stamp = Date.now().toString(36);
    if (file.fieldname === 'poster') {
      const safeExt = IMAGE_EXTENSIONS.has(ext) ? ext : '.jpg';
      cb(null, `${stamp}-${base}-poster${safeExt}`);
    } else {
      const safeExt = VIDEO_EXTENSIONS.has(ext) ? ext : '.mp4';
      const generated = `${stamp}-${base}${safeExt}`;
      inFlightUploads.add(generated);
      cb(null, generated);
    }
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: {
    files: 2,
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.fieldname === 'video') {
      if (VIDEO_EXTENSIONS.has(ext) || file.mimetype.startsWith('video/')) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported video format. Use MP4, WebM, MOV, M4V, MKV, or OGV.'));
      }
      return;
    }
    if (file.fieldname === 'poster') {
      if (IMAGE_EXTENSIONS.has(ext) || file.mimetype.startsWith('image/')) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported poster format.'));
      }
      return;
    }
    cb(new Error('Unexpected upload field.'));
  },
});

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', async (_req, res) => {
  await ensureVaultDirectories();
  res.json({
    ok: true,
    name: 'BatCave Local Vault Server',
    videosDir: VIDEOS_DIR,
  });
});

// Range-capable video streaming straight from public/vault/videos/
app.get('/vault/videos/:filename', async (req, res) => {
  try {
    const safeName = path.basename(req.params.filename);
    const fullPath = path.join(VIDEOS_DIR, safeName);
    if (!fullPath.startsWith(VIDEOS_DIR)) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }

    const stat = await fs.stat(fullPath);
    const fileSize = stat.size;
    const ext = path.extname(safeName).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = Number.parseInt(parts[0], 10);
      const end = parts[1] ? Number.parseInt(parts[1], 10) : Math.min(start + 2 * 1024 * 1024 - 1, fileSize - 1);

      if (Number.isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
      });
      fsSync.createReadStream(fullPath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
      });
      fsSync.createReadStream(fullPath).pipe(res);
    }
  } catch {
    res.status(404).json({ error: 'Video not found in local vault.' });
  }
});

// Serve posters and static vault metadata
app.use('/vault/posters', express.static(POSTERS_DIR));
app.use('/art', express.static(path.join(PUBLIC_DIR, 'art')));

// List all videos with live Git sync status per file
app.get('/api/videos', async (_req, res) => {
  try {
    const catalog = await reconcileCatalogWithDisk();
    const gitState = await getGitFileSyncMap();

    const enriched = catalog.videos.map((v) => {
      const rel = v.relativePath || `public/vault/videos/${v.filename}`;
      let syncStatus = 'local';
      if (gitState.isRepo) {
        const mapped = gitState.statusMap.get(rel);
        if (mapped) {
          syncStatus = mapped;
        } else {
          syncStatus = gitState.hasUpstream ? 'synced' : 'pending_push';
        }
      }
      return {
        ...v,
        syncStatus,
      };
    });

    res.json({
      vaultName: catalog.vaultName,
      jpName: catalog.jpName,
      updatedAt: catalog.updatedAt,
      internalFolder: 'public/vault/videos',
      absoluteVaultPath: VIDEOS_DIR,
      videos: enriched,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to read vault catalog.' });
  }
});

// Upload local video -> copies directly into public/vault/videos/ + poster into public/vault/posters/ (unlimited size)
app.post(
  '/api/videos/upload',
  (req, res, next) => {
    req.setTimeout(0);
    res.setTimeout(0);
    upload.fields([
      { name: 'video', maxCount: 1 },
      { name: 'poster', maxCount: 1 },
    ])(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Upload failed.' });
        return;
      }
      next();
    });
  },
  async (req, res) => {
    try {
      const videoFile = req.files?.video?.[0];
      const posterFile = req.files?.poster?.[0];

      if (!videoFile) {
        res.status(400).json({ error: 'No video file provided.' });
        return;
      }

      const catalog = await readCatalog();
      const body = req.body || {};

      // Guard against duplicate entry for the same filename
      catalog.videos = catalog.videos.filter((v) => v.filename !== videoFile.filename);

      const defaultTitle = path
        .basename(videoFile.originalname, path.extname(videoFile.originalname))
        .replace(/[-_]+/g, ' ')
        .trim()
        .toUpperCase();

      const shouldFeature = body.featured === 'true' || catalog.videos.length === 0;
      if (shouldFeature) {
        for (const item of catalog.videos) item.featured = false;
      }

      const newVideo = {
        id: 'vid-' + crypto.randomBytes(4).toString('hex'),
        title: String(body.title || defaultTitle || 'UNTITLED REEL').trim(),
        jpTitle: String(body.jpTitle || '収録映像').trim(),
        category: String(body.category || 'Archive').trim(),
        studio: String(body.studio || 'BatCave Local').trim(),
        year: Number.parseInt(String(body.year || new Date().getFullYear()), 10) || new Date().getFullYear(),
        notes: String(body.notes || '').trim(),
        filename: videoFile.filename,
        relativePath: `public/vault/videos/${videoFile.filename}`,
        videoUrl: `/vault/videos/${encodeURIComponent(videoFile.filename)}`,
        posterFilename: posterFile ? posterFile.filename : null,
        posterUrl: posterFile ? `/vault/posters/${encodeURIComponent(posterFile.filename)}` : null,
        sizeBytes: videoFile.size,
        durationSec: Number.parseFloat(String(body.durationSec || '0')) || 0,
        width: Number.parseInt(String(body.width || '0'), 10) || 0,
        height: Number.parseInt(String(body.height || '0'), 10) || 0,
        featured: shouldFeature,
        addedAt: new Date().toISOString(),
      };

      catalog.videos.unshift(newVideo);
      await writeCatalog(catalog);
      inFlightUploads.delete(videoFile.filename);

      res.status(201).json({
        video: { ...newVideo, syncStatus: 'local' },
        copiedTo: path.join(VIDEOS_DIR, videoFile.filename),
        relativePath: newVideo.relativePath,
      });
    } catch (err) {
      const videoFile = req.files?.video?.[0];
      if (videoFile?.filename) inFlightUploads.delete(videoFile.filename);
      res.status(500).json({ error: err.message || 'Could not save uploaded video.' });
    }
  }
);

// Update video metadata or featured flag
app.patch('/api/videos/:id', async (req, res) => {
  try {
    const catalog = await readCatalog();
    const target = catalog.videos.find((v) => v.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }

    const { title, jpTitle, category, studio, year, notes, featured } = req.body || {};
    if (typeof title === 'string' && title.trim()) target.title = title.trim();
    if (typeof jpTitle === 'string') target.jpTitle = jpTitle.trim();
    if (typeof category === 'string' && category.trim()) target.category = category.trim();
    if (typeof studio === 'string') target.studio = studio.trim();
    if (year !== undefined) {
      const parsedYear = Number.parseInt(String(year), 10);
      if (!Number.isNaN(parsedYear)) target.year = parsedYear;
    }
    if (typeof notes === 'string') target.notes = notes.trim();
    if (featured === true) {
      for (const item of catalog.videos) item.featured = item.id === target.id;
    }

    await writeCatalog(catalog);
    res.json({ video: target });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update video.' });
  }
});

// Delete video from internal vault folder + catalog
app.delete('/api/videos/:id', async (req, res) => {
  try {
    const catalog = await readCatalog();
    const idx = catalog.videos.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }

    const [removed] = catalog.videos.splice(idx, 1);

    if (removed.filename) {
      const videoPath = path.join(VIDEOS_DIR, path.basename(removed.filename));
      await fs.unlink(videoPath).catch(() => {});
    }
    if (removed.posterFilename) {
      const posterPath = path.join(POSTERS_DIR, path.basename(removed.posterFilename));
      await fs.unlink(posterPath).catch(() => {});
    }

    if (removed.featured && catalog.videos.length > 0) {
      catalog.videos[0].featured = true;
    }

    await writeCatalog(catalog);
    res.json({ deleted: removed.id });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to delete video.' });
  }
});

// GitHub Sync Status
app.get('/api/sync/status', async (_req, res) => {
  try {
    const status = await buildSyncStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to inspect Git status.' });
  }
});

// Configure GitHub remote URL / branch / optional local PAT
app.post('/api/sync/config', async (req, res) => {
  try {
    const { repoUrl, branch, token, clearToken } = req.body || {};

    const isRepo = await runGit(['rev-parse', '--is-inside-work-tree']);
    if (!isRepo.ok || isRepo.stdout !== 'true') {
      await runGit(['init', '-b', (branch && String(branch).trim()) || 'main']);
    }

    if (typeof repoUrl === 'string' && repoUrl.trim()) {
      const cleanUrl = sanitizeRemoteUrl(repoUrl.trim());
      const existing = await runGit(['remote', 'get-url', 'origin']);
      if (existing.ok) {
        await runGit(['remote', 'set-url', 'origin', cleanUrl]);
      } else {
        await runGit(['remote', 'add', 'origin', cleanUrl]);
      }
    }

    if (typeof branch === 'string' && branch.trim()) {
      const current = await runGit(['branch', '--show-current']);
      if (current.ok && current.stdout && current.stdout !== branch.trim()) {
        await runGit(['branch', '-M', branch.trim()]);
      }
    }

    if (clearToken) {
      await writeLocalSyncConfig({ token: '' });
    } else if (typeof token === 'string' && token.trim()) {
      await writeLocalSyncConfig({ token: token.trim() });
    }

    const status = await buildSyncStatus();
    res.json({ ok: true, status });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update GitHub sync config.' });
  }
});

function buildAuthPrefix(token, repoUrl) {
  if (!token || !repoUrl || !repoUrl.toLowerCase().startsWith('https://github.com/')) {
    return [];
  }
  const encoded = Buffer.from(`x-access-token:${token}`, 'utf8').toString('base64');
  return ['-c', `http.https://github.com/.extraheader=AUTHORIZATION: basic ${encoded}`];
}

// Pull latest changes from GitHub
app.post('/api/sync/pull', async (_req, res) => {
  const logs = [];
  const pushLog = (step, status, detail) =>
    logs.push({ step, status, detail, timestamp: new Date().toISOString() });

  try {
    const status = await buildSyncStatus();
    if (!status.isGitRepo || !status.repoUrl) {
      res.status(400).json({ ok: false, error: 'GitHub remote is not configured yet.', logs });
      return;
    }

    const localCfg = await readLocalSyncConfig();
    const authPrefix = buildAuthPrefix(localCfg.token, status.repoUrl);

    pushLog('git pull', 'running', `Pulling origin/${status.branch} with rebase...`);
    const pullRes = await runGit(['pull', '--rebase', '--autostash', 'origin', status.branch], authPrefix);

    if (!pullRes.ok) {
      pushLog('git pull', 'error', pullRes.stderr || pullRes.stdout || 'Pull failed.');
      res.status(500).json({
        ok: false,
        error: pullRes.stderr || 'Failed to pull from GitHub.',
        logs,
        status: await buildSyncStatus(),
      });
      return;
    }

    pushLog('git pull', 'done', pullRes.stdout || 'Already up to date.');
    await reconcileCatalogWithDisk();

    res.json({
      ok: true,
      logs,
      status: await buildSyncStatus(),
    });
  } catch (err) {
    pushLog('git pull', 'error', err.message);
    res.status(500).json({ ok: false, error: err.message, logs });
  }
});

// Sync (stage -> commit -> pull/rebase -> push) directly to GitHub
app.post('/api/sync/push', async (req, res) => {
  req.setTimeout(0);
  res.setTimeout(0);
  const logs = [];
  const pushLog = (step, status, detail) =>
    logs.push({ step, status, detail, timestamp: new Date().toISOString() });

  try {
    const { message, scope = 'all' } = req.body || {};
    const preStatus = await buildSyncStatus();

    if (!preStatus.isGitRepo) {
      pushLog('git init', 'error', 'Repository not initialized. Configure a GitHub URL first.');
      res.status(400).json({ ok: false, error: 'Git repository not initialized.', logs });
      return;
    }

    if (!preStatus.repoUrl) {
      pushLog('remote check', 'error', 'No GitHub origin remote configured.');
      res.status(400).json({ ok: false, error: 'Configure a GitHub repository URL first.', logs });
      return;
    }

    // Mirror updated catalog + posters into docs/vault/ for GitHub Pages hosting
    await mirrorVaultMetadataToDocs();

    // Step 1: Stage
    const addArgs =
      scope === 'vault'
        ? ['add', '-A', '--', 'public/vault', ...(fsSync.existsSync(DOCS_DIR) ? ['docs/vault'] : [])]
        : ['add', '-A'];
    const addRes = await runGit(addArgs);
    if (!addRes.ok) {
      pushLog('git add', 'error', addRes.stderr || 'Failed to stage files.');
      res.status(500).json({ ok: false, error: addRes.stderr, logs });
      return;
    }
    pushLog(
      'git add',
      'done',
      scope === 'vault' ? 'Staged public/vault media and catalog.' : 'Staged all workspace & vault changes.'
    );

    // Step 2: Commit if staged changes exist
    const diffCached = await runGit(['diff', '--cached', '--name-only']);
    const stagedList = diffCached.ok && diffCached.stdout ? diffCached.stdout.split(/\r?\n/).filter(Boolean) : [];

    let commitHash = '';
    if (stagedList.length > 0) {
      const commitMsg =
        (typeof message === 'string' && message.trim()) ||
        `vault: sync ${stagedList.length} file${stagedList.length === 1 ? '' : 's'} to BatCave`;

      const commitRes = await runGit(['commit', '-m', commitMsg]);
      if (!commitRes.ok) {
        pushLog('git commit', 'error', commitRes.stderr || commitRes.stdout || 'Commit failed.');
        res.status(500).json({ ok: false, error: commitRes.stderr || commitRes.stdout, logs });
        return;
      }

      const revRes = await runGit(['rev-parse', '--short', 'HEAD']);
      commitHash = revRes.ok ? revRes.stdout : '';
      pushLog('git commit', 'done', `${commitHash ? `[${commitHash}] ` : ''}${commitMsg} (${stagedList.length} files)`);
    } else {
      pushLog('git commit', 'done', 'Working tree clean — checking for unpushed commits.');
    }

    // Step 3: Push to GitHub
    const localCfg = await readLocalSyncConfig();
    const authPrefix = buildAuthPrefix(localCfg.token, preStatus.repoUrl);

    const pushRes = await runGit(['push', '-u', 'origin', preStatus.branch], authPrefix);
    if (!pushRes.ok) {
      const combinedErr = `${pushRes.stderr}\n${pushRes.stdout}`.trim();
      // If remote is ahead, try safe pull --rebase then push once more
      if (/fetch first|non-fast-forward|rejected/i.test(combinedErr)) {
        pushLog('git pull --rebase', 'done', 'Remote has newer commits — rebasing before push...');
        const rebaseRes = await runGit(['pull', '--rebase', 'origin', preStatus.branch], authPrefix);
        if (!rebaseRes.ok) {
          pushLog('git pull --rebase', 'error', rebaseRes.stderr || 'Rebase conflict.');
          res.status(500).json({ ok: false, error: rebaseRes.stderr || 'Rebase failed.', logs });
          return;
        }
        const retryPush = await runGit(['push', '-u', 'origin', preStatus.branch], authPrefix);
        if (!retryPush.ok) {
          pushLog('git push', 'error', retryPush.stderr || retryPush.stdout || 'Push failed after rebase.');
          res.status(500).json({
            ok: false,
            error: retryPush.stderr || 'Push failed after rebase.',
            logs,
            status: await buildSyncStatus(),
          });
          return;
        }
        pushLog('git push', 'done', retryPush.stderr || retryPush.stdout || `Synced to origin/${preStatus.branch}.`);
      } else {
        const needsAuthHint = /Authentication failed|could not read Username|Logon failed|Permission denied|403/i.test(
          combinedErr
        )
          ? ' Tip: Sign into Git Credential Manager or add a GitHub Personal Access Token in Sync Settings.'
          : '';
        pushLog('git push', 'error', `${combinedErr || 'Push failed.'}${needsAuthHint}`);
        res.status(500).json({
          ok: false,
          error: `${combinedErr || 'Git push failed.'}${needsAuthHint}`,
          logs,
          status: await buildSyncStatus(),
        });
        return;
      }
    } else {
      pushLog('git push', 'done', pushRes.stderr || pushRes.stdout || `Pushed to origin/${preStatus.branch}.`);
    }

    const headRes = await runGit(['rev-parse', '--short', 'HEAD']);
    commitHash = commitHash || (headRes.ok ? headRes.stdout : '');

    const postStatus = await buildSyncStatus();
    res.json({
      ok: true,
      commitHash,
      syncedAt: new Date().toISOString(),
      webUrl: postStatus.webUrl,
      logs,
      status: postStatus,
    });
  } catch (err) {
    pushLog('sync', 'error', err.message || 'Unexpected sync error.');
    res.status(500).json({ ok: false, error: err.message, logs });
  }
});

// Serve production frontend build if dist/ exists
if (fsSync.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/vault')) {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
      return;
    }
    next();
  });
}

await ensureVaultDirectories();

const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`[BatCave] Vault server active at http://127.0.0.1:${PORT}`);
  console.log(`[BatCave] Internal video folder: ${VIDEOS_DIR}`);
});
server.requestTimeout = 0;
server.headersTimeout = 0;
