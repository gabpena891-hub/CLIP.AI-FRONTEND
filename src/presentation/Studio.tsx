import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from 'react'
import { Activity, Check, CheckCheck, ChevronDown, CircleHelp, Clapperboard, Clock3, Download,
  Film, FolderOpen, HardDrive, LayoutGrid, LoaderCircle, LockKeyhole, Plus, Scissors,
  Search, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, Subtitles, Trash2, Upload, X } from 'lucide-react'
import type { StudioGateway } from '../application/studio-gateway'
import { useStudio } from './use-studio'
import { PendingUploads, UploadControls } from './StreamControls'
import { HighlightResults } from './HighlightResults'
import { TranscriptBrowser } from './TranscriptBrowser'
import { formatBytes, formatTime, isActive, ready, validateDraft, type Clip, type ClipDraft, type Health, type Job, type Layout, type UploadSession } from '../domain/models'

const languageOptions = [['auto', 'Detect automatically'], ['en', 'English'], ['tl', 'Filipino'], ['es', 'Spanish'],
  ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'], ['ja', 'Japanese'], ['ko', 'Korean'],
  ['zh', 'Chinese'], ['hi', 'Hindi'], ['id', 'Indonesian']]

function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className="select-wrap"><select {...props}>{children}</select><ChevronDown size={15} /></span>
}

function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  return <dialog ref={element => { dialog.current = element; if (element && !element.open) element.showModal() }}
    className="modal" onCancel={close} onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label="Close dialog"><X size={20} /></button></div>
    {children}
  </dialog>
}

function JobProgress({ job, cancel }: { job: Job; cancel: () => void }) {
  return <div className="job-progress" aria-live="polite">
    <div className="progress-title"><span><LoaderCircle size={17} className="spin" />{job.cancel_requested ? 'Stopping safely…' : job.stage}</span>
      {!job.cancel_requested && <button className="text-button" onClick={cancel}>Cancel</button>}</div>
    <progress max="100" value={job.progress} aria-label={job.stage} />
    <small>{job.status === 'queued' ? 'Queued · another video may be processing' : `${Math.round(job.progress)}% · processing on your computer`}</small>
  </div>
}

function Setup({ health }: { health: Health | null }) {
  const items = [['Local backend', Boolean(health)], ['FFmpeg & FFprobe', health?.ffmpeg_ready && health.ffprobe_ready],
    ['Local speech model', health?.model_ready], ['Processing worker', health?.worker_ready]] as const
  return <div className="setup-content">
    <p>Everything runs on your computer. These tools are needed to create clips.</p>
    <div className="setup-list">{items.map(([name, ok]) => <div key={name}><span>{name}</span><span className={ok ? 'text-green' : 'text-amber'}>{ok ? <Check size={16} /> : <Clock3 size={16} />}{ok ? 'Ready' : 'Not ready'}</span></div>)}</div>
    {health && <p className="small-copy">{formatBytes(health.free_disk_bytes)} disk space available · {health.device.toUpperCase()} inference · v{health.version}</p>}
    {!ready(health) && <><h3>Finish local setup</h3><p>In the backend folder, run:</p><code className="code-block">.\scripts\setup.ps1 -DownloadTools -DownloadModel</code><p>Then start the backend with <code>.\scripts\start.ps1</code>.</p></>}
    <div className="info-note"><LockKeyhole size={19} /><span>Setup downloads free tools and model weights once. Your videos and transcripts stay local.</span></div>
  </div>
}

