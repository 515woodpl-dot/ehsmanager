import { useCallback, useEffect, useRef, useState } from 'react'
import { startAuthentication } from '@simplewebauthn/browser'
import { T, C } from '../lib/tokens'
import { pibase } from '../lib/pibase'
import { authedJson } from '../lib/authedFetch'
import { clearUnlock, setUnlock, unlockToken } from '../lib/unlock'

// Two protections around the signed-in app:
//  1. Passkey at sign-in: when a passkey is set up, the app stays covered by an
//     "Unlock" screen until the passkey is used (fingerprint, face or screen lock).
//  2. Auto sign-out after IDLE_MS without activity, with a warning shortly before.
//     Coming back to the app (or reopening it) after that long also signs out.
const IDLE_MS = 5 * 60 * 1000
const WARN_MS = 30 * 1000
const LAST_KEY = '515-last-activity'
export const SIGNOUT_REASON_KEY = '515-signout-reason'

const readLast = () => { try { return Number(localStorage.getItem(LAST_KEY)) || 0 } catch { return 0 } }
const writeLast = at => { try { localStorage.setItem(LAST_KEY, String(at)) } catch {} }

export async function signOutNow(reason) {
  clearUnlock()
  try { if (reason) sessionStorage.setItem(SIGNOUT_REASON_KEY, reason) } catch {}
  try { localStorage.removeItem(LAST_KEY) } catch {}
  if (pibase) await pibase.auth.signOut()
}

export function SessionGuard({ user, saveStatus }) {
  const [gate, setGate] = useState('checking') // checking | locked | open | error
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [warnIn, setWarnIn] = useState(0) // seconds left before the idle sign-out
  const prepared = useRef(null)
  const last = useRef(Date.now())
  const saveRef = useRef(saveStatus)
  saveRef.current = saveStatus

  // ── 1. passkey at sign-in ──────────────────────────────────────
  const prepare = useCallback(async () => {
    prepared.current = null
    try { prepared.current = await authedJson('/api/passkey', { action: 'unlock-options' }) } catch (e) { setError(e.message) }
  }, [])

  const check = useCallback(async () => {
    setError('')
    try {
      const info = await authedJson('/api/passkey', { action: 'list' })
      if (!info.locked || unlockToken()) { setGate('open'); return }
      setGate('locked'); prepare()
    } catch {
      setGate('error') // stays covered: the lock could not be checked
    }
  }, [prepare])

  useEffect(() => { if (user) check() }, [user, check])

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
      setGate('open')
    } catch (e) {
      setError(e.name === 'NotAllowedError' ? 'Cancelled or timed out. Tap Unlock to try again.' : e.message || 'Unlock failed')
      prepare()
    }
    setBusy(false)
  }

  // ── 2. auto sign-out after 5 minutes idle ───────────────────────
  useEffect(() => {
    if (!user) return
    // Reopened after a long break: the remembered last activity decides.
    const remembered = readLast()
    if (remembered && Date.now() - remembered > IDLE_MS) { signOutNow('idle'); return }
    last.current = Date.now(); writeLast(last.current)

    let lastWrite = 0
    const active = () => {
      const now = Date.now()
      last.current = now
      setWarnIn(0)
      if (now - lastWrite > 5000) { lastWrite = now; writeLast(now) }
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel']
    events.forEach(e => window.addEventListener(e, active, { passive: true, capture: true }))

    let waitedForSave = 0
    const tick = () => {
      const idle = Date.now() - last.current
      if (idle >= IDLE_MS) {
        // Let a save that is still running finish (up to a minute), then sign out.
        if (saveRef.current !== 'saved' && waitedForSave < 60) { waitedForSave += 5; return }
        signOutNow('idle')
        return
      }
      setWarnIn(idle >= IDLE_MS - WARN_MS ? Math.ceil((IDLE_MS - idle) / 1000) : 0)
    }
    const timer = setInterval(tick, 1000)
    // A phone pauses timers in the background: check as soon as the app is shown again.
    const onShow = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearInterval(timer)
      events.forEach(e => window.removeEventListener(e, active, { capture: true }))
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [user])

  return (
    <>
      {gate !== 'open' && (
        <div role="dialog" aria-modal="true" aria-label="Unlock the app" style={{ position: 'fixed', inset: 0, zIndex: 950, background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ width: 'min(380px, 100%)', textAlign: 'center' }}>
            <div aria-hidden="true" style={{ fontSize: 38, marginBottom: 8 }}>🔒</div>
            <div style={{ fontFamily: "'DM Serif Display', Georgia, serif", fontSize: 24, marginBottom: 8 }}>{gate === 'checking' ? 'Checking…' : 'Unlock 515Studio'}</div>
            {gate === 'locked' && <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.5, margin: '0 0 18px' }}>Use your passkey (fingerprint, face or screen lock) to open the app.</p>}
            {gate === 'error' && <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.5, margin: '0 0 18px' }}>Could not check your passkey. Check your connection and try again.</p>}
            {error && <div role="alert" style={{ fontSize: 13, color: C.red, marginBottom: 12 }}>{error}</div>}
            <div style={{ display: 'grid', gap: 8 }}>
              {gate === 'locked' && <button type="button" style={{ ...T.btnPrimary, justifyContent: 'center', padding: '13px 14px', fontSize: 15 }} disabled={busy} onClick={unlock}>{busy ? 'Waiting for your device…' : 'Unlock'}</button>}
              {gate === 'error' && <button type="button" style={{ ...T.btnPrimary, justifyContent: 'center', padding: '13px 14px', fontSize: 15 }} onClick={check}>Try again</button>}
              {gate !== 'checking' && <button type="button" style={{ ...T.btn, justifyContent: 'center' }} onClick={() => signOutNow()}>Sign out</button>}
            </div>
          </div>
        </div>
      )}
      {gate === 'open' && warnIn > 0 && (
        <div role="alert" style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(84px + env(safe-area-inset-bottom))', zIndex: 960, width: 'min(420px, calc(100vw - 32px))', boxSizing: 'border-box', background: C.text, color: '#fff', borderRadius: 14, padding: '12px 14px', display: 'flex', gap: 12, alignItems: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
          <span style={{ flex: 1, fontSize: 13.5, lineHeight: 1.4 }}>No activity: signing out in {warnIn} s to keep your data safe.</span>
          <button type="button" style={{ ...T.btn, background: '#fff', color: C.text, borderColor: '#fff', flexShrink: 0 }} onClick={() => { last.current = Date.now(); writeLast(last.current); setWarnIn(0) }}>Stay signed in</button>
        </div>
      )}
    </>
  )
}
