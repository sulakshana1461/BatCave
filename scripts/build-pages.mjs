import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const DOCS = path.join(ROOT, 'docs');

await fs.rm(DOCS, { recursive: true, force: true });
await fs.mkdir(DOCS, { recursive: true });

// Copy built static site from dist/ -> docs/, skipping public/vault/videos/ (LFS videos stream via media.githubusercontent.com)
async function copyFiltered(src, dst) {
  const entries = await fs.readdir(src, { withFileTypes: true });
  await fs.mkdir(dst, { recursive: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    const rel = path.relative(DIST, srcPath).split(path.sep).join('/');
    if (rel === 'vault/videos' || rel.startsWith('vault/videos/')) {
      continue;
    }
    if (entry.isDirectory()) {
      await copyFiltered(srcPath, dstPath);
    } else {
      await fs.copyFile(srcPath, dstPath);
    }
  }
}

await copyFiltered(DIST, DOCS);
await fs.writeFile(path.join(DOCS, '.nojekyll'), '', 'utf8');
console.log('[BatCave] Prepared lightweight GitHub Pages bundle in docs/');