function ClipEditor({ clip, duration, busy, save, close }: { clip: ClipDraft; duration: number; busy: boolean;
  save: (draft: ClipDraft) => Promise<void>; close: () => void }) {
  const [draft, setDraft] = useState(clip)
  const [error, setError] = useState<string | null>(null)
  return <Modal title="Fine-tune your clip" close={close}><form className="editor-form" onSubmit={async e => {
    e.preventDefault(); const problem = validateDraft(draft, duration); setError(problem)
    if (!problem) { try { await save(draft) } catch (e) { setError((e as Error).message) } }
  }}>
    <label>Clip title<input autoFocus maxLength={120} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
    <div className="form-pair"><label>Start (seconds)<input type="number" min="0" max={duration} step="0.1" value={draft.start} onChange={e => setDraft({ ...draft, start: e.target.valueAsNumber })} /></label>
      <label>End (seconds)<input type="number" min="0" max={duration} step="0.1" value={draft.end} onChange={e => setDraft({ ...draft, end: e.target.valueAsNumber })} /></label></div>
    <p className="small-copy">Source length {formatTime(duration)} · maximum clip length 3 minutes.</p>
    {error && <p className="inline-error" role="alert">{error}</p>}
    <div className="modal-actions"><button type="button" className="button secondary" onClick={close}>Cancel</button><button className="button primary" disabled={busy}>{busy && <LoaderCircle size={16} className="spin" />}Save clip</button></div>
  </form></Modal>
}

