// Browser side of PiBase passkeys (WebAuthn second factor).
// After the password, the session is "aal1". Using the passkey upgrades it to
// "aal2" on the PiBase server itself; with the passkey rule switched on, the
// database only answers aal2 sessions.
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { pibase } from './pibase'
import { authedJson } from './authedFetch'

// Adds a line to the security log; never blocks or throws.
export const reportEvent = (type, name = '') => authedJson('/api/security-log', { action: 'event', type, name }).catch(() => {})

const BASE = process.env.NEXT_PUBLIC_PIBASE_URL
const ANON = process.env.NEXT_PUBLIC_PIBASE_ANON_KEY
const MY_FACTOR_KEY = '515-my-passkey'

async function call(path, { method = 'POST', token, body } = {}) {
  const response = await fetch(`${BASE}/auth/v1${path}`, {
    method,
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(payload.message || payload.msg || payload.error || `Request failed (${response.status})`), { status: response.status })
  return payload
}

export function sessionAAL(token) {
  try { return JSON.parse(atob(String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal || 'aal1' } catch { return 'aal1' }
}
export async function currentToken() {
  const { data: { session } } = await pibase.auth.getSession()
  return session?.access_token || ''
}
export async function listFactors(token) {
  const user = await call('/user', { method: 'GET', token: token || await currentToken() })
  return Array.isArray(user.factors) ? user.factors : []
}
export const verifiedPasskeys = factors => factors.filter(f => f.factor_type === 'webauthn' && f.status === 'verified')

// The passkey made on this device first, then the newest.
export function orderForThisDevice(passkeys) {
  let mine = ''
  try { mine = localStorage.getItem(MY_FACTOR_KEY) || '' } catch {}
  return [...passkeys].sort((a, b) => (b.id === mine) - (a.id === mine) || String(b.created_at).localeCompare(String(a.created_at)))
}

async function adopt(session) {
  if (!session?.access_token || !session?.refresh_token) throw new Error('The passkey check did not return a session')
  const { error } = await pibase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token })
  if (error) throw error
}

export async function enrollPasskey(name) {
  const token = await currentToken()
  const started = await call('/factors', { token, body: { factor_type: 'webauthn', friendly_name: name } })
  try {
    const credential = await startRegistration({ optionsJSON: started.webauthn.credential_creation_options })
    const session = await call(`/factors/${started.id}/verify`, { token, body: { challenge_id: started.challenge_id, credential } })
    try { localStorage.setItem(MY_FACTOR_KEY, started.id) } catch {}
    await adopt(session)
    reportEvent('passkey_added', name) // fire and forget: never slows the user down
  } catch (error) {
    await call(`/factors/${started.id}`, { method: 'DELETE', token }).catch(() => {}) // don't leave a half-made factor
    throw error
  }
}

// Ask the server for a challenge first (so the tap can go straight to the fingerprint).
export async function prepareStepUp(factorId) {
  const token = await currentToken()
  const challenge = await call(`/factors/${factorId}/challenge`, { token, body: {} })
  return { factorId, token, challenge }
}
export async function finishStepUp(prepared) {
  const credential = await startAuthentication({ optionsJSON: prepared.challenge.webauthn.credential_request_options })
  const session = await call(`/factors/${prepared.factorId}/verify`, { token: prepared.token, body: { challenge_id: prepared.challenge.id, credential } })
  await adopt(session)
  reportEvent('passkey_signin') // fire and forget
}
export async function removePasskey(id, name = '') {
  await call(`/factors/${id}`, { method: 'DELETE', token: await currentToken() })
  await reportEvent('passkey_removed', name)
}
