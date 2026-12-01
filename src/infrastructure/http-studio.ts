import type { StudioGateway } from '../application/studio-gateway'
import type { Clip, ClipDraft, Health, Job, Layout, Media, Segment } from '../domain/models'

function errorMessage(data: unknown, status: number): string {
  const detail = (data as { detail?: unknown })?.detail
  return typeof detail === 'string' ? detail : status === 413 ? 'This video exceeds the upload limit.' : `Request failed (${status}). Please try again.`
}

export class HttpStudio implements StudioGateway {
  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    let response: Response
    try {
      response = await fetch(`/api/v1${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Clip-Request': '1' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      })
    } catch {
      throw new Error('Cannot reach the local backend. Start it on port 8000 and try again.')
    }
    if (!response.ok) {
      const data = await response.json().catch(() => null)
      throw new Error(errorMessage(data, response.status))
    }
    return response.status === 204 ? undefined as T : response.json() as Promise<T>
  }

  health = () => this.request<Health>('/health')
  media = () => this.request<Media[]>('/media')
  jobs = () => this.request<Job[]>('/jobs')
  transcript = (id: string) => this.request<Segment[]>(`/media/${id}/transcript`)
  clips = (id: string) => this.request<Clip[]>(`/media/${id}/clips`)
  analyze = (id: string, language: string, target: number) => this.request<Job>(`/media/${id}/analyze`, 'POST', { language, target })
  cancel = (id: string) => this.request<Job>(`/jobs/${id}/cancel`, 'POST')
  editClip = (id: string, draft: ClipDraft) => this.request<Clip>(`/clips/${id}`, 'PATCH', draft)
  addClip = (id: string, draft: ClipDraft) => this.request<Clip>(`/media/${id}/clips`, 'POST', draft)
  exportClip = (id: string, layout: Layout, captions: boolean) => this.request<Job>(`/clips/${id}/export`, 'POST', { layout, captions })
  deleteMedia = (id: string) => this.request<void>(`/media/${id}`, 'DELETE')

  upload(file: File, progress: (percent: number) => void, signal: AbortSignal): Promise<Media> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      const abort = () => xhr.abort()
      const clean = () => signal.removeEventListener('abort', abort)
      xhr.open('POST', `/api/v1/media?${new URLSearchParams({ filename: file.name })}`)
      xhr.setRequestHeader('Content-Type', 'application/octet-stream')
      xhr.setRequestHeader('X-Clip-Request', '1')
      xhr.timeout = 30 * 60 * 1000
      xhr.upload.onprogress = event => {
        if (event.lengthComputable) progress(Math.min(99, Math.round(event.loaded / event.total * 100)))
      }
      xhr.onload = () => {
        clean()
        let data: unknown
        try { data = JSON.parse(xhr.responseText) } catch { data = null }
        if (xhr.status >= 200 && xhr.status < 300 && data) { progress(100); resolve(data as Media) }
        else reject(new Error(errorMessage(data, xhr.status)))
      }
      xhr.onerror = () => { clean(); reject(new Error('Upload connection lost. Check the local backend and try again.')) }
      xhr.ontimeout = () => { clean(); reject(new Error('Upload timed out. Try a smaller video.')) }
      xhr.onabort = () => { clean(); reject(new DOMException('Upload canceled.', 'AbortError')) }
      signal.addEventListener('abort', abort)
      if (signal.aborted) { clean(); reject(new DOMException('Upload canceled.', 'AbortError')); return }
      xhr.send(file)
    })
  }
}