export function Studio({ gateway }: { gateway: StudioGateway }) {
  const studio = useStudio(gateway)
  const [page, setPage] = useState<'library' | 'queue'>('library')
  const [modal, setModal] = useState<'setup' | 'help' | 'delete' | 'discard' | null>(null)
  const [tab, setTab] = useState<'clips' | 'transcript'>('clips')
  const [language, setLanguage] = useState('auto')
  const [target, setTarget] = useState(60)
  const [count, setCount] = useState(20)
  const [automatic, setAutomatic] = useState(true)
  const [resumeId, setResumeId] = useState<string | undefined>()
  const [discarded, setDiscarded] = useState<UploadSession | null>(null)
  const [layout, setLayout] = useState<Layout>('portrait-fit')
  const [captions, setCaptions] = useState(true)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState<Clip | ClipDraft | null>(null)
  const [preview, setPreview] = useState<{ start: number; end: number } | null>(null)
  const [previewError, setPreviewError] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const player = useRef<HTMLVideoElement>(null)
  const { selected, selectedId, jobs, health, uploading } = studio
  const active = jobs.filter(isActive)
  const currentJob = jobs.find(j => j.media_id === selectedId && isActive(j))
  const latestJob = jobs.find(j => j.media_id === selectedId)
  const filtered = studio.media.filter(item => item.name.toLowerCase().includes(query.toLowerCase()))
  const uploadDisabled = uploading !== null || !health?.ffmpeg_ready || !health.ffprobe_ready
  const hasTranscript = Boolean(selected?.transcript_count || studio.segments.length)
  const analyzing = Boolean(currentJob && currentJob.kind !== 'export')
  const uploadOptions = { auto_analyze: automatic, language, target, count, resume_id: resumeId }
  useEffect(() => { setPreview(null); setPreviewError(false) }, [selectedId])

  const action = async (operation: () => Promise<unknown>) => {
    setBusy(true); studio.setError(null)
    try { await operation(); await studio.refresh() }
    catch (e) { studio.setError((e as Error).message) }
    finally { setBusy(false) }
  }
  const chooseFile = () => { if (!uploadDisabled) fileInput.current?.click(); else if (uploading === null) setModal('setup') }
  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (file) void studio.upload(file, uploadOptions); setResumeId(undefined); event.target.value = ''
  }
  const drop = (event: DragEvent) => {
    event.preventDefault(); setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file && !uploadDisabled) void studio.upload(file, { ...uploadOptions, resume_id: undefined })
  }
  const playClip = (start: number, end: number) => {
    if (!player.current) return
    setPreview({ start, end }); player.current.currentTime = start
    player.current.play().catch(() => studio.setError('Your browser cannot preview this video format. You can still export an MP4.'))
    player.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="CLIP.AI home"><span className="brand-mark"><i /><i /><i /></span>CLIP<span className="brand-ai">.AI</span></a>
      <div className="workspace-label">PERSONAL WORKSPACE</div>
      <nav aria-label="Main navigation">
        <button className={`nav-item ${page === 'library' ? 'active' : ''}`} onClick={() => setPage('library')}><LayoutGrid size={19} />Video library<span className="nav-count">{studio.media.length}</span></button>
        <button className={`nav-item ${page === 'queue' ? 'active' : ''}`} onClick={() => setPage('queue')}><Activity size={19} />Processing{active.length > 0 && <span className="nav-count">{active.length}</span>}</button>
      </nav>
      <div className="sidebar-bottom">
        <div className="local-card"><span className="local-card-icon"><ShieldCheck size={21} /></span><strong>Made to stay local.</strong><p>Your stories, on your device.<br />No uploads to the cloud.</p><span className="local-card-label"><LockKeyhole size={12} />PRIVATE BY DEFAULT</span></div>
        <button className="nav-item" onClick={() => setModal('setup')}><Settings2 size={18} />Local setup</button>
        <button className="nav-item" onClick={() => setModal('help')}><CircleHelp size={18} />How it works</button>
        <div className="profile"><span>Y</span><div><strong>Your workspace</strong><small>Local edition</small></div><HardDrive size={16} /></div>
      </div>
    </aside>

    <div className="main-shell">
      <header className="topbar"><div className="breadcrumb">Workspace<span>/</span><strong>{page === 'library' ? 'Video library' : 'Processing'}</strong></div>
        <button className={`connection-chip ${ready(health) ? 'connected' : ''}`} onClick={() => setModal('setup')}><span className="status-dot" />{ready(health) ? 'Local engine ready' : health ? 'Setup needed' : 'Backend offline'}<ChevronDown size={13} /></button>
      </header>

      <main>
        {studio.error && <div className="error-banner" role="alert"><CircleHelp size={18} /><span>{studio.error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => studio.setError(null)}><X size={17} /></button></div>}
        {page === 'library' ? <>
          <div className="page-heading"><div><div className="eyebrow">YOUR LOCAL VIDEO STUDIO</div><h1>Long videos. <span>Short-form magic.</span></h1><p>Find the moments that matter. Turn them into clips worth sharing.</p></div><div className="private-label"><LockKeyhole size={15} />100% on your device</div></div>

          <section className={`upload-zone ${dragging ? 'dragging' : ''} ${uploading !== null ? 'is-uploading' : ''}`}
            onDragOver={e => { e.preventDefault(); if (!uploadDisabled) setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={drop} aria-label="Upload a video">
            <div className="upload-art"><span className="film-back" /><span className="film-front"><Film size={29} strokeWidth={1.4} /><Plus size={14} /></span></div>
            <div className="upload-copy"><h2>{uploading !== null ? uploading >= 99 ? 'Checking your video…' : 'Bringing your video in…' : 'A great clip starts with a video.'}</h2>
              <p>{uploading !== null ? 'Your file is being saved and checked locally.' : 'Drop a video here, or choose one from your computer.'}</p>
              {uploading !== null ? <div className="upload-progress"><progress max="100" value={uploading} aria-label="Upload progress" /><span>{uploading}%</span></div> : <small>MP4, MOV, MKV, WebM, M4V, AVI <span>·</span> Up to {health ? formatBytes(health.max_upload_bytes) : '1 GB'}</small>}</div>
            {uploading !== null ? <button className="button secondary" onClick={studio.cancelUpload}>Pause upload</button> : <button className="button primary" onClick={chooseFile}><Upload size={17} />Choose video</button>}
            <input ref={fileInput} className="visually-hidden" type="file" accept=".mp4,.mov,.mkv,.webm,.m4v,.avi" onChange={onFile} aria-label="Choose a video file" />
          </section>

          <UploadControls automatic={automatic} setAutomatic={setAutomatic} disabled={uploading !== null} />
          <PendingUploads sessions={studio.pendingUploads} busy={uploading !== null || busy}
            resume={id => { setResumeId(id); fileInput.current?.click() }}
            discard={session => { setDiscarded(session); setModal('discard') }} />
          {studio.loading ? <div className="loading-state"><LoaderCircle className="spin" size={24} />Connecting to your local studio…</div> : studio.media.length === 0 ?
            <div className="welcome-grid"><div className="empty-library"><span className="empty-icon"><FolderOpen size={31} strokeWidth={1.4} /></span><h2>Your next story starts here</h2><p>Add your first video to build your clip library.<br />Everything stays right here on your computer.</p></div>
              <div className="workflow-note"><div className="eyebrow">FROM LONG TO SHORT</div><h2>Less editing.<br />More creating.</h2><div><span><Upload size={17} /></span><p><strong>Bring a video</strong><small>Podcasts, interviews, lessons, and more.</small></p></div><div><span><Sparkles size={17} /></span><p><strong>Find your moments</strong><small>Local speech AI, with editable suggestions.</small></p></div><div><span><Scissors size={17} /></span><p><strong>Make it yours</strong><small>Adjust, caption, and export your clips.</small></p></div></div></div>
            : <div className="studio-grid"><section className="library-panel"><div className="section-title"><h2>Your videos <span>{studio.media.length}</span></h2><span className="muted">Recent first</span></div>
              <div className="search-box"><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search your videos" aria-label="Search videos" />{query && <button className="icon-button" aria-label="Clear search" onClick={() => setQuery('')}><X size={15} /></button>}</div>
              <div className="video-list">{filtered.map(item => <button key={item.id} className={`video-item ${selectedId === item.id ? 'selected' : ''}`} onClick={() => { studio.setSelectedId(item.id); setPreview(null); setPreviewError(false) }}>
                <span className="video-thumb"><Film size={24} strokeWidth={1.4} /><small>{formatTime(item.duration)}</small></span><span className="video-info"><strong title={item.name}>{item.name}</strong><span>{formatBytes(item.size)} <b>·</b> {new Date(item.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span><em className={`media-status ${item.status}`}>{item.status === 'ready' ? <CheckCheck size={12} /> : item.status === 'processing' ? <LoaderCircle size={12} className="spin" /> : null}{item.status === 'ready' ? 'Clips ready' : item.status === 'processing' ? 'Processing' : item.status === 'failed' ? 'Needs attention' : 'Ready to analyze'}</em></span>
              </button>)}{filtered.length === 0 && <p className="search-empty">No videos match “{query}”.</p>}</div>
              <div className="library-foot"><HardDrive size={14} />Stored on this computer</div>
            </section>

            {selected && <section className="project-panel" aria-label="Selected video"><div className="project-heading"><div><div className="eyebrow">YOUR PROJECT</div><h2>{selected.name}</h2></div><button className="icon-button danger" aria-label="Delete selected video" title="Delete video" disabled={Boolean(currentJob) || busy} onClick={() => setModal('delete')}><Trash2 size={18} /></button></div>
              <div className="player-wrap"><video key={selected.id} ref={player} src={selected.source_url} controls preload="metadata" onError={() => setPreviewError(true)}
                onTimeUpdate={() => { if (preview && player.current && player.current.currentTime >= preview.end) { player.current.pause(); setPreview(null) } }} />
                {previewError && <p className="player-message">Browser preview is unavailable for this format. You can still export an MP4.</p>}</div>
              <div className="video-meta"><span><Clock3 size={13} />{formatTime(selected.duration)}</span><span>{selected.width} × {selected.height}</span><span>{formatBytes(selected.size)}</span><span><LockKeyhole size={12} />Local file</span></div>

              {currentJob ? <JobProgress job={currentJob} cancel={() => void action(() => gateway.cancel(currentJob.id))} /> :
                <div className="analyze-panel"><div className="analyze-heading"><Sparkles size={18} /><strong>{selected.status === 'ready' ? 'Refresh your shortlist' : 'Find your best moments'}</strong></div>
                  <p>{selected.status === 'ready' ? 'Rerank the saved transcript without transcribing again. Custom, selected, and exported clips are preserved.' : 'Analyze the full recording for conversations, reaction wording, and audio-energy cues.'}</p>
                  <div className="analyze-controls"><label>Spoken language<Select value={language} disabled={selected.status === 'ready'} onChange={e => setLanguage(e.target.value)}>{languageOptions.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</Select></label>
                    <label>Clip length<Select value={target} onChange={e => setTarget(Number(e.target.value))}>{[15, 30, 45, 60].map(n => <option key={n} value={n}>About {n} seconds</option>)}</Select></label>
                    <label>Suggestions<Select value={count} onChange={e => setCount(Number(e.target.value))}>{[5, 10, 20, 30, 50].map(n => <option key={n} value={n}>Up to {n}</option>)}</Select></label>
                    <button className="button primary" disabled={busy || !(selected.status === 'ready' ? health?.worker_ready : ready(health))}
                      onClick={() => void action(() => selected.status === 'ready' ? gateway.rerank(selected.id, target, count) : gateway.analyze(selected.id, language, target, count))}>
                      {busy ? <LoaderCircle size={16} className="spin" /> : <Sparkles size={16} />}{selected.status === 'ready' ? 'Rerank suggestions' : selected.status === 'failed' ? 'Resume analysis' : 'Create clips'}</button></div>
                  {!ready(health) && <button className="text-button" onClick={() => setModal('setup')}>Check local processing setup</button>}</div>}
              {latestJob?.message && !currentJob && <p className={`job-message ${latestJob.status === 'failed' || latestJob.status === 'interrupted' ? 'inline-error' : ''}`}>{latestJob.message}</p>}

              <div className="project-tabs"><div role="tablist" aria-label="Project results"><button role="tab" aria-selected={tab === 'clips'} onClick={() => setTab('clips')}><Scissors size={16} />Clips<span>{studio.clips.length}</span></button><button role="tab" aria-selected={tab === 'transcript'} onClick={() => setTab('transcript')}><Subtitles size={17} />Transcript</button></div>
                <button className="text-button" disabled={Boolean(currentJob) || busy} onClick={() => setEditor({ title: 'Custom clip', start: 0, end: Math.min(30, selected.duration) })}><Plus size={15} />Custom clip</button></div>
              {studio.detailLoading && tab === 'clips' ? <div className="result-empty"><LoaderCircle size={20} className="spin" />Loading project?</div> : tab === 'clips' ? <>
                {studio.clips.length > 0 && <div className="export-settings"><span><SlidersHorizontal size={15} />Export</span><Select value={layout} onChange={e => setLayout(e.target.value as Layout)} aria-label="Export layout"><option value="portrait-fit">9:16 ? Fit with padding</option><option value="portrait-crop">9:16 ? Center crop</option><option value="original">Original ratio ? up to 720p</option></Select><label className="checkbox-label"><input type="checkbox" checked={captions && hasTranscript} disabled={!hasTranscript} onChange={e => setCaptions(e.target.checked)} />{hasTranscript ? 'Burn captions' : selected.status === 'ready' ? 'No speech captions' : 'Analyze for captions'}</label></div>}
                <HighlightResults media={selected} clips={studio.clips} jobs={jobs} busy={busy} analyzing={analyzing} hasTranscript={hasTranscript} layout={layout} captions={captions}
                  preview={playClip} edit={setEditor}
                  select={(id, value) => void action(async () => { await gateway.selectClip(id, value); await studio.reloadDetails() })}
                  render={id => void action(() => gateway.exportClip(id, layout, captions && hasTranscript))}
                  renderSelected={() => void action(() => gateway.exportSelected(selected.id, layout, captions && hasTranscript))} />
              </> : <TranscriptBrowser segments={studio.segments} total={studio.transcriptTotal} offset={studio.transcriptOffset} query={studio.transcriptQuery}
                loading={studio.detailLoading} setOffset={studio.setTranscriptOffset} setQuery={studio.setTranscriptQuery} preview={playClip} analyzed={selected.status === 'ready'} />}
            </section>}
          </div>}
        </> : <>
          <div className="page-heading"><div><div className="eyebrow">YOUR LOCAL WORKER</div><h1>Processing queue</h1><p>One job at a time. Every video stays on this computer.</p></div></div>
          {jobs.length === 0 ? <div className="queue-empty"><Activity size={32} /><h2>All quiet in the studio</h2><p>Your transcription and export jobs will appear here.</p><button className="button primary" onClick={() => setPage('library')}>Open video library</button></div> : <div className="queue-list">{jobs.map(job => <article key={job.id} className="queue-row"><span className="queue-icon">{job.kind !== 'export' ? <Sparkles size={21} /> : <Clapperboard size={21} />}</span><div className="queue-details"><h3>{job.kind === 'analyze' ? 'Analyze full recording' : job.kind === 'rerank' ? 'Rerank suggestions' : 'Render MP4 clip'}</h3><button className="text-button" onClick={() => { studio.setSelectedId(job.media_id); setPage('library') }}>{studio.media.find(m => m.id === job.media_id)?.name ?? 'Video'}</button>{isActive(job) ? <JobProgress job={job} cancel={() => void action(() => gateway.cancel(job.id))} /> : <p className={job.status === 'failed' || job.status === 'interrupted' ? 'inline-error' : ''}>{job.message ?? job.stage}</p>}</div><div className="queue-state"><span className={`state-label ${job.status}`}>{job.status}</span><small>{new Date(job.created_at).toLocaleString()}</small>{job.download_url && <a href={job.download_url} className="download-link" download><Download size={14} />Download MP4</a>}</div></article>)}</div>}
        </>}
        <footer className="page-footer"><span>CLIP.AI <b>LOCAL EDITION</b></span><span><ShieldCheck size={14} />Your creativity. Your computer.</span></footer>
      </main>
    </div>

    {modal === 'setup' && <Modal title="Your local engine" close={() => setModal(null)}><Setup health={health} /></Modal>}
    {modal === 'help' && <Modal title="From video to shareable clip" close={() => setModal(null)}><div className="help-content"><p><strong>1. Add a video.</strong> Choose a local video with an audio track. Files are saved on your computer.</p><p><strong>2. Create clips.</strong> Choose the spoken language and approximate clip length. A local speech model transcribes the video and suggests moments.</p><p><strong>3. Make your cut.</strong> Preview a suggestion, edit its timing, or add a custom clip. Choose your layout and caption settings, then render an MP4.</p><p><strong>4. Save and share.</strong> Download your rendered MP4 and optional SRT captions. Deleting a video also deletes its transcript and exports.</p><div className="info-note"><HardDrive size={20} /><span>The tiny model keeps setup light. For better transcription, download a larger multilingual model and select it with CLIP_MODEL_DIR. No paid API is used.</span></div></div></Modal>}
    {modal === 'delete' && selected && <Modal title="Delete this video?" close={() => setModal(null)}><div className="help-content"><p><strong>{selected.name}</strong></p><p>This removes the saved source, transcript, clips, and exports from this app. Your original file stays where you selected it.</p><div className="modal-actions"><button className="button secondary" onClick={() => setModal(null)}>Keep video</button><button className="button destructive" disabled={busy} onClick={() => void action(async () => { await gateway.deleteMedia(selected.id); setModal(null) })}><Trash2 size={16} />Delete video</button></div></div></Modal>}
    {modal === 'discard' && discarded && <Modal title="Discard this partial upload?" close={() => setModal(null)}><div className="help-content"><p>{discarded.name}</p><p>This removes the app's partial copy and releases its reserved disk space. Your original recording is untouched.</p><div className="modal-actions"><button className="button secondary" onClick={() => setModal(null)}>Keep upload</button><button className="button destructive" disabled={busy} onClick={() => void action(async () => { await gateway.discardUpload(discarded.id); setModal(null) })}>Discard partial upload</button></div></div></Modal>}
    {editor && selected && <ClipEditor clip={editor} duration={selected.duration} busy={busy} close={() => setEditor(null)} save={async draft => {
      setBusy(true)
      try {
        if ('id' in editor) await gateway.editClip(editor.id, draft)
        else await gateway.addClip(selected.id, draft)
        await studio.reloadDetails(); setEditor(null)
      } finally { setBusy(false) }
    }} />}
  </div>
}
