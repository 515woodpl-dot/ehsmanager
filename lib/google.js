// Server only: Google Calendar for one studio (OAuth sign-in, events, free/busy).
// The studio creates its own Google Cloud OAuth client (Settings → Google Calendar);
// its id lives in integrations.google.clientId, the secret and the refresh token are
// encrypted in studio_secrets (googleClientSecret, googleRefreshToken).
import crypto from 'crypto'
import { appUrl, loadStudioConfig, saveStudioSecrets } from './studioConfig'

export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.freebusy',
]
export const googleRedirectUri = () => appUrl('/api/google/callback')
export const googleSettings = (config) => ({
  clientId: '',
  email: '',
  calendarId: 'primary',
  sync: true,
  blockBusy: true,
  connected: false,
  ...(config?.integrations?.google || {}),
})
export const googleReady = (config) => {
  const g = googleSettings(config)
  return !!(g.connected && g.clientId && config.secrets.googleClientSecret && config.secrets.googleRefreshToken)
}

// Signed, short-lived "state" so the sign-in callback knows which studio started it.
const stateKey = () =>
  crypto
    .createHash('sha256')
    .update(`google-state:${process.env.SETTINGS_ENCRYPTION_KEY || process.env.CONTRACT_SIGNING_SECRET || ''}`)
    .digest()
export function signState(userId) {
  const body = Buffer.from(
    JSON.stringify({ u: userId, e: Date.now() + 15 * 60000, n: crypto.randomBytes(8).toString('hex') }),
  ).toString('base64url')
  return `${body}.${crypto.createHmac('sha256', stateKey()).update(body).digest('base64url')}`
}
export function readState(state) {
  const [body, mac] = String(state || '').split('.')
  if (!body || !mac) return null
  const expected = crypto.createHmac('sha256', stateKey()).update(body).digest('base64url')
  if (mac.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    return data.e > Date.now() ? data.u : null
  } catch {
    return null
  }
}

export function authUrl(config, userId) {
  const params = new URLSearchParams({
    client_id: googleSettings(config).clientId,
    redirect_uri: googleRedirectUri(),
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: signState(userId),
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`
}

async function tokenRequest(fields) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
  })
  const body = await r.json().catch(() => ({}))
  if (!r.ok)
    throw Object.assign(new Error(body.error_description || body.error || `Google sign-in failed (${r.status})`), {
      code: body.error,
    })
  return body
}

// Finishes the sign-in: keeps the refresh token (encrypted) and the Google account email.
export async function finishConnect(db, userId, code) {
  const config = await loadStudioConfig(db, userId)
  const g = googleSettings(config)
  const tokens = await tokenRequest({
    code,
    client_id: g.clientId,
    client_secret: config.secrets.googleClientSecret,
    redirect_uri: googleRedirectUri(),
    grant_type: 'authorization_code',
  })
  if (!tokens.refresh_token)
    throw new Error(
      'Google did not return a long-term key. Remove the app at myaccount.google.com/permissions and connect again.',
    )
  let email = ''
  try {
    email = JSON.parse(Buffer.from(String(tokens.id_token).split('.')[1], 'base64url').toString('utf8')).email || ''
  } catch {}
  await saveStudioSecrets(db, userId, { googleRefreshToken: tokens.refresh_token })
  await saveGoogleSettings(db, userId, config, {
    connected: true,
    email,
    connectedAt: new Date().toISOString(),
    lastError: '',
  })
  tokenCache.set(userId, { token: tokens.access_token, until: Date.now() + (Number(tokens.expires_in) - 120) * 1000 })
}

export async function saveGoogleSettings(db, userId, config, patch) {
  const integrations = { ...(config.integrations || {}), google: { ...googleSettings(config), ...patch } }
  const { error } = await db
    .from('studio_settings')
    .update({ integrations, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
  if (error) throw new Error(`Unable to save Google settings: ${error.message}`)
  config.integrations = integrations
}

const tokenCache = new Map() // userId -> { token, until }
async function accessToken(config) {
  const cached = tokenCache.get(config.userId)
  if (cached && cached.until > Date.now()) return cached.token
  const t = await tokenRequest({
    client_id: googleSettings(config).clientId,
    client_secret: config.secrets.googleClientSecret,
    refresh_token: config.secrets.googleRefreshToken,
    grant_type: 'refresh_token',
  })
  tokenCache.set(config.userId, { token: t.access_token, until: Date.now() + (Number(t.expires_in) - 120) * 1000 })
  return t.access_token
}

export async function googleApi(config, path, { method = 'GET', body } = {}) {
  const r = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken(config)}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (r.status === 204) return null
  const payload = await r.json().catch(() => ({}))
  if (!r.ok)
    throw Object.assign(new Error(payload.error?.message || `Google Calendar error (${r.status})`), {
      status: r.status,
    })
  return payload
}

export async function disconnect(db, userId) {
  const config = await loadStudioConfig(db, userId)
  if (config.secrets.googleRefreshToken)
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(config.secrets.googleRefreshToken)}`, {
      method: 'POST',
    }).catch(() => {})
  await saveStudioSecrets(db, userId, { googleRefreshToken: null })
  await saveGoogleSettings(db, userId, config, { connected: false, email: '', lastError: '' })
  tokenCache.delete(userId)
}

// ── Times ───────────────────────────────────────────────────────────
const pad = (n) => String(n).padStart(2, '0')
// "2026-12-07" + "09:00" + 90 min → "2026-12-07T10:30:00" (wall-clock time, no zone).
export function addMinutes(date, time, minutes) {
  const [y, m, d] = date.split('-').map(Number),
    [hh, mm] = time.split(':').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d, hh, mm) + minutes * 60000)
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}T${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:00`
}
// Wall-clock date and minutes of an instant in a time zone.
function localParts(iso, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) }
}

// Busy times in Google for one day, as blocked times the booking page understands.
const busyCache = new Map() // `${userId}|${date}` -> { at, blocks }
export async function busyBlocks(config, date, timeZone) {
  const key = `${config.userId}|${date}`
  const hit = busyCache.get(key)
  if (hit && Date.now() - hit.at < 60000) return hit.blocks
  const g = googleSettings(config)
  const from = new Date(Date.parse(`${date}T00:00:00Z`) - 36 * 3600000).toISOString(),
    to = new Date(Date.parse(`${date}T00:00:00Z`) + 60 * 3600000).toISOString()
  const result = await googleApi(config, '/freeBusy', {
    method: 'POST',
    body: { timeMin: from, timeMax: to, items: [{ id: g.calendarId || 'primary' }] },
  })
  const busy = result?.calendars?.[g.calendarId || 'primary']?.busy || []
  const hhmm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
  const blocks = []
  for (const b of busy) {
    const s = localParts(b.start, timeZone),
      e = localParts(b.end, timeZone)
    if (e.date < date || s.date > date) continue
    const start = s.date < date ? 0 : s.minutes,
      end = e.date > date ? 1440 : e.minutes
    if (end > start) blocks.push({ date, start: hhmm(start), end: end >= 1440 ? '24:00' : hhmm(end) })
  }
  busyCache.set(key, { at: Date.now(), blocks })
  if (busyCache.size > 500) busyCache.clear()
  return blocks
}
