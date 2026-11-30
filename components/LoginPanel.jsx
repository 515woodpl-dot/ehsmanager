import { useEffect, useRef, useState } from 'react'
import { T, C } from '../lib/tokens'
import { authedJson } from '../lib/authedFetch'

// A saved login for one checklist step (service, email or username, password).
// The password is encrypted on the server before it is saved and only comes
// back when you tap Show or Copy.
export function LoginPanel({ login, onSave, onClose, toast, context = '' }) {
  const [service, setService] = useState(login?.service || '')
  const [user, setUser] = useState(login?.user || '')
  const [password, setPassword] = useState('')
  const [revealed, setRevealed] = useState(null) // the saved password, shown for 20 seconds
  const [busy, setBusy] = useState(false)
  const [showTyped, setShowTyped] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const readSaved = async () => (await authedJson('/api/vault', { action: 'decrypt', cipher: login.pw, context: [context, login.service].filter(Boolean).join(' · ') })).text
  const show = async () => {
    if (revealed !== null) { setRevealed(null); return }
    try { setRevealed(await readSaved()); clearTimeout(timer.current); timer.current = setTimeout(() => setRevealed(null), 20000) } catch (error) { toast(error.message) }
  }
  const copy = async (text, label) => {
    try { await navigator.clipboard.writeText(text); toast(`${label} copied`) } catch { toast(`Could not copy. Select the ${label.toLowerCase()} and copy it by hand.`) }
  }
  const copyPassword = async () => {
    try { await copy(password || (await readSaved()), 'Password') } catch (error) { toast(error.message) }
  }

  const save = async () => {
    const next = { service: service.trim().slice(0, 80), user: user.trim().slice(0, 120), pw: login?.pw || '' }
    setBusy(true)
    try {
      if (password) next.pw = (await authedJson('/api/vault', { action: 'encrypt', text: password })).cipher
      if (!next.service && !next.user && !next.pw) { onSave(null); toast('Login removed'); onClose(); return }
      onSave(next); toast('Login saved'); onClose()
    } catch (error) { toast(error.message) } finally { setBusy(false) }
  }
  const clear = () => { onSave(null); toast('Login removed'); onClose() }

  const field = { ...T.formInput, fontSize: 16, width: '100%' }
  return (
    <div className="login-panel" style={{ marginTop: 8, padding: '12px 12px 10px', background: C.surface2, borderRadius: 10, border: `1px solid ${C.border}` }}>
      <label style={label}>Service or website</label>
      <input style={field} value={service} onChange={e => setService(e.target.value)} placeholder="e.g. GoDaddy" maxLength={80} autoComplete="off" />
      <label style={label}>Email or username</label>
      <div style={{ display: 'flex', gap: 6 }}>
        <input style={{ ...field, flex: 1 }} value={user} onChange={e => setUser(e.target.value)} placeholder="login@example.com" maxLength={120} autoComplete="off" autoCapitalize="off" spellCheck={false} />
        {user && <button type="button" style={T.btnSm} onClick={() => copy(user, 'Email')}>Copy</button>}
      </div>
      <label style={label}>Password</label>
      <div style={{ display: 'flex', gap: 6 }}>
        <input style={{ ...field, flex: 1 }} type={password ? (showTyped ? 'text' : 'password') : (revealed !== null ? 'text' : 'password')} value={password || revealed || ''} readOnly={!password && revealed !== null}
          onChange={e => { setRevealed(null); setPassword(e.target.value) }}
          placeholder={login?.pw ? 'Saved. Type to replace it' : 'Password'} maxLength={400} autoComplete="new-password" autoCapitalize="off" spellCheck={false} />
        {login?.pw && !password && <button type="button" style={T.btnSm} onClick={show}>{revealed !== null ? 'Hide' : 'Show'}</button>}
        {password && <button type="button" style={T.btnSm} onClick={() => setShowTyped(v => !v)}>{showTyped ? 'Hide' : 'Show'}</button>}
        {(login?.pw || password) && <button type="button" style={T.btnSm} onClick={copyPassword}>Copy</button>}
      </div>
      <div style={{ fontSize: 11.5, color: C.faint, margin: '8px 0 10px', lineHeight: 1.4 }}>The password is encrypted on the server before it is saved. Anyone signed in to this studio can reveal it.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" style={T.btnPrimary} onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save login'}</button>
        <button type="button" style={T.btn} onClick={onClose}>Cancel</button>
        {login && <button type="button" style={{ ...T.btn, marginLeft: 'auto', color: C.red, borderColor: C.red }} onClick={clear}>Remove login</button>}
      </div>
    </div>
  )
}

const label = { display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.faint, margin: '8px 0 4px' }
