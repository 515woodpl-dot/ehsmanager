import { useEffect, useRef, useState } from 'react'
import { T, C } from '../lib/tokens'
import { pibase } from '../lib/pibase'
import { authedFetch, authedJson } from '../lib/authedFetch'
import { askConfirm } from './UI'

// PDFs and photos saved on a client: purchase invoices, receipts, contracts.
// Stored privately on the server; opened through a link that expires in 10 minutes.
const KINDS = ['Invoice', 'Receipt', 'Contract', 'Other']
const CATEGORIES = ['Domain', 'Hosting', 'Business email', 'Email API', 'Template', 'Payments', 'Software', 'Other']
const CHUNK = 512 * 1024
const MAX = 25 * 1024 * 1024
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16) }))
const sizeLabel = n => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
const dateLabel = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export function ClientFiles({ client, toast }) {
  const [files, setFiles] = useState(null) // null = loading, 'error' = could not load
  const [kind, setKind] = useState('Invoice')
  const [category, setCategory] = useState('Domain')
  const [filter, setFilter] = useState('All')
  const [editing, setEditing] = useState(null) // { id, name, kind, category, note }
  const [note, setNote] = useState('')
  const [progress, setProgress] = useState(null) // { name, pct }
  const input = useRef(null)

  const load = async () => {
    const { data, error } = await pibase.from('client_files').select('id, name, kind, category, mime, size, note, created_at').eq('client_id', client.id).order('created_at', { ascending: false })
    setFiles(error ? 'error' : data || [])
  }
  useEffect(() => { setFiles(null); load() }, [client.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const uploadOne = async file => {
    if (file.size > MAX) throw new Error(`${file.name} is too large (max 25 MB)`)
    const total = Math.max(1, Math.ceil(file.size / CHUNK)), upload = uuid()
    for (let i = 0; i < total; i++) {
      setProgress({ name: file.name, pct: Math.round(i / total * 100) })
      const query = new URLSearchParams({ upload, i: String(i), n: String(total), clientId: client.id, name: file.name, kind, category, note })
      const response = await authedFetch(`/api/client-file-upload?${query}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file.slice(i * CHUNK, (i + 1) * CHUNK) })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || `Could not upload ${file.name}`)
    }
  }
  const onPick = async event => {
    const picked = [...(event.target.files || [])]
    event.target.value = ''
    if (!picked.length) return
    let saved = 0
    for (const file of picked) {
      try { await uploadOne(file); saved++ } catch (error) { toast(error.message); break }
    }
    setProgress(null)
    if (saved) { toast(saved === 1 ? 'File saved' : `${saved} files saved`); setNote(''); load() }
  }

  const saveEdit = async () => {
    const name = editing.name.trim().slice(0, 120)
    if (!name) { toast('Give the file a name'); return }
    const changes = { name, kind: editing.kind, category: editing.category, note: editing.note.trim().slice(0, 300) || null }
    const { error } = await pibase.from('client_files').update(changes).eq('id', editing.id)
    if (error) { toast('Could not save the changes. Please try again.'); return }
    setFiles(list => list.map(f => f.id === editing.id ? { ...f, ...changes } : f))
    setEditing(null); toast('File updated')
  }

  const openFile = async file => {
    // Open the tab first so phones don't block it, then point it at the file.
    const tab = window.open('', '_blank')
    try {
      const { url } = await authedJson('/api/client-file', { action: 'link', id: file.id })
      if (tab) tab.location.href = url; else window.location.assign(url)
    } catch (error) { tab?.close(); toast(error.message) }
  }
  const remove = async file => {
    if (!(await askConfirm(`Delete "${file.name}"? This cannot be undone.`, { confirmLabel: 'Delete', danger: true }))) return
    try { await authedJson('/api/client-file', { action: 'delete', id: file.id }); toast('File deleted'); load() } catch (error) { toast(error.message) }
  }

  return (
    <div className="client-files" style={{ marginTop: 26, paddingTop: 18, borderTop: `1px solid ${C.border}` }}>
      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint, marginBottom: 4 }}>Files</div>
      <div style={{ fontSize: 12.5, color: C.muted, marginBottom: 12, lineHeight: 1.45 }}>Save PDFs of purchases for this client, such as domain, hosting or software invoices and receipts. Only you can open them.</div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <select aria-label="Type of file" style={{ ...T.formInput, flex: '1 1 110px', fontSize: 16 }} value={kind} onChange={e => setKind(e.target.value)}>{KINDS.map(k => <option key={k} value={k}>{k}</option>)}</select>
        <select aria-label="Category" style={{ ...T.formInput, flex: '1 1 130px', fontSize: 16 }} value={category} onChange={e => setCategory(e.target.value)}>{CATEGORIES.map(k => <option key={k} value={k}>{k}</option>)}</select>
        <input aria-label="Note for the file" style={{ ...T.formInput, flex: '2 1 150px', fontSize: 16 }} placeholder="Note (optional), e.g. GoDaddy 2026" maxLength={300} value={note} onChange={e => setNote(e.target.value)} />
      </div>
      <input ref={input} type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,.pdf" onChange={onPick} style={{ display: 'none' }} data-testid="file-input" />
      <button type="button" style={{ ...T.btnPrimary, width: '100%', justifyContent: 'center', padding: '11px 14px' }} disabled={!!progress} onClick={() => input.current?.click()}>
        {progress ? `Uploading ${progress.name} · ${progress.pct}%` : 'Upload PDF or photo'}
      </button>

      <div style={{ marginTop: 14 }}>
        {files === null && <div style={{ fontSize: 13, color: C.muted }}>Loading…</div>}
        {files === 'error' && <div className="fin-note">Files need a one-time database update (<code>pibase-migration-010-client-files.sql</code>).</div>}
        {Array.isArray(files) && files.length === 0 && <div style={{ fontSize: 13, color: C.faint }}>No files yet.</div>}
        {Array.isArray(files) && files.length > 1 && (
          <select aria-label="Show category" style={{ ...T.formInput, fontSize: 16, marginBottom: 6 }} value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="All">All files ({files.length})</option>
            {CATEGORIES.filter(c => files.some(f => (f.category || 'Other') === c)).map(c => <option key={c} value={c}>{c} ({files.filter(f => (f.category || 'Other') === c).length})</option>)}
          </select>
        )}
        {Array.isArray(files) && files.filter(f => filter === 'All' || (f.category || 'Other') === filter).map(file => (
          <div key={file.id} className="client-file-row" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 0', borderTop: `1px solid ${C.border}` }}>
            <div aria-hidden="true" style={{ width: 34, height: 40, borderRadius: 6, background: C.surface3, color: C.muted, fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{file.mime === 'application/pdf' ? 'PDF' : 'IMG'}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <button type="button" onClick={() => openFile(file)} style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: 14, fontWeight: 500, color: C.text, textAlign: 'left', cursor: 'pointer', wordBreak: 'break-word' }}>{file.name}</button>
              <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{[file.category && file.category !== 'Other' ? file.category : null, file.kind, sizeLabel(file.size), dateLabel(file.created_at)].filter(Boolean).join(' · ')}</div>
              {file.note && editing?.id !== file.id && <div style={{ fontSize: 12.5, color: C.text, marginTop: 3, wordBreak: 'break-word' }}>{file.note}</div>}
              {editing?.id === file.id && (
                <div style={{ marginTop: 8, padding: 10, background: C.surface2, borderRadius: 10, border: `1px solid ${C.border}`, display: 'grid', gap: 8 }}>
                  <input aria-label="File name" style={{ ...T.formInput, fontSize: 16 }} value={editing.name} maxLength={120} onChange={e => setEditing({ ...editing, name: e.target.value })} />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <select aria-label="Type" style={{ ...T.formInput, flex: '1 1 110px', fontSize: 16 }} value={editing.kind} onChange={e => setEditing({ ...editing, kind: e.target.value })}>{KINDS.map(k => <option key={k} value={k}>{k}</option>)}</select>
                    <select aria-label="Category of file" style={{ ...T.formInput, flex: '1 1 130px', fontSize: 16 }} value={editing.category} onChange={e => setEditing({ ...editing, category: e.target.value })}>{CATEGORIES.map(k => <option key={k} value={k}>{k}</option>)}</select>
                  </div>
                  <input aria-label="Note" style={{ ...T.formInput, fontSize: 16 }} placeholder="Note (optional)" value={editing.note} maxLength={300} onChange={e => setEditing({ ...editing, note: e.target.value })} />
                  <div style={{ display: 'flex', gap: 8 }}><button type="button" style={T.btnPrimary} onClick={saveEdit}>Save</button><button type="button" style={T.btn} onClick={() => setEditing(null)}>Cancel</button></div>
                </div>
              )}
              <div style={{ display: 'flex', gap: 14, marginTop: 5 }}>
                <button type="button" style={linkBtn} onClick={() => openFile(file)}>Open</button>
                <button type="button" style={linkBtn} onClick={() => setEditing({ id: file.id, name: file.name, kind: file.kind || 'Other', category: file.category || 'Other', note: file.note || '' })} aria-label={`Edit ${file.name}`}>Rename / edit</button>
                <button type="button" style={linkBtn} onClick={() => remove(file)} aria-label={`Delete ${file.name}`}>Delete</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const linkBtn = { background: 'none', border: 'none', padding: 0, fontSize: 12, color: C.muted, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 2 }
