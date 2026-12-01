// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { StudioGateway } from '../application/studio-gateway'
import type { Clip, Health, Job, Media } from '../domain/models'
import { Studio } from './Studio'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
})
afterEach(cleanup)

const healthy: Health = { status: 'ok', version: '0.1.0', device: 'cpu', ffmpeg_ready: true,
  ffprobe_ready: true, model_ready: true, worker_ready: true, free_disk_bytes: 10 * 1024 ** 3,
  max_upload_bytes: 1024 ** 3, max_duration_seconds: 7200 }
const video: Media = { id: 'video-1', name: 'My story.mp4', size: 1000, duration: 60,
  width: 1280, height: 720, created_at: '2026-12-01T10:00:00Z', status: 'uploaded',
  language: null, source_url: '/api/v1/media/video-1/source' }
const suggested: Clip = { id: 'clip-1', media_id: video.id, title: 'A useful moment',
  start: 1, end: 20, score: 90, reason: 'Speech-based suggestion', export_job_id: null }

function fakeGateway(initial: Media[] = [], initialClips: Clip[] = []) {
  let media = [...initial]
  let clips: Clip[] = [...initialClips]
  const gateway: StudioGateway = {
    health: vi.fn(async () => healthy), media: vi.fn(async () => media), jobs: vi.fn(async () => []),
    transcript: vi.fn(async () => ({ items: [], total: 0, offset: 0, limit: 100 })), clips: vi.fn(async () => clips),
    pendingUploads: vi.fn(async () => []), discardUpload: vi.fn(async () => {}),
    rerank: vi.fn(async () => ({} as Job)),
    selectClip: vi.fn(async (id, selected) => { clips = clips.map(c => c.id === id ? { ...c, selected } : c); return clips.find(c => c.id === id)! }),
    exportSelected: vi.fn(async () => []),
    upload: vi.fn(async (_, progress) => { progress(100); media = [video]; return video }),
    analyze: vi.fn(async () => ({ id: 'job-1', media_id: video.id, kind: 'analyze', status: 'queued' } as Job)),
    cancel: vi.fn(async () => ({} as Job)),
    editClip: vi.fn(async (id, draft) => { clips = [{ ...suggested, ...draft, id }]; return clips[0] }),
    addClip: vi.fn(async (_, draft) => { clips = [{ ...suggested, ...draft }]; return clips[0] }),
    exportClip: vi.fn(async () => ({} as Job)),
    deleteMedia: vi.fn(async () => { media = []; clips = [] }),
  }
  return gateway
}

describe('Studio user flows', () => {
  it('shows an honest empty library and local engine readiness', async () => {
    render(<Studio gateway={fakeGateway()} />)
    expect(await screen.findByText('Your next story starts here')).toBeDefined()
    expect(screen.getByRole('button', { name: /Local engine ready/ })).toBeDefined()
    expect(screen.queryByText('My story.mp4')).toBeNull()
  })

  it('uploads through the injected gateway and selects the real result', async () => {
    const gateway = fakeGateway()
    render(<Studio gateway={gateway} />)
    await screen.findByText('Your next story starts here')
    const file = new File(['video bytes'], 'My story.mp4', { type: 'video/mp4' })
    fireEvent.change(screen.getByLabelText('Choose a video file'), { target: { files: [file] } })
    await screen.findByRole('heading', { name: 'My story.mp4' })
    expect(gateway.upload).toHaveBeenCalledWith(file, expect.any(Function), expect.any(AbortSignal), expect.objectContaining({ auto_analyze: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Create clips' }))
    await waitFor(() => expect(gateway.analyze).toHaveBeenCalledWith('video-1', 'auto', 60, 20))
  })

  it('validates a custom clip before saving and displays the saved result', async () => {
    const gateway = fakeGateway([video])
    render(<Studio gateway={gateway} />)
    await screen.findByRole('heading', { name: 'My story.mp4' })
    fireEvent.click(screen.getByRole('button', { name: /Custom clip/ }))
    fireEvent.change(screen.getByLabelText('End (seconds)'), { target: { value: '90' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Save clip' }).closest('form')!)
    expect(await screen.findByText('Choose a start and end within the video.')).toBeDefined()
    expect(gateway.addClip).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('End (seconds)'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save clip' }))
    await waitFor(() => expect(gateway.addClip).toHaveBeenCalledWith('video-1', { title: 'Custom clip', start: 0, end: 20 }))
    await screen.findByRole('button', { name: 'Render' })
    fireEvent.click(screen.getByRole('button', { name: 'Render' }))
    await waitFor(() => expect(gateway.exportClip).toHaveBeenCalledWith('clip-1', 'portrait-fit', false))
  })

  it('requires an explicit UI deletion confirmation and returns to an empty library', async () => {
    const gateway = fakeGateway([video])
    render(<Studio gateway={gateway} />)
    await screen.findByRole('heading', { name: 'My story.mp4' })
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected video' }))
    expect(gateway.deleteMedia).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }))
    await screen.findByText('Your next story starts here')
    expect(gateway.deleteMedia).toHaveBeenCalledWith('video-1')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('reports an offline backend without inventing a working engine', async () => {
    const gateway = fakeGateway()
    gateway.health = vi.fn(async () => { throw new Error('Local backend is offline.') })
    render(<Studio gateway={gateway} />)
    expect(await screen.findByRole('alert')).toBeDefined()
    expect(screen.getByRole('button', { name: /Backend offline/ })).toBeDefined()
    expect(screen.queryByText('My story.mp4')).toBeNull()
  })

  it('persists highlight selection through the gateway and renders the selected batch', async () => {
    const gateway = fakeGateway([{ ...video, status: 'ready', transcript_count: 1 }], [suggested])
    render(<Studio gateway={gateway} />)
    const checkbox = await screen.findByLabelText('Select A useful moment')
    fireEvent.click(checkbox)
    await screen.findByText('1 selected')
    fireEvent.click(screen.getByRole('button', { name: 'Render selected' }))
    await waitFor(() => expect(gateway.exportSelected).toHaveBeenCalledWith('video-1', 'portrait-fit', true))
    fireEvent.click(screen.getByRole('button', { name: 'Rerank suggestions' }))
    await waitFor(() => expect(gateway.rerank).toHaveBeenCalledWith('video-1', 60, 20))
  })

  it('requests transcript pages and resets pagination when searching', async () => {
    const gateway = fakeGateway([{ ...video, duration: 14400, status: 'ready', transcript_count: 250 }])
    gateway.transcript = vi.fn(async (_, offset = 0) => ({ items: [{ start: offset * 30, end: offset * 30 + 2,
      text: `Page at ${offset}`, words: [] }], total: 250, offset, limit: 100 }))
    render(<Studio gateway={gateway} />)
    await screen.findByRole('heading', { name: 'My story.mp4' })
    fireEvent.click(screen.getByRole('tab', { name: 'Transcript' }))
    await screen.findByText('Page at 0')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('Page at 100')
    expect(gateway.transcript).toHaveBeenCalledWith('video-1', 100, '')
    fireEvent.change(screen.getByLabelText('Search transcript'), { target: { value: 'payoff' } })
    await waitFor(() => expect(gateway.transcript).toHaveBeenCalledWith('video-1', 0, 'payoff'))
  })
})
