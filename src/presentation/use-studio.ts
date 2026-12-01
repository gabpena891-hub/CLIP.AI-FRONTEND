import { useCallback, useEffect, useRef, useState } from 'react'
import type { StudioGateway } from '../application/studio-gateway'
import { isActive, type Clip, type Health, type Job, type Media, type Segment, type UploadOptions, type UploadSession } from '../domain/models'

export function useStudio(gateway: StudioGateway) {
  const [media, setMedia] = useState<Media[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [health, setHealth] = useState<Health | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [clips, setClips] = useState<Clip[]>([])
  const [segments, setSegments] = useState<Segment[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState<number | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [pendingUploads, setPendingUploads] = useState<UploadSession[]>([])
  const [uploadStage, setUploadStage] = useState('')
  const [transcriptOffset, setTranscriptOffset] = useState(0)
  const [transcriptQuery, setTranscriptQuery] = useState('')
  const [transcriptTotal, setTranscriptTotal] = useState(0)
  const uploadController = useRef<AbortController | null>(null)
  const selectionRef = useRef(selectedId)
  selectionRef.current = selectedId
  const revision = useRef(0)

  const refresh = useCallback(async () => {
    const [h, m, j, u] = await Promise.all([gateway.health(), gateway.media(), gateway.jobs(), gateway.pendingUploads()])
    setHealth(h); setMedia(m); setJobs(j); setPendingUploads(u)
    setSelectedId(old => old && m.some(item => item.id === old) ? old : m[0]?.id ?? null)
    setLoading(false)
  }, [gateway])

  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const [h, m, j, u] = await Promise.all([gateway.health(), gateway.media(), gateway.jobs(), gateway.pendingUploads()])
        if (!alive) return
        setHealth(h); setMedia(m); setJobs(j); setPendingUploads(u)
        setSelectedId(old => old && m.some(item => item.id === old) ? old : m[0]?.id ?? null)
      } catch (e) {
        if (alive) { setHealth(null); setError((e as Error).message) }
      } finally {
        if (alive) { setLoading(false); timer = setTimeout(poll, 1800) }
      }
    }
    void poll()
    return () => { alive = false; clearTimeout(timer); uploadController.current?.abort() }
  }, [gateway])

  // Only reload potentially large transcripts when the selection or completed jobs change.
  const finished = jobs.filter(j => j.media_id === selectedId && !isActive(j)).map(j => `${j.id}:${j.status}`).join(',')
  const reloadDetails = useCallback(async () => {
    const id = selectionRef.current
    const ticket = ++revision.current
    if (!id) { setClips([]); setSegments([]); return }
    setDetailLoading(true)
    try {
      const [c, s] = await Promise.all([gateway.clips(id), gateway.transcript(id, transcriptOffset, transcriptQuery)])
      if (ticket === revision.current && id === selectionRef.current) { setClips(c); setSegments(s.items); setTranscriptTotal(s.total) }
    } catch (e) { if (ticket === revision.current) setError((e as Error).message) }
    finally { if (ticket === revision.current) setDetailLoading(false) }
  }, [gateway, transcriptOffset, transcriptQuery])
  useEffect(() => { setTranscriptOffset(0); setTranscriptQuery('') }, [selectedId])
  useEffect(() => {
    setClips([]); setSegments([])
    void reloadDetails()
    return () => { revision.current++ }
  }, [selectedId, finished, reloadDetails])

  const upload = async (file: File, options: UploadOptions) => {
    if (uploadController.current) return
    if (!/\.(mp4|mov|mkv|webm|m4v|avi)$/i.test(file.name)) { setError('Choose an MP4, MOV, MKV, WebM, M4V, or AVI video.'); return }
    if (health && file.size > health.max_upload_bytes) { setError('This video exceeds your local upload limit.'); return }
    const controller = new AbortController()
    uploadController.current = controller
    setError(null); setUploading(0)
    try {
      const item = await gateway.upload(file, (percent, stage) => { setUploading(percent); if (stage) setUploadStage(stage) }, controller.signal, options)
      await refresh()
      setSelectedId(item.id)
    } catch (e) { if ((e as Error).name !== 'AbortError') setError((e as Error).message) }
    finally { setUploading(null); uploadController.current = null; void refresh().catch(() => {}) }
  }

  return {
    media, jobs, health, selectedId, setSelectedId, selected: media.find(m => m.id === selectedId),
    clips, segments, error, setError, loading, uploading, upload, uploadStage, pendingUploads,
    transcriptOffset, setTranscriptOffset, transcriptQuery, setTranscriptQuery, transcriptTotal,
    cancelUpload: () => uploadController.current?.abort(), detailLoading, refresh, reloadDetails,
  }
}
