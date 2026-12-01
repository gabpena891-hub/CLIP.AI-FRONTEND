# CLIP.AI-FRONTEND

A local video studio built with React and TypeScript. Upload a video, create a transcript and clip suggestions, adjust timings, and export captioned MP4s using the sibling local backend. No paid API or hosted service is used.

**Start here:** [How to run the frontend and backend on Windows](README-RUNNING.md) covers first-time setup, two-terminal development, the built app, and troubleshooting.

## Run

Requires Node.js 24 (validated with 24.11), npm, and the running sibling `CLIP.AI-BACKEND`.

```powershell
npm.cmd ci --cache .npm-cache
npm.cmd run dev
```

Open **http://127.0.0.1:5173**. Start the backend from its repository:

```powershell
.\.venv\Scripts\python.exe -m clip_ai
```

The frontend proxies relative `/api` requests to `http://127.0.0.1:8000`. A local setup dialog reports backend, FFmpeg, model, and worker readiness; it never silently substitutes demo results.

For a single-origin local release:

```powershell
npm.cmd run build
```

Restart the backend after building and open **http://127.0.0.1:8000**. It serves this repository's `dist/` automatically when the two repositories are siblings. `CLIP_FRONTEND_DIR` can override that location. Node is needed to build/develop the UI, not to serve the built app.

## Clean Architecture

```text
src/
  domain/          Framework-independent types, formatting, and clip rules
  application/     StudioGateway port
  infrastructure/  HTTP/XHR adapter
  presentation/    React components, presentation state, and styles
  main.tsx         Composition root: HTTP adapter injected into Studio
```

Domain and application code do not import React or the network adapter. Presentation receives a gateway rather than constructing HTTP clients. The adapter uses raw streaming upload with XHR progress/cancellation and fetch for typed API operations. Polling is cleaned up on unmount; transcript updates guard against stale selections. No cross-repository source imports are needed; the backend's OpenAPI schema defines the HTTP contract.

## Features

- Responsive local library with 20-GB / 12-hour limits, checksum-verified resumable uploads, pause/resume/discard controls, automatic analysis, and setup status.
- Video preview, hour-formatted source times, bounded transcript search/pagination, a candidate timeline, manual clips, and editable timing/title.
- Language and approximate clip-length choices for local transcription/suggestions.
- Checkpointed analysis progress, ranking evidence, reranking, persistent clip selections, queued batch exports, errors/cancellation, and completed downloads.
- Original-aspect or portrait exports, optional burned captions, and SRT download.
- Deletion confirmation explaining which local app files are removed.
- Bundled icons and system fonts; no remote runtime assets.

## Verify

```powershell
npm.cmd test
npm.cmd run build
npm.cmd audit --cache .npm-cache
```

The backend README documents its setup, limits, API, architecture, and real offline integration smoke test. Visual browser QA remains a separate check; component and HTTP tests do not prove every browser's media playback behavior.

## Full-stream update

See [the stream highlights plan](docs/STREAM_HIGHLIGHTS_PLAN.md) for the accepted 20-GB / 12-hour target and funny-moments/conversation selection. Resumable uploads, checkpointed processing, conversation/reaction cue ranking, and selected exports are implemented. The backend verification notes distinguish the passing synthetic boundary test from remaining real-stream quality and manual browser checks. Restart both services after updating.
