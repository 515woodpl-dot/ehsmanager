import { useCallback, useEffect, useState } from 'react'
import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser'
import { T, C } from '../lib/tokens'
import { authedJson } from '../lib/authedFetch'
import { askConfirm } from './UI'
import { deviceName } from '../lib/pwa'
import { clearUnlock, unlockExpiresAt } from '../lib/unlock'

const day = iso => iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'never'

// Settings card: add or remove passkeys. With at least one passkey, saved passwords
// and client files stay locked until you use it (fingerprint, face or screen lock).
export function PasskeySection({ Section, toast }) {
  const [info, setInfo] = useState(null) // { locked, passkeys }
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [, tick] = useState(0)
  const [supported, setSupported] = useState(true)

  const load = useCallback(async () => { try { setInfo(await authedJson('/api/passkey', { action: 'list' })) } catch { setInfo(false) } }, [])
  useEffect(() => { load(); setName(deviceName()); setSupported(browserSupportsWebAuthn()) }, [load])
  useEffect(() => { const bump = () => tick(n => n + 1); window.addEventListener('ehs:unlock-changed', bump); const id = setInterval(bump, 30000); return () => { window.removeEventListener('ehs:unlock-changed', bump); clearInterval(id) } }, [])

  const add = async () => {
    setBusy(true)
    try {
      const { options, token } = await authedJson('/api/passkey', { action: 'register-options', password })
      setPassword('')
      const response = await startRegistration({ optionsJSON: options })
      const result = await authedJson('/api/passkey', { action: 'register-verify', response, token, name })
      if (result.added) clearUnlock()
      toast('Passkey added. The lock is on: revealing a password now asks for it.')
      await load()
    } catch (e) { toast(e.name === 'NotAllowedError' ? 'Cancelled. Nothing was added.' : e.name === 'InvalidStateError' ? 'This device already has a passkey here.' : (e.message || 'Could not add the passkey')) }
    setBusy(false)
  }
  const remove = async passkey => {
    const last = info.passkeys.length === 1
    if (!(await askConfirm(last ? `Remove "${passkey.name}"? It is your last passkey, so the lock will turn off and saved passwords and files will open without it.` : `Remove "${passkey.name}"? That device will no longer unlock.`, { confirmLabel: 'Remove', danger: true }))) return
    try { await authedJson('/api/passkey', { action: 'remove', id: passkey.id }); if (last) clearUnlock(); toast('Passkey removed'); await load() } catch (e) { toast(e.message) }
  }

  const minutesLeft = Math.max(0, Math.ceil((unlockExpiresAt() - Date.now()) / 60000))
  return (
    <Section title="Passkey lock"
      subtitle="Protect saved passwords and client files with your fingerprint, face or screen lock. You sign in as usual; revealing a saved password or opening a file then asks for your passkey, and stays unlocked for 15 minutes.">
      {!supported && <div className="fin-note">This browser does not support passkeys. Try Chrome, Safari or Edge on your phone or computer.</div>}
      {info === false && <div className="fin-note">Passkeys need a one-time database update (<code>pibase-migration-012-passkeys.sql</code>).</div>}
      {info && (
        <>
          {info.passkeys.length === 0 && <div style={{ fontSize: 13.5, color: C.muted, marginBottom: 14 }}>The lock is off. Add a passkey on this device to turn it on.</div>}
          {info.locked && <div style={{ fontSize: 13.5, fontWeight: 600, color: C.green, marginBottom: 10 }}>🔒 Lock is on</div>}
          {info.passkeys.map(passkey => (
            <div key={passkey.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: `1px solid ${C.border}` }}>
              <span aria-hidden="true" style={{ fontSize: 20 }}>🔑</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 500, wordBreak: 'break-word' }}>{passkey.name}</div>
                <div style={{ fontSize: 12, color: C.muted }}>Added {day(passkey.created_at)} · last used {day(passkey.last_used_at)}</div>
              </div>
              <button type="button" style={T.btnSm} onClick={() => remove(passkey)}>Remove</button>
            </div>
          ))}
          {info.passkeys.length === 0 && (
            <div style={{ marginTop: 14, maxWidth: 520 }}>
              <input aria-label="Your account password" type="password" autoComplete="current-password" style={{ ...T.formInput, fontSize: 16, width: '100%' }} value={password} onChange={e => setPassword(e.target.value)} placeholder="Your account password (to confirm it is you)" />
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: info.passkeys.length === 0 ? 8 : 14, maxWidth: 520 }}>
            <input aria-label="Name for this passkey" style={{ ...T.formInput, flex: '2 1 180px', fontSize: 16 }} value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder="Name, e.g. My phone" />
            <button type="button" style={T.btnPrimary} onClick={add} disabled={busy || !supported || (info.passkeys.length === 0 && !password)}>{busy ? 'Waiting for your device…' : 'Add a passkey on this device'}</button>
          </div>
          {info.passkeys.length === 1 && <div style={{ fontSize: 12.5, color: C.amber, marginTop: 10, maxWidth: 520, lineHeight: 1.45 }}>Add a passkey on a second device too (for example your phone and your Mac). If you lose the only one, ask for it to be reset.</div>}
          {info.locked && (
            <div style={{ marginTop: 14, fontSize: 13, color: C.muted }}>
              {minutesLeft > 0 ? <>Unlocked for about {minutesLeft} more minute{minutesLeft === 1 ? '' : 's'}. <button type="button" onClick={() => { clearUnlock(); toast('Locked') }} style={{ background: 'none', border: 'none', padding: 0, color: C.text, textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}>Lock now</button></> : 'Locked right now.'}
            </div>
          )}
        </>
      )}
    </Section>
  )
}
