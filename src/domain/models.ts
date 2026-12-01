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
}

export interface Job {
  id: string
  media_id: string
  kind: 'analyze' | 'export'
  status: 'queued' | 'running' | 'completed' | 'failed' | 'canceled' | 'interrupted'
  stage: string
  progress: number
  message: string | null
  cancel_requested: boolean
  created_at: string
  download_url: string | null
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
}

export type Layout = 'original' | 'portrait-fit' | 'portrait-crop'
export type ClipDraft = Pick<Clip, 'title' | 'start' | 'end'>
export const isActive = (job: Job) => job.status === 'queued' || job.status === 'running'
export const ready = (health: Health | null) => Boolean(health?.ffmpeg_ready && health.ffprobe_ready && health.model_ready && health.worker_ready)
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  return `${minutes}:${String(total % 60).padStart(2, '0')}`
}
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}
export function validateDraft(draft: ClipDraft, duration: number): string | null {
  if (!draft.title.trim()) return 'Give this clip a title.'
  if (![draft.start, draft.end].every(Number.isFinite)) return 'Enter valid times in seconds.'
  if (draft.start < 0 || draft.end <= draft.start || draft.end > duration + 0.01) return 'Choose a start and end within the video.'
  if (draft.end - draft.start > 180) return 'Clips can be at most 180 seconds long.'
  return null
}
