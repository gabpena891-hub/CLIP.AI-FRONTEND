// Framework-independent types and rules shared by the application and UI.
export interface Media {
  id: string
  name: string
  size: number
  duration: number
  width: number
  height: number
  created_at: string
  status: 'uploaded' | 'processing' | 'ready' | 'failed'
  language: string | null
  source_url: string
  transcript_count?: number
}

export interface Segment {
  start: number
  end: number
  text: string
  words: { start: number; end: number; text: string }[]
}

export interface Clip {
  id: string
  media_id: string
  title: string
  start: number
  end: number
  score: number
  reason: string
  export_job_id: string | null
  evidence?: { kind: string; start: number; end: number; detail: string }[]
  selected?: boolean
}

export interface Job {
  id: string
  media_id: string
  kind: 'analyze' | 'rerank' | 'export'
  status: 'queued' | 'running' | 'completed' | 'failed' | 'canceled' | 'interrupted'
  stage: string
  progress: number
  message: string | null
  cancel_requested: boolean
  created_at: string
  download_url: string | null
  payload?: { clip_id?: string }
}

export interface Health {
  status: string
  version: string
  device: string
  ffmpeg_ready: boolean
  ffprobe_ready: boolean
  model_ready: boolean
  worker_ready: boolean
  free_disk_bytes: number
  max_upload_bytes: number
  max_duration_seconds: number
  upload_chunk_bytes?: number
  resumable_uploads?: boolean
  reserved_upload_bytes?: number
}

export interface TranscriptPage { items: Segment[]; total: number; offset: number; limit: number }
export interface UploadOptions { auto_analyze: boolean; language: string; target: number; count: number; resume_id?: string }
export interface UploadSession {
  id: string; name: string; size: number; fingerprint: string; offset: number
  status: 'uploading' | 'completed'; media_id: string | null; job_id: string | null; message: string | null
}

export type Layout = 'original' | 'portrait-fit' | 'portrait-crop'
export type ClipDraft = Pick<Clip, 'title' | 'start' | 'end'>
export const isActive = (job: Job) => job.status === 'queued' || job.status === 'running'
export const ready = (health: Health | null) => Boolean(health?.ffmpeg_ready && health.ffprobe_ready && health.model_ready && health.worker_ready)
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  if (minutes >= 60) return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  return `${minutes}:${String(total % 60).padStart(2, '0')}`
}
export function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  return `${(bytes / 1e6).toFixed(1)} MB`
}
export function validateDraft(draft: ClipDraft, duration: number): string | null {
  if (!draft.title.trim()) return 'Give this clip a title.'
  if (![draft.start, draft.end].every(Number.isFinite)) return 'Enter valid times in seconds.'
  if (draft.start < 0 || draft.end <= draft.start || draft.end > duration + 0.01) return 'Choose a start and end within the video.'
  if (draft.end - draft.start > 180) return 'Clips can be at most 180 seconds long.'
  return null
}
