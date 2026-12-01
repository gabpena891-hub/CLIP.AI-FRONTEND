import type { Clip, ClipDraft, Health, Job, Layout, Media, Segment } from '../domain/models'

// The UI depends on this port. HTTP lives in the infrastructure adapter.
export interface StudioGateway {
  health(): Promise<Health>
  media(): Promise<Media[]>
  jobs(): Promise<Job[]>
  transcript(mediaId: string): Promise<Segment[]>
  clips(mediaId: string): Promise<Clip[]>
  upload(file: File, progress: (percent: number) => void, signal: AbortSignal): Promise<Media>
  analyze(id: string, language: string, target: number): Promise<Job>
  cancel(id: string): Promise<Job>
  editClip(id: string, draft: ClipDraft): Promise<Clip>
  addClip(mediaId: string, draft: ClipDraft): Promise<Clip>
  exportClip(id: string, layout: Layout, captions: boolean): Promise<Job>
  deleteMedia(id: string): Promise<void>
}
