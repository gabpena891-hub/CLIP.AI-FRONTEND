import type { Clip, ClipDraft, Health, Job, Layout, Media, TranscriptPage, UploadOptions, UploadSession } from '../domain/models'

// The UI depends on this port. HTTP lives in the infrastructure adapter.
export interface StudioGateway {
  health(): Promise<Health>
  media(): Promise<Media[]>
  jobs(): Promise<Job[]>
  transcript(mediaId: string, offset?: number, query?: string): Promise<TranscriptPage>
  clips(mediaId: string): Promise<Clip[]>
  upload(file: File, progress: (percent: number, stage?: string) => void, signal: AbortSignal, options: UploadOptions): Promise<Media>
  pendingUploads(): Promise<UploadSession[]>
  discardUpload(id: string): Promise<void>
  analyze(id: string, language: string, target: number, count: number): Promise<Job>
  rerank(id: string, target: number, count: number): Promise<Job>
  selectClip(id: string, selected: boolean): Promise<Clip>
  exportSelected(id: string, layout: Layout, captions: boolean): Promise<Job[]>
  cancel(id: string): Promise<Job>
  editClip(id: string, draft: ClipDraft): Promise<Clip>
  addClip(mediaId: string, draft: ClipDraft): Promise<Clip>
  exportClip(id: string, layout: Layout, captions: boolean): Promise<Job>
  deleteMedia(id: string): Promise<void>
}
