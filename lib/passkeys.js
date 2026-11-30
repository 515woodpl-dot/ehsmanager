// Server only: the passkey lock. Passkeys (WebAuthn) are added in Settings. Once a
// studio has one, saved passwords and client files stay locked until a fingerprint,
// face or screen-lock check on a registered device. The server issues a short-lived
// signed "unlock" token and checks it on every sensitive request. Challenges are signed
// and expire, so nothing needs to be stored between steps.
import crypto from 'crypto'
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server'

export const UNLOCK_SECONDS = 15 * 60
const CHALLENGE_SECONDS = 5 * 60
const RP_NAME = '515 Studio Manager'

const secret = () => process.env.CONTRACT_SIGNING_SECRET
const appUrl = () => new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://manager.515studio.net')
export const rpID = () => process.env.PASSKEY_RPID || appUrl().hostname
export const expectedOrigin = () => process.env.PASSKEY_ORIGIN || appUrl().origin

// ── signed tokens (challenge + unlock) ────────────────────────────
function sign(data) {
  if (!secret()) throw new Error('Signing secret is not configured')
  const payload = Buffer.from(JSON.stringify(data)).toString('base64url')
  const sig = crypto.createHmac('sha256', `515-passkey:${secret()}`).update(payload).digest('base64url')
  return `${payload}.${sig}`
}
function verify(token) {
  if (!secret()) return null
  const [payload, sig] = String(token || '').split('.')
  if (!payload || !sig) return null
  const expected = crypto.createHmac('sha256', `515-passkey:${secret()}`).update(payload).digest('base64url')
  const a = Buffer.from(sig), b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return data.exp > Date.now() / 1000 ? data : null
  } catch { return null }
}
const inSeconds = s => Math.floor(Date.now() / 1000) + s

export const issueUnlock = userId => ({ token: sign({ k: 'unlock', u: userId, exp: inSeconds(UNLOCK_SECONDS) }), expiresAt: Date.now() + UNLOCK_SECONDS * 1000 })
export const unlockValid = (token, userId) => { const d = verify(token); return !!d && d.k === 'unlock' && d.u === userId }
const challengeToken = (purpose, userId, challenge) => sign({ k: 'challenge', p: purpose, u: userId, c: challenge, exp: inSeconds(CHALLENGE_SECONDS) })
function readChallenge(token, purpose, userId) {
  const d = verify(token)
  if (!d || d.k !== 'challenge' || d.p !== purpose || d.u !== userId) throw new Error('This request expired. Please try again.')
  return d.c
}

const toBytes = b64 => new Uint8Array(Buffer.from(b64, 'base64url'))
const toB64 = bytes => Buffer.from(bytes).toString('base64url')

// ── registering a device ──────────────────────────────────────────
export async function registrationOptions({ userId, email, existing }) {
  const options = await generateRegistrationOptions({
    rpName: RP_NAME, rpID: rpID(), userName: email || 'studio', userDisplayName: email || 'Studio owner', userID: new TextEncoder().encode(userId),
    attestationType: 'none',
    excludeCredentials: existing.map(row => ({ id: row.credential_id, transports: row.transports || [] })),
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
  })
  return { options, token: challengeToken('register', userId, options.challenge) }
}

export async function finishRegistration({ userId, response, token }) {
  const verification = await verifyRegistrationResponse({
    response, expectedChallenge: readChallenge(token, 'register', userId), expectedOrigin: expectedOrigin(), expectedRPID: rpID(), requireUserVerification: true,
  })
  if (!verification.verified || !verification.registrationInfo) throw new Error('That passkey could not be verified.')
  const { credential } = verification.registrationInfo
  return { credential_id: credential.id, public_key: toB64(credential.publicKey), counter: credential.counter || 0, transports: credential.transports || response.response?.transports || [] }
}

// ── unlocking ─────────────────────────────────────────────────────
export async function unlockOptions({ userId, rows }) {
  const options = await generateAuthenticationOptions({ rpID: rpID(), userVerification: 'required', allowCredentials: rows.map(row => ({ id: row.credential_id, transports: row.transports || [] })) })
  return { options, token: challengeToken('unlock', userId, options.challenge) }
}

export async function finishUnlock({ userId, response, token, rows }) {
  const row = rows.find(r => r.credential_id === response?.id)
  if (!row) throw new Error('That passkey is not registered here.')
  const verification = await verifyAuthenticationResponse({
    response, expectedChallenge: readChallenge(token, 'unlock', userId), expectedOrigin: expectedOrigin(), expectedRPID: rpID(), requireUserVerification: true,
    credential: { id: row.credential_id, publicKey: toBytes(row.public_key), counter: Number(row.counter) || 0, transports: row.transports || [] },
  })
  if (!verification.verified) throw new Error('That passkey could not be verified.')
  return { row, newCounter: verification.authenticationInfo.newCounter }
}

// ── the lock itself ───────────────────────────────────────────────
// Sensitive routes call this. Studios with no passkey are never locked.
export async function lockedOut(db, userId, req) {
  const { count, error } = await db.from('passkeys').select('id', { count: 'exact', head: true }).eq('user_id', userId)
  if (error) return true // if the lock cannot be checked, stay locked
  if (!count) return false
  return !unlockValid(req.headers['x-unlock'], userId)
}
