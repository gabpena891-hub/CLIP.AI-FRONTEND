import { Search, Subtitles } from 'lucide-react'
import { formatTime, type Segment } from '../domain/models'

export function TranscriptBrowser({ segments, total, offset, query, loading, setOffset, setQuery, preview, analyzed }: {
  segments: Segment[]; total: number; offset: number; query: string; loading: boolean; analyzed: boolean
  setOffset: (n: number) => void; setQuery: (q: string) => void; preview: (start: number, end: number) => void
}) {
  return <><div className="search-box transcript-search"><Search size={17} /><input aria-label="Search transcript" placeholder="Search the full transcript"
    maxLength={200} value={query} onChange={e => { setOffset(0); setQuery(e.target.value) }} /></div>
    <div className="transcript-list">{segments.map((segment, index) => <button key={`${offset}-${index}`} onClick={() => preview(segment.start, segment.end)}>
      <time>{formatTime(segment.start)}</time><span>{segment.text}</span></button>)}
      {!segments.length && <div className="result-empty"><Subtitles size={25} /><strong>{query ? 'No matching speech' : 'No transcript yet'}</strong>
        <p>{query ? 'Try another word or clear the search.' : analyzed ? 'No speech was detected in this video.' : 'Analyze your video to create a timestamped transcript.'}</p></div>}
    </div><div className="transcript-pagination"><button className="button secondary small" disabled={loading || offset === 0} onClick={() => setOffset(Math.max(0, offset - 100))}>Previous</button>
      <span>{total ? `${offset + 1}–${Math.min(offset + 100, total)} of ${total}` : '0 segments'}</span>
      <button className="button secondary small" disabled={loading || offset + 100 >= total} onClick={() => setOffset(offset + 100)}>Next</button></div></>
}
