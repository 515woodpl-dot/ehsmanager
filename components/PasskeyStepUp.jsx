import { useCallback, useEffect, useRef, useState } from 'react'
import { T, C } from '../lib/tokens'
import { finishStepUp, orderForThisDevice, prepareStepUp } from '../lib/mfa'

// "Use your passkey" card: confirms the passkey with PiBase, which upgrades the
// session to aal2 on the server. Used by the sign-in screen and the in-app prompt.
export function PasskeyStepUp({ passkeys, onDone, onCancel, autoStart = true, cancelLabel = 'Cancel', title = 'Unlock 515Studio', text = 'Use your passkey (fingerprint, face or screen lock) to continue.' }) {
  const ordered = orderForThisDevice(passkeys)
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const prepared = useRef(null)
  const autoTried = useRef(false)
  const current = ordered[index]

  const prepare = useCallback(async () => {
    prepared.current = null
    if (!current) return
    try { prepared.current = await prepareStepUp(current.id) } catch (e) { setError(e.message) }
  }, [current])
  useEffect(() => {
    setError('')
    prepare().then(() => {
      // Ask for the fingerprint/face straight away. Browsers that insist on a tap
      // (Safari) refuse quietly; the button below is then the way in.
      if (autoStart && !autoTried.current && prepared.current) { autoTried.current = true; go(true) }
    })
  }, [prepare]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = async (auto = false) => {
    setError(''); setBusy(true)
    try {
      if (!prepared.current) await prepare()
      if (!prepared.current) throw new Error('Could not start the passkey check. Please try again.')
      const ready = prepared.current
      prepared.current = null
      await finishStepUp(ready)
      onDone()
    } catch (e) {
      if (!(auto && e.name === 'NotAllowedError')) setError(e.name === 'NotAllowedError' ? 'Cancelled or timed out, or this device does not have that passkey. Tap to try again.' : e.message || 'The passkey check failed')
      prepare()
    }
    setBusy(false)
  }

  return (
    <div style={{ width: 'min(380px, 100%)', textAlign: 'center' }}>
      <div aria-hidden="true" style={{ fontSize: 38, marginBottom: 8 }}>🔒</div>
      <div style={{ fontFamily: "'DM Serif Display', Georgia, serif", fontSize: 24, marginBottom: 8 }}>{title}</div>
      <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.5, margin: '0 0 18px' }}>{text}</p>
      {error && <div role="alert" style={{ fontSize: 13, color: C.red, marginBottom: 12 }}>{error}</div>}
      <div style={{ display: 'grid', gap: 8 }}>
        <button type="button" style={{ ...T.btnPrimary, justifyContent: 'center', padding: '13px 14px', fontSize: 15 }} disabled={busy || !current} onClick={() => go()}>{busy ? 'Waiting for your device…' : 'Use passkey'}</button>
        {ordered.length > 1 && (
          <button type="button" style={{ ...T.btn, justifyContent: 'center' }} disabled={busy} onClick={() => setIndex((index + 1) % ordered.length)}>
            Use another passkey ({current?.friendly_name || 'passkey'} now)
          </button>
        )}
        {onCancel && <button type="button" style={{ ...T.btn, justifyContent: 'center' }} disabled={busy} onClick={onCancel}>{cancelLabel}</button>}
      </div>
    </div>
  )
}
