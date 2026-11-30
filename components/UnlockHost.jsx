import { useCallback, useEffect, useRef, useState } from 'react'
import { startAuthentication } from '@simplewebauthn/browser'
import { T, C } from '../lib/tokens'
import { authedJson } from '../lib/authedFetch'
import { setUnlock } from '../lib/unlock'

// The "Unlock" prompt. Saved passwords and client files ask for it when a passkey
// lock is on. The sign-in options are fetched as soon as the prompt opens so the
// tap on Unlock goes straight to the fingerprint / face check.
export function UnlockHost() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const waiting = useRef([])
  const prepared = useRef(null)

  const prepare = useCallback(async () => {
    prepared.current = null
    try { prepared.current = await authedJson('/api/passkey', { action: 'unlock-options' }) } catch (e) { setError(e.message) }
  }, [])

  useEffect(() => {
    const onNeeded = event => { waiting.current.push(event.detail); setError(''); setOpen(true); prepare() }
    window.addEventListener('ehs:unlock-needed', onNeeded)
    return () => window.removeEventListener('ehs:unlock-needed', onNeeded)
  }, [prepare])

  const finish = (error) => {
    const list = waiting.current; waiting.current = []
    setOpen(false); setBusy(false)
    list.forEach(w => error ? w.reject(error) : w.resolve())
  }
  const unlock = async () => {
    setError(''); setBusy(true)
    try {
      if (!prepared.current) await prepare()
      const { options, token } = prepared.current || {}
      if (!options) throw new Error('Could not start the unlock. Please try again.')
      prepared.current = null
      const response = await startAuthentication({ optionsJSON: options })
      const result = await authedJson('/api/passkey', { action: 'unlock-verify', response, token })
      setUnlock(result.unlock)
      finish()
    } catch (e) {
      setBusy(false)
      setError(e.name === 'NotAllowedError' ? 'Unlock was cancelled or timed out. Tap Unlock to try again.' : e.message || 'Unlock failed')
      prepare()
    }
  }

  if (!open) return null
  return (
    <div role="dialog" aria-modal="true" aria-label="Unlock" style={{ ...T.overlay, zIndex: 900 }}>
      <div style={{ background: C.surface, borderRadius: 16, padding: 26, width: 'min(380px, calc(100vw - 32px))', boxShadow: '0 20px 60px rgba(0,0,0,0.2)', textAlign: 'center' }}>
        <div aria-hidden="true" style={{ fontSize: 34, marginBottom: 6 }}>🔒</div>
        <div style={{ fontFamily: "'DM Serif Display', Georgia, serif", fontSize: 21, marginBottom: 6 }}>Unlock to continue</div>
        <p style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.5, margin: '0 0 16px' }}>Saved passwords and client files are protected by your passkey. Use your fingerprint, face or screen lock.</p>
        {error && <div role="alert" style={{ fontSize: 13, color: C.red, marginBottom: 12 }}>{error}</div>}
        <div style={{ display: 'grid', gap: 8 }}>
          <button type="button" style={{ ...T.btnPrimary, justifyContent: 'center', padding: '12px 14px', fontSize: 15 }} disabled={busy} onClick={unlock}>{busy ? 'Waiting for your device…' : 'Unlock'}</button>
          <button type="button" style={{ ...T.btn, justifyContent: 'center' }} onClick={() => finish(new Error('Unlock cancelled'))}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
