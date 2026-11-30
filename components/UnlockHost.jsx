import { useEffect, useRef, useState } from 'react'
import { C } from '../lib/tokens'
import { listFactors, verifiedPasskeys } from '../lib/mfa'
import { PasskeyStepUp } from './PasskeyStepUp'

// The in-app "confirm with your passkey" prompt. Normally the sign-in screen has
// already done this; it appears only if a protected request finds the session
// was not upgraded (for example after the session was refreshed elsewhere).
export function UnlockHost() {
  const [passkeys, setPasskeys] = useState(null)
  const waiting = useRef([])

  useEffect(() => {
    const onNeeded = async event => {
      waiting.current.push(event.detail)
      try { setPasskeys(verifiedPasskeys(await listFactors())) } catch { finish(new Error('Could not check your passkey')) }
    }
    window.addEventListener('ehs:unlock-needed', onNeeded)
    return () => window.removeEventListener('ehs:unlock-needed', onNeeded)
  }, [])

  const finish = error => {
    const list = waiting.current; waiting.current = []
    setPasskeys(null)
    list.forEach(w => error ? w.reject(error) : w.resolve())
  }

  if (!passkeys) return null
  return (
    <div role="dialog" aria-modal="true" aria-label="Confirm with your passkey" style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: C.surface, borderRadius: 16, padding: 26, width: 'min(400px, 100%)', boxSizing: 'border-box', display: 'flex', justifyContent: 'center' }}>
        {passkeys.length
          ? <PasskeyStepUp passkeys={passkeys} title="Confirm it's you" text="Saved passwords and client files need your passkey." onDone={() => finish()} onCancel={() => finish(new Error('Cancelled'))} />
          : <div style={{ textAlign: 'center', fontSize: 14 }}>No passkey is set up. <button type="button" onClick={() => finish(new Error('No passkey'))}>Close</button></div>}
      </div>
    </div>
  )
}
