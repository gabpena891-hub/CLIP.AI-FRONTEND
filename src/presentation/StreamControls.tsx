import { Play, Trash2 } from 'lucide-react'
import { formatBytes, type UploadSession } from '../domain/models'

export function PendingUploads({ sessions, busy, resume, discard }: { sessions: UploadSession[]; busy: boolean;
  resume: (id: string) => void; discard: (session: UploadSession) => void }) {
  if (!sessions.length) return null
  return <section className="pending-uploads" aria-label="Pending uploads"><h2>Saved uploads</h2>
    <p>Reselect the unchanged recording to resume. Its original analysis options are retained.</p>
    {sessions.map(session => <div className="pending-upload" key={session.id}><div><strong>{session.name}</strong>
      <small>{formatBytes(session.offset)} of {formatBytes(session.size)} saved</small></div>
      <button className="button secondary small" disabled={busy} onClick={() => resume(session.id)}><Play size={14} />Resume</button>
      <button className="icon-button danger" disabled={busy} aria-label={`Discard upload ${session.name}`} onClick={() => discard(session)}><Trash2 size={16} /></button>
    </div>)}</section>
}

export function UploadControls({ automatic, setAutomatic, disabled }: { automatic: boolean; setAutomatic: (value: boolean) => void; disabled: boolean }) {
  return <div className="upload-options"><label className="checkbox-label"><input type="checkbox" checked={automatic}
    disabled={disabled} onChange={event => setAutomatic(event.target.checked)} />Analyze automatically after upload</label>
    <span>Funny moments &amp; conversations · pause and resume supported</span></div>
}
