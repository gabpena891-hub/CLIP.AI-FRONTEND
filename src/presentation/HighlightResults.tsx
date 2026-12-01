import { Clapperboard, Download, MonitorPlay, Scissors, Subtitles } from 'lucide-react'
import { formatTime, isActive, type Clip, type Job, type Layout, type Media } from '../domain/models'

interface Props {
  media: Media; clips: Clip[]; jobs: Job[]; busy: boolean; analyzing: boolean; hasTranscript: boolean
  layout: Layout; captions: boolean
  preview: (start: number, end: number) => void; edit: (clip: Clip) => void
  select: (id: string, selected: boolean) => void; render: (id: string) => void; renderSelected: () => void
}

export function HighlightResults({ media, clips, jobs, busy, analyzing, hasTranscript,
  preview, edit, select, render, renderSelected }: Props) {
  const selectedCount = clips.filter(c => c.selected).length
  return <>
    {clips.length > 0 && <><div className="selection-toolbar"><span>{selectedCount} selected</span><button
      className="button primary small" disabled={busy || analyzing || selectedCount < 1 || selectedCount > 50}
      onClick={renderSelected}><Clapperboard size={15} />Render selected</button></div>
      <div className="candidate-timeline" aria-label="Suggested moments across the recording">
        {clips.map(clip => <button key={clip.id} title={`${clip.title} · ${formatTime(clip.start)}`}
          aria-label={`Preview ${clip.title} at ${formatTime(clip.start)}`} className={clip.selected ? 'chosen' : ''}
          style={{ left: `${clip.start / media.duration * 100}%`, width: `${(clip.end - clip.start) / media.duration * 100}%` }}
          onClick={() => preview(clip.start, clip.end)} />)}
      </div><div className="timeline-labels"><span>0:00</span><span>{formatTime(media.duration)}</span></div></>}
    <div className="clip-list">{clips.map((clip, index) => {
      const exported = jobs.find(j => j.id === clip.export_job_id && j.download_url)
      const exporting = jobs.some(j => j.kind === 'export' && isActive(j) && j.payload?.clip_id === clip.id)
      return <article className="clip-card" key={clip.id}>
        <label className="clip-select"><input type="checkbox" aria-label={`Select ${clip.title}`} checked={Boolean(clip.selected)}
          disabled={busy} onChange={e => select(clip.id, e.target.checked)} /><span>{index + 1}</span></label>
        <div className="clip-main"><h3>{clip.title}</h3><div className="clip-details"><span>{formatTime(clip.start)} – {formatTime(clip.end)}</span>
          <span>{Math.round((clip.end - clip.start) * 10) / 10}s</span><span>{clip.score > 0 ? `Rank score ${clip.score}` : 'Custom'}</span></div>
          <p>{clip.reason}</p>{Boolean(clip.evidence?.length) && <details className="evidence"><summary>Why this moment?</summary>
            {clip.evidence?.map((e, i) => <p key={i}><button className="text-button" onClick={() => preview(e.start, e.end)}>{formatTime(e.start)}</button> {e.detail}</p>)}
          </details>}
          <div className="clip-actions"><button className="text-button" onClick={() => preview(clip.start, clip.end)}><MonitorPlay size={14} />Preview</button>
            <button className="text-button" disabled={busy || analyzing || jobs.some(j => j.media_id === media.id && isActive(j))} onClick={() => edit(clip)}><Scissors size={14} />Edit timing</button>
            {hasTranscript && <a className="text-button" href={`/api/v1/clips/${clip.id}/captions`} download><Subtitles size={14} />SRT</a>}</div>
        </div><div className="clip-export"><button className="button secondary small" disabled={busy || analyzing || exporting} onClick={() => render(clip.id)}>
          <Clapperboard size={15} />{exporting ? 'Queued' : 'Render'}</button>
          {exported?.download_url && <a className="download-link" href={exported.download_url} download><Download size={14} />Download MP4</a>}</div>
      </article>
    })}</div>
    {!clips.length && <div className="result-empty"><Scissors size={24} /><strong>{media.status === 'ready' ? 'No speech-based suggestions' : 'Your clips will appear here'}</strong>
      <p>{media.status === 'ready' ? 'Create a custom clip with your own start and end times.' : 'Analyze this video, or make a custom clip to get started.'}</p></div>}
    {clips.length > 0 && <p className="suggestion-note">Ranks use transcript context and audio-energy cues. They are not humor probabilities, laughter detection, or virality predictions. Review the setup and payoff before choosing.</p>}
  </>
}
