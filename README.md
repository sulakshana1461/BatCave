# BATCAVE — 秘密基地 // Midnight Anime Screening Vault

Private anime-themed local video archive, dark-room screening theater, and one-click GitHub sync studio.

## Features
- **Local Folder Video Ingestion:** Upload or drag-and-drop local videos (`MP4`, `WebM`, `MOV`, `M4V`, `MKV`, `OGV` — unlimited local file size). BatCave copies each file straight into [`public/vault/videos/`](./public/vault/videos/), auto-captures a crisp 16:9 anime frame poster into [`public/vault/posters/`](./public/vault/posters/), and indexes it in [`public/vault/catalog.json`](./public/vault/catalog.json). Git LFS is configured for `public/vault/videos/*` so large videos sync cleanly with GitHub.
- **Zero-Chrome Cinema Vault:** Midnight screening room aesthetic inspired by Studio Khara and MUBI, with bilingual Japanese/English typography, range-streaming theater modal (`Space`, `←/→`, `M`, `F`, `Esc`), chronological `Timeline`, and `Sync Log`.
- **One-Click GitHub Sync:** Built-in GitHub Sync Console stages, commits, rebases, and pushes your internal vault media and catalog straight to GitHub, with live file-size guards and terminal logs.

## Running Locally
```bash
npm install
npm run build
npm start
```
Then open `http://127.0.0.1:4180` (or run `npm run dev` for Vite hot-reload on `http://127.0.0.1:5173`).
