import { useEffect, useRef, useState } from 'react'
import { T, C } from '../lib/tokens'
import { authedJson } from '../lib/authedFetch'
import { checklistUid } from '../lib/checklist'

// API keys for one checklist step (as many as needed): publishable / secret
// keys, webhook secrets, tokens... Each value is encrypted on the server before
// it is saved and only comes back (with the passkey) when you tap Show or Copy.
// Stored on the step as item.keys = [{ id, name, cipher, hint, addedAt }].
const SUGGESTED = ['Publishable key', 'Secret key', 'Webhook secret', 'API key', 'Access token', 'Client ID', 'Client secret']
const hintOf = value => { const v = String(value).trim(); return v.length > 12 ? `${v.slice(0, 6)}…${v.slice(-4)}` : '' } // enough to tell keys apart, not to use one

export function KeysPanel({ keys, onSave, onClose, toast, context = '' }) {
  const list = Array.isArray(keys) ? keys : []
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState({}) // id -> plain value, hidden again after 20 s
  const timers = useRef({})
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), [])

  const read = async key => (await authedJson('/api/vault', { action: 'decrypt', cipher: key.cipher, context: [context, key.name].filter(Boolean).join(' · ') })).text
  const show = async key => {
    if (shown[key.id] != null) { setShown(s => ({ ...s, [key.id]: null })); return }
    try {
      const text = await read(key)
      setShown(s => ({ ...s, [key.id]: text }))
      clearTimeout(timers.current[key.id]); timers.current[key.id] = setTimeout(() => setShown(s => ({ ...s, [key.id]: null })), 20000)
    } catch (e) { toast(e.message) }
  }
  const copy = async key => {
    try { await navigator.clipboard.writeText(shown[key.id] ?? await read(key)); toast(`${key.name || 'Key'} copied`) } catch (e) { toast(e.message || 'Could not copy') }
  }
  const add = async () => {
    const v = value.trim()
    if (!v) return
    setBusy(true)
    try {
      const { cipher } = await authedJson('/api/vault', { action: 'encrypt', text: v })
      onSave([...list, { id: checklistUid(), name: (name.trim() || `Key ${list.length + 1}`).slice(0, 60), cipher, hint: hintOf(v), addedAt: new Date().toISOString() }])
      setName(''); setValue(''); toast('Key saved')
    } catch (e) { toast(e.message) }
    setBusy(false)
  }
  const rename = (key, next) => { const n = next.trim().slice(0, 60); if (n && n !== key.name) onSave(list.map(k => k.id === key.id ? { ...k, name: n } : k)) }
  const remove = key => { onSave(list.filter(k => k.id !== key.id)); toast(`${key.name || 'Key'} removed`) }

  const field = { ...T.formInput, fontSize: 16, width: '100%' }
  return (
    <div style={{ marginTop: 8, padding: '12px 12px 10px', background: C.surface2, borderRadius: 10, border: `1px solid ${C.border}` }}>
      <div style={label}>API keys {list.length ? `(${list.length})` : ''}</div>
      {list.length === 0 && <div style={{ fontSize: 12.5, color: C.muted, marginBottom: 6 }}>No keys yet. Add as many as this step needs.</div>}
      {list.map(key => (
        <div key={key.id} style={{ padding: '8px 0', borderBottom: `1px solid ${C.border}` }}>
          <input aria-label="Key name" defaultValue={key.name} onBlur={e => rename(key, e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
            style={{ ...T.formInput, fontSize: 14, fontWeight: 600, width: '100%', boxSizing: 'border-box', background: 'transparent', border: '1px solid transparent', padding: '2px 4px' }} maxLength={60} />
          <code style={{ display: 'block', fontSize: 12.5, color: shown[key.id] != null ? C.text : C.muted, padding: '2px 4px 6px', wordBreak: 'break-all', userSelect: shown[key.id] != null ? 'all' : 'none' }}>
            {shown[key.id] != null ? shown[key.id] : (key.hint || '••••••••••••')}
          </code>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" style={T.btnSm} onClick={() => show(key)}>{shown[key.id] != null ? 'Hide' : 'Show'}</button>
            <button type="button" style={T.btnSm} onClick={() => copy(key)}>Copy</button>
            <button type="button" style={{ ...T.btnSm, marginLeft: 'auto', color: C.red }} onClick={() => remove(key)} aria-label={`Remove ${key.name}`}>Remove</button>
          </div>
        </div>
      ))}

      <div style={{ ...label, marginTop: 12 }}>Add a key</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
        {SUGGESTED.map(s => <button key={s} type="button" style={{ ...T.btnSm, ...(name === s ? { background: C.text, color: '#fff', borderColor: C.text } : {}) }} onClick={() => setName(s)}>{s}</button>)}
      </div>
      <input style={field} value={name} onChange={e => setName(e.target.value)} placeholder="Name, e.g. Stripe secret key (live)" maxLength={60} autoComplete="off" />
      <textarea style={{ ...field, marginTop: 6, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 14, minHeight: 64, resize: 'vertical' }} value={value} onChange={e => setValue(e.target.value)}
        placeholder="Paste the key" maxLength={4000} autoComplete="off" autoCapitalize="off" spellCheck={false} />
      <div style={{ fontSize: 11.5, color: C.faint, margin: '6px 0 10px', lineHeight: 1.4 }}>Encrypted on the server before it is saved. Showing or copying a key needs your passkey and is recorded in the security log.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" style={T.btnPrimary} onClick={add} disabled={busy || !value.trim()}>{busy ? 'Saving…' : 'Save key'}</button>
        <button type="button" style={T.btn} onClick={onClose}>Done</button>
      </div>
    </div>
  )
}

const label = { display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.faint, margin: '0 0 6px' }
