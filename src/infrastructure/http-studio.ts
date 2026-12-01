import type { StudioGateway } from '../application/studio-gateway'
import type { Clip, ClipDraft, Health, Job, Layout, Media, TranscriptPage, UploadOptions, UploadSession } from '../domain/models'

class ApiError extends Error { constructor(message: string, readonly status: number) { super(message) } }
function errorMessage(data: unknown, status: number): string {
  const detail = (data as { detail?: unknown })?.detail
  return typeof detail === 'string' ? detail : status === 413 ? 'This video exceeds the upload limit.' : `Request failed (${status}). Please try again.`
}
async function sha256(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}
export async function fileFingerprint(file: File): Promise<string> {
  const edge = 1024 ** 2
  return sha256(new Blob([file.slice(0, edge), file.slice(Math.max(0, file.size - edge)),
    file.name, String(file.size), String(file.lastModified)]))
}

export class HttpStudio implements StudioGateway {
  private async request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
    let response: Response
    try {
      response = await fetch(`/api/v1${path}`, {
        method, headers: { 'Content-Type': 'application/json', 'X-Clip-Request': '1' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60_000)]) : AbortSignal.timeout(60_000),
      })
    } catch (e) {
      if (signal?.aborted) throw new DOMException('Upload paused.', 'AbortError')
      throw new Error(`Cannot reach the local backend. Start or restart it on port 8000. ${(e as Error).name === 'TimeoutError' ? 'The request timed out.' : ''}`)
    }
    if (!response.ok) throw new ApiError(errorMessage(await response.json().catch(() => null), response.status), response.status)
    return response.status === 204 ? undefined as T : response.json() as Promise<T>
  }

  health = () => this.request<Health>('/health')
  media = () => this.request<Media[]>('/media')
  jobs = () => this.request<Job[]>('/jobs')
  transcript = (id: string, offset = 0, query = '') => this.request<TranscriptPage>(`/media/${id}/transcript-page?${new URLSearchParams({ offset: String(offset), limit: '100', q: query })}`)
  clips = (id: string) => this.request<Clip[]>(`/media/${id}/clips`)
  analyze = (id: string, language: string, target: number, count: number) => this.request<Job>(`/media/${id}/analyze`, 'POST', { language, target, count })
  rerank = (id: string, target: number, count: number) => this.request<Job>(`/media/${id}/rerank`, 'POST', { target, count })
  selectClip = (id: string, selected: boolean) => this.request<Clip>(`/clips/${id}/selection`, 'PATCH', { selected })
  exportSelected = (id: string, layout: Layout, captions: boolean) => this.request<Job[]>(`/media/${id}/export-selected`, 'POST', { layout, captions })
  cancel = (id: string) => this.request<Job>(`/jobs/${id}/cancel`, 'POST')
  editClip = (id: string, draft: ClipDraft) => this.request<Clip>(`/clips/${id}`, 'PATCH', draft)
  addClip = (id: string, draft: ClipDraft) => this.request<Clip>(`/media/${id}/clips`, 'POST', draft)
  exportClip = (id: string, layout: Layout, captions: boolean) => this.request<Job>(`/clips/${id}/export`, 'POST', { layout, captions })
  deleteMedia = (id: string) => this.request<void>(`/media/${id}`, 'DELETE')
  pendingUploads = async () => {
    try { return await this.request<UploadSession[]>('/uploads') }
    catch (error) {
      if (error instanceof ApiError && error.status === 404) throw new Error('Your backend is an older version. Restart it to enable stream uploads.')
      throw error
    }
  }
  discardUpload = (id: string) => this.request<void>(`/uploads/${id}`, 'DELETE')

  private async retry<T>(operation: () => Promise<T>, signal: AbortSignal): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted()
      try { return await operation() }
      catch (e) {
        if (signal.aborted) throw new DOMException('Upload paused.', 'AbortError')
        if (attempt >= 2 || (e instanceof ApiError && e.status < 500 && e.status !== 409)) throw e
        await new Promise<void>((resolve, reject) => {
          const abort = () => { clearTimeout(timer); reject(new DOMException('Upload paused.', 'AbortError')) }
          const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, 500 * (attempt + 1))
          signal.addEventListener('abort', abort, { once: true })
        })
      }
    }
  }

  async upload(file: File, progress: (percent: number, stage?: string) => void,
               signal: AbortSignal, options: UploadOptions): Promise<Media> {
    progress(0, 'Checking file identity')
    const fingerprint = await fileFingerprint(file)
    signal.throwIfAborted()
    const pending = await this.pendingUploads()
    let session = options.resume_id ? pending.find(s => s.id === options.resume_id) : pending.find(s => s.fingerprint === fingerprint)
    const saved = localStorage.getItem('clip-ai-last-upload')
    if (!session && !options.resume_id && saved) {
      try {
        const previous = await this.request<UploadSession>(`/uploads/${saved}`)
        if (previous.fingerprint === fingerprint && (previous.status !== 'completed' || previous.media_id)) session = previous
      } catch (e) { if (!(e instanceof ApiError && e.status === 404)) throw e }
    }
    if (options.resume_id && !session) throw new Error('That upload is no longer pending. Refresh the library.')
    if (session && (session.fingerprint !== fingerprint || session.size !== file.size)) {
      throw new Error('This is a different file. Select the original recording to resume.')
    }
    if (!session) session = await this.request<UploadSession>('/uploads', 'POST', {
      filename: file.name, size: file.size, fingerprint, auto_analyze: options.auto_analyze,
      language: options.language, target: options.target, count: options.count,
    }, signal)
    const id = session.id
    localStorage.setItem('clip-ai-last-upload', id)
    if (session.status === 'uploading') {
      const receipts = await this.request<{ offset: number; size: number; sha256: string }[]>(`/uploads/${id}/chunks`, 'GET', undefined, signal)
      for (const receipt of receipts) {
        signal.throwIfAborted()
        progress(Math.round(session.offset / file.size * 99), 'Verifying previously saved chunks')
        if (await sha256(file.slice(receipt.offset, receipt.offset + receipt.size)) !== receipt.sha256) {
          throw new Error('Previously saved bytes differ from this file. Select the unchanged original or discard the session.')
        }
      }
      const health = await this.health()
      const chunkBytes = Math.min(16 * 1024 ** 2, health.upload_chunk_bytes ?? 16 * 1024 ** 2)
      let offset = session.offset
      while (offset < file.size) {
        signal.throwIfAborted()
        const chunk = file.slice(offset, Math.min(file.size, offset + chunkBytes))
        const checksum = await sha256(chunk)
        session = await this.retry(async () => {
          const response = await fetch(`/api/v1/uploads/${id}`, {
            method: 'PATCH', body: chunk,
            headers: { 'Content-Type': 'application/octet-stream', 'X-Clip-Request': '1',
              'Upload-Offset': String(offset), 'X-Chunk-SHA256': checksum },
            signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
          })
          if (!response.ok) throw new ApiError(errorMessage(await response.json().catch(() => null), response.status), response.status)
          return response.json() as Promise<UploadSession>
        }, signal)
        if (session.offset <= offset || session.offset > file.size) throw new Error('The backend returned an invalid upload offset.')
        offset = session.offset
        progress(Math.min(99, Math.round(offset / file.size * 99)), 'Saving video locally')
      }
      progress(99, 'Validating your completed video')
      session = await this.retry(() => this.request<UploadSession>(`/uploads/${id}/complete`, 'POST', undefined, signal), signal)
    }
    if (!session.media_id) throw new Error('The completed video is no longer available. Refresh the library.')
    const media = await this.request<Media>(`/media/${session.media_id}`)
    localStorage.removeItem('clip-ai-last-upload')
    progress(100, session.message ?? 'Video saved')
    return media
  }
}
