# CLIP.AI-FRONTEND

A local video studio built with React and TypeScript. Upload a video, create a transcript and clip suggestions, adjust timings, and export captioned MP4s using the sibling local backend. No paid API or hosted service is used.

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

- Responsive local library, upload progress/cancellation, search, and setup status.
- Video preview, transcript seeking, manual clips, and editable timing/title.
- Language and approximate clip-length choices for local transcription/suggestions.
- Processing queue with progress, errors, cancellation, and completed downloads.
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

## Planned full-stream update

See [the stream highlights plan](docs/STREAM_HIGHLIGHTS_PLAN.md) for the accepted 20-GB / 12-hour target and funny-moments/conversation selection. It is a roadmap, not an implemented increase to the current limits.
