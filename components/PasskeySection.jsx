import { useCallback, useEffect, useState } from 'react'
import { browserSupportsWebAuthn } from '@simplewebauthn/browser'
import { T, C } from '../lib/tokens'
import { authedJson } from '../lib/authedFetch'
import { askConfirm } from './UI'
import { deviceName } from '../lib/pwa'
import { currentToken, enrollPasskey, listFactors, removePasskey, verifiedPasskeys } from '../lib/mfa'

const day = iso => iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'

// Settings card: PiBase passkeys. With at least one, signing in asks for the
// passkey after the password, and the server only treats passkey-confirmed
// sessions as fully signed in (saved passwords, files and, once switched on,
// all studio data).
export function PasskeySection({ Section, toast }) {
  const [passkeys, setPasskeys] = useState(null) // null = loading, false = could not load
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [supported, setSupported] = useState(true)

  const load = useCallback(async () => {
    try { setPasskeys(verifiedPasskeys(await listFactors(await currentToken()))) } catch { setPasskeys(false) }
  }, [])
  useEffect(() => { load(); setName(deviceName()); setSupported(browserSupportsWebAuthn()) }, [load])

  const add = async () => {
    setBusy(true)
    try {
      // The first passkey turns passkey sign-in on, so confirm it is really you.
      if (!passkeys.length) await authedJson('/api/confirm-password', { password })
      await enrollPasskey(name.trim() || 'Passkey')
      setPassword('')
      toast('Passkey added. From now on, signing in asks for it.')
      await load()
    } catch (e) {
      toast(e.name === 'NotAllowedError' ? 'Cancelled. Nothing was added.' : e.name === 'InvalidStateError' ? 'This device already has a passkey here.' : (e.message || 'Could not add the passkey'))
    }
    setBusy(false)
  }

  const remove = async passkey => {
    const last = passkeys.length === 1
    if (!(await askConfirm(last ? `Remove "${passkey.friendly_name || 'Passkey'}"? It is your last passkey: signing in will only need your password again.` : `Remove "${passkey.friendly_name || 'Passkey'}"? That device will no longer unlock the app.`, { confirmLabel: 'Remove', danger: true }))) return
    try { await removePasskey(passkey.id, passkey.friendly_name || ''); toast('Passkey removed'); await load() } catch (e) { toast(e.message) }
  }

  return (
    <Section title="Passkey"
      subtitle="Sign in with your password and then your passkey (fingerprint, face or screen lock). The passkey is checked by the server, so your password alone is not enough to open saved passwords and client files.">
      {!supported && <div className="fin-note">This browser does not support passkeys. Try Chrome, Safari or Edge on your phone or computer.</div>}
      {passkeys === false && <div className="fin-note">Could not load your passkeys. Check your connection and reload.</div>}
      {passkeys === null && <div style={{ fontSize: 13, color: C.muted }}>Loading…</div>}
      {Array.isArray(passkeys) && (
        <>
          {passkeys.length > 0
            ? <div style={{ fontSize: 13.5, fontWeight: 600, color: C.green, marginBottom: 10 }}>🔒 Passkey sign-in is on</div>
            : <div style={{ fontSize: 13.5, color: C.muted, marginBottom: 14 }}>Passkey sign-in is off. Add a passkey on this device to turn it on.</div>}
          {passkeys.map(passkey => (
            <div key={passkey.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: `1px solid ${C.border}` }}>
              <span aria-hidden="true" style={{ fontSize: 20 }}>🔑</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 500, wordBreak: 'break-word' }}>{passkey.friendly_name || 'Passkey'}</div>
                <div style={{ fontSize: 12, color: C.muted }}>Added {day(passkey.created_at)}{passkey.last_challenged_at ? ` · last used ${day(passkey.last_challenged_at)}` : ''}</div>
              </div>
              <button type="button" style={T.btnSm} onClick={() => remove(passkey)}>Remove</button>
            </div>
          ))}
          {passkeys.length === 0 && (
            <div style={{ marginTop: 14, maxWidth: 520 }}>
              <input aria-label="Your account password" type="password" autoComplete="current-password" style={{ ...T.formInput, fontSize: 16, width: '100%' }} value={password} onChange={e => setPassword(e.target.value)} placeholder="Your account password (to confirm it is you)" />
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: passkeys.length === 0 ? 8 : 14, maxWidth: 520 }}>
            <input aria-label="Name for this passkey" style={{ ...T.formInput, flex: '2 1 180px', fontSize: 16 }} value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder="Name, e.g. My phone" />
            <button type="button" style={T.btnPrimary} onClick={add} disabled={busy || !supported || (passkeys.length === 0 && !password)}>{busy ? 'Waiting for your device…' : 'Add a passkey on this device'}</button>
          </div>
          {passkeys.length === 1 && <div style={{ fontSize: 12.5, color: C.amber, marginTop: 10, maxWidth: 520, lineHeight: 1.45 }}>Add a passkey on a second device too (for example your phone and your Mac). If you lose the only one, ask for passkey sign-in to be reset.</div>}
        </>
      )}
    </Section>
  )
}
