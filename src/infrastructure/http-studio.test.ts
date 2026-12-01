import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createHash, webcrypto } from 'node:crypto'
import { HttpStudio, fileFingerprint } from './http-studio'
import type { UploadOptions, UploadSession } from '../domain/models'

const options: UploadOptions = { auto_analyze: true, language: 'auto', target: 60, count: 20 }
const digest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
beforeEach(() => {
  const saved = new Map<string, string>()
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) })
})
afterEach(() => vi.unstubAllGlobals())

async function backend(file: File, failAcknowledgment = false) {
  let session: UploadSession | null = null
  const receipts: { offset: number; size: number; sha256: string }[] = []
  const bytes: number[] = []
  let finalizeCalls = 0, analyses = 0
  const fingerprint = await fileFingerprint(file)
  const server = vi.fn(async (path: string, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? 'GET'
    if (path === '/api/v1/uploads' && method === 'GET') return response(session?.status === 'uploading' ? [session] : [])
    if (path === '/api/v1/health') return response({ upload_chunk_bytes: 4 })
    if (path === '/api/v1/uploads' && method === 'POST') {
      session = { id: 'upload-1', name: file.name, size: file.size, fingerprint, offset: 0, status: 'uploading', media_id: null, job_id: null, message: null }
      return response(session, 201)
    }
    if (path === '/api/v1/uploads/upload-1/chunks') return response(receipts)
    if (path === '/api/v1/uploads/upload-1' && method === 'GET') return response(session)
    if (path === '/api/v1/uploads/upload-1' && method === 'PATCH') {
      const data = new Uint8Array(await (init?.body as Blob).arrayBuffer())
      expect(data.length).toBeLessThanOrEqual(4)
      const headers = init?.headers as Record<string, string>
      expect(digest(data)).toBe(headers['X-Chunk-SHA256'])
      const offset = Number(headers['Upload-Offset'])
      if (offset === session!.offset) {
        bytes.push(...data)
        receipts.push({ offset, size: data.length, sha256: digest(data) })
        session = { ...session!, offset: offset + data.length }
      }
      if (failAcknowledgment) { failAcknowledgment = false; throw new TypeError('Connection lost after commit') }
      return response(session)
    }
    if (path.endsWith('/complete')) {
      finalizeCalls++
      if (session?.status !== 'completed') { analyses++; session = { ...session!, status: 'completed', media_id: 'video-1', job_id: 'job-1' } }
      return response(session)
    }
    if (path === '/api/v1/media/video-1') return response({ id: 'video-1', name: file.name })
    throw new Error(`Unexpected test request ${method} ${path}`)
  })
  vi.stubGlobal('fetch', server)
  return { server, bytes, receipts, calls: () => ({ finalizeCalls, analyses }) }
}

describe('resumable HTTP uploads', () => {
  it('sends bounded chunks, checks hashes, and retries a lost acknowledgment without duplicating bytes', async () => {
    const file = new File(['abcdefghijkl'], 'stream.mp4', { lastModified: 1 })
    const mock = await backend(file, true)
    const progress = vi.fn()
    const media = await new HttpStudio().upload(file, progress, new AbortController().signal, options)
    expect(media.id).toBe('video-1')
    expect(new TextDecoder().decode(new Uint8Array(mock.bytes))).toBe('abcdefghijkl')
    expect(mock.receipts).toHaveLength(3)
    expect(mock.calls()).toEqual({ finalizeCalls: 1, analyses: 1 })
    expect(localStorage.getItem('clip-ai-last-upload')).toBeNull()
    expect(progress).toHaveBeenLastCalledWith(100, 'Video saved')
  })

  it('rejects the wrong reselected recording before sending any new bytes', async () => {
    const original = new File(['abcdefghijkl'], 'stream.mp4', { lastModified: 1 })
    const mock = await backend(original)
    const fingerprint = await fileFingerprint(original)
    const normal = mock.server.getMockImplementation()!
    mock.server.mockImplementation(async (path, init) => {
      if (path === '/api/v1/uploads' && !init?.body) return response([{ id: 'upload-1', size: 12, fingerprint, offset: 4, status: 'uploading' }])
      return normal(path, init)
    })
    const wrong = new File(['different!!!'], 'stream.mp4', { lastModified: 1 })
    await expect(new HttpStudio().upload(wrong, vi.fn(), new AbortController().signal,
      { ...options, resume_id: 'upload-1' })).rejects.toThrow('different file')
    expect(mock.bytes).toHaveLength(0)
  })

  it('keeps a paused session and verifies committed bytes when the original file is reselected', async () => {
    const file = new File(['abcdefghijkl'], 'stream.mp4', { lastModified: 1 })
    const mock = await backend(file)
    const originalFetch = mock.server.getMockImplementation()!
    const controller = new AbortController()
    let pauseOnce = true
    mock.server.mockImplementation(async (path, init) => {
      const result = await originalFetch(path, init)
      if (pauseOnce && init?.method === 'PATCH') { pauseOnce = false; controller.abort(); throw new DOMException('Paused', 'AbortError') }
      return result
    })
    await expect(new HttpStudio().upload(file, vi.fn(), controller.signal, options)).rejects.toMatchObject({ name: 'AbortError' })
    expect(mock.bytes).toHaveLength(4)
    expect(localStorage.getItem('clip-ai-last-upload')).toBe('upload-1')
    const progress = vi.fn()
    await new HttpStudio().upload(file, progress, new AbortController().signal, { ...options, resume_id: 'upload-1' })
    expect(new TextDecoder().decode(new Uint8Array(mock.bytes))).toBe('abcdefghijkl')
    expect(progress).toHaveBeenCalledWith(expect.any(Number), 'Verifying previously saved chunks')
  })
})
