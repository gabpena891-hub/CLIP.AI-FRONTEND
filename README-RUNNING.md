# How to run CLIP.AI on Windows

This guide runs both the frontend and backend on your own computer. No paid API key, cloud account, Docker, or separate database server is needed.

## 1. Check the prerequisites

- Windows x64.
- Python 3.12 or newer; this project was tested with Python 3.14.
- Node.js 24 and npm; this project was tested with Node.js 24.11.
- Microsoft Visual C++ x64 runtime, required by the local AI dependencies.
- Enough disk space for the model, uploaded videos, temporary files, and exports. The backend keeps a minimum 2 GiB disk reserve by default.

Use PowerShell to check Python and Node:

```powershell
python --version
node --version
npm.cmd --version
```

The examples assume both repositories are on your Desktop:

```text
Desktop/
  CLIP.AI-FRONTEND/
  CLIP.AI-BACKEND/
```

If your repositories are somewhere else, adjust the `Set-Location` commands below. Use `npm.cmd` in PowerShell to avoid the blocked `npm.ps1` script issue. Python virtual-environment activation is not required; the commands call its interpreter directly.

## 2. First-time setup

Skip this section if this computer already has the project's dependencies, FFmpeg tools, and speech model installed.

### Set up the backend

```powershell
Set-Location -LiteralPath "$env:USERPROFILE\Desktop\CLIP.AI-BACKEND"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup.ps1 -DownloadTools -DownloadModel
```

This creates `.venv`, installs the locked Python dependencies, downloads a checksum-verified FFmpeg/FFprobe build into `.tools`, and downloads a free multilingual Whisper tiny model into `.data/models/whisper-tiny`.

Internet access is needed for these setup downloads. Transcription and rendering then run locally. The execution-policy option applies only to that setup process; it does not change your machine's PowerShell policy.

### Set up the frontend

```powershell
Set-Location -LiteralPath "$env:USERPROFILE\Desktop\CLIP.AI-FRONTEND"
npm.cmd ci --cache .npm-cache
```

Wait for setup to finish successfully before starting either service.

## 3. Everyday development: use two terminals

### Terminal 1: start the backend

```powershell
Set-Location -LiteralPath "$env:USERPROFILE\Desktop\CLIP.AI-BACKEND"
.\.venv\Scripts\python.exe -m clip_ai
```

Keep this terminal open. The backend listens on **http://127.0.0.1:8000** and starts its local processing worker automatically.

### Terminal 2: start the frontend

```powershell
Set-Location -LiteralPath "$env:USERPROFILE\Desktop\CLIP.AI-FRONTEND"
npm.cmd run dev
```

Keep this terminal open too, then open **http://127.0.0.1:5173** in your browser.

The frontend sends `/api` requests through its development proxy to the backend on port 8000. Both services must be running. Frontend edits reload automatically; restart the backend after changing Python code or its environment settings.

## 4. Run the built app with one server

Use this mode when you want to use the application without running the frontend development server.

Build the frontend first:

```powershell
Set-Location -LiteralPath "$env:USERPROFILE\Desktop\CLIP.AI-FRONTEND"
npm.cmd run build
```

Then start, or restart, the backend:

```powershell
Set-Location -LiteralPath "$env:USERPROFILE\Desktop\CLIP.AI-BACKEND"
.\.venv\Scripts\python.exe -m clip_ai
```

Open **http://127.0.0.1:8000**. The backend serves both the built frontend and the API. You do not need `npm.cmd run dev` in this mode. Restart the backend after the first build so it detects the frontend's `dist` directory.

If the repositories are not siblings, set `CLIP_FRONTEND_DIR` to the absolute frontend `dist` path in the backend terminal before starting Python.

## 5. Check that processing is ready

Open **Local setup** in the app. Backend, FFmpeg/FFprobe, the speech model, and the processing worker should all show ready.

Alternatively, run this in another PowerShell terminal:

```powershell
Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/v1/health' | ConvertTo-Json
```

Look for `ffmpeg_ready`, `ffprobe_ready`, `model_ready`, and `worker_ready` set to `true`.

To create clips: choose a video with an audio track. **Analyze automatically after upload** is enabled by default; disable it if you want to choose language, clip length, and suggestion count before clicking **Create clips**. Review the ranked moments and their timestamped reasons, select the clips you want, and click **Render selected**, or render a single clip. Download the MP4 when rendering finishes. Custom clips still work without transcription; speech captions require a transcript.

Use **Pause upload** to keep a partial recording. After a refresh, click **Resume** in Saved uploads and reselect the unchanged original file. The app verifies saved chunks before continuing. Use Discard only when you want to remove the partial app copy and release its reserved space. After an interrupted analysis, choose **Resume analysis**; compatible completed windows are reused. **Rerank suggestions** reuses the transcript and preserves custom, selected, and exported clips.

The default upload limit is **20 GB (20,000,000,000 bytes)**, and source videos can be at most **12 hours**. Leave enough space for the app copy, temporary processing, and exports; use an existing larger data volume if necessary. These limits passed a synthetic boundary test; real-stream performance depends on content, model, and hardware. CPU inference is the default; CUDA is not required to run the current app.

After this update, restart both services. The backend upgrades existing databases transactionally and keeps a version-1 backup beside the database (`*.before-v2.sqlite3`). Your source videos remain in place.

## 6. Stop the app

Press **Ctrl+C** in the backend terminal and, if running development mode, in the frontend terminal. Closing only the browser tab does not stop either service.

## Troubleshooting

- **`python` or `node` is not recognized:** make the relevant installation available on PATH and open a new PowerShell terminal.
- **`.venv\Scripts\python.exe` is missing:** run the backend's first-time setup from its repository.
- **PowerShell blocks scripts:** use the setup command above and `npm.cmd`; starting the backend directly with its Python executable does not require running a `.ps1` script.
- **"Backend is an older version":** stop the previous backend with Ctrl+C, then start it again with the command above. Refresh the browser.
- **Upload limit still looks small after restarting:** check whether you previously set `CLIP_MAX_UPLOAD_MB` in the backend terminal. An explicit old setting overrides the default; set `CLIP_MAX_UPLOAD_BYTES` to `20000000000` for the new 20-GB limit.
- **Backend offline / cannot reach port 8000:** start Terminal 1 and read any startup error there. Starting only the frontend is not enough.
- **FFmpeg or model not ready:** rerun backend setup with `-DownloadTools -DownloadModel`, then restart the backend.
- **Port 5173 or 8000 is already in use:** reuse the existing CLIP.AI instance, or stop that instance with Ctrl+C in its terminal before starting another.
- **Port 8000 shows an API message instead of the interface:** build the frontend and restart the backend, or use port 5173 while developing.
- **Browser cannot preview a source format:** the backend can accept formats the browser cannot play. Try exporting the clip as MP4.
- **Not enough disk space:** free space or choose another data directory before setup/start. `CLIP_DATA_DIR` also changes the default model location, so download the model into that directory or set `CLIP_MODEL_DIR` to an existing model. Existing videos are not moved automatically.

`.env.example` documents supported backend settings, but `.env` files are not automatically loaded. Set environment variables in the backend terminal before running setup/start. See each repository's main README for architecture, configuration, and verification commands.
