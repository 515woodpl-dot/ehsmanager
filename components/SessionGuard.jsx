import { useEffect, useRef, useState } from 'react'
import { T, C } from '../lib/tokens'
import { pibase } from '../lib/pibase'
import { reportEvent } from '../lib/mfa'

// Auto sign-out after IDLE_MS without activity, with a warning shortly before.
// Coming back to the app (or reopening it) after that long also signs out.
// (The passkey step at sign-in lives in pages/index.js + PasskeyStepUp.)
const IDLE_MS = 5 * 60 * 1000
const WARN_MS = 30 * 1000
const LAST_KEY = '515-last-activity'
export const SIGNOUT_REASON_KEY = '515-signout-reason'

const readLast = () => { try { return Number(localStorage.getItem(LAST_KEY)) || 0 } catch { return 0 } }
const writeLast = at => { try { localStorage.setItem(LAST_KEY, String(at)) } catch {} }

export async function signOutNow(reason) {
  if (reason === 'idle') await Promise.race([reportEvent('signed_out_idle'), new Promise(done => setTimeout(done, 1500))])
  try { if (reason) sessionStorage.setItem(SIGNOUT_REASON_KEY, reason) } catch {}
  try { localStorage.removeItem(LAST_KEY) } catch {}
  if (pibase) await pibase.auth.signOut()
}

export function SessionGuard({ user, saveStatus }) {
  const [warnIn, setWarnIn] = useState(0) // seconds left before the idle sign-out
  const last = useRef(Date.now())
  const saveRef = useRef(saveStatus)
  saveRef.current = saveStatus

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

  if (!(warnIn > 0)) return null
  return (
    <div role="alert" style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(84px + env(safe-area-inset-bottom))', zIndex: 960, width: 'min(420px, calc(100vw - 32px))', boxSizing: 'border-box', background: C.text, color: '#fff', borderRadius: 14, padding: '12px 14px', display: 'flex', gap: 12, alignItems: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
      <span style={{ flex: 1, fontSize: 13.5, lineHeight: 1.4 }}>No activity: signing out in {warnIn} s to keep your data safe.</span>
      <button type="button" style={{ ...T.btn, background: '#fff', color: C.text, borderColor: '#fff', flexShrink: 0 }} onClick={() => { last.current = Date.now(); writeLast(last.current); setWarnIn(0) }}>Stay signed in</button>
    </div>
  )
}
