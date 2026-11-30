import { pibase } from './pibase'
import { requestUnlock } from './unlock'

// Calls one of the app's own API routes as the signed-in studio.
export async function authedFetch(path, init = {}) {
  const { data: { session } } = await pibase.auth.getSession()
  return fetch(path, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${session?.access_token || ''}` } })
}

// POST JSON. If the server says "locked" (this session has not used the passkey
// yet), the passkey prompt appears and the request is retried once.
export async function authedJson(path, body, canRetry = true) {
  const response = await authedFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const payload = await response.json().catch(() => ({}))
  if (response.status === 423 && payload.code === 'locked' && canRetry) {
    await requestUnlock()
    return authedJson(path, body, false)
  }
  if (!response.ok) throw new Error(payload.error || 'Something went wrong. Please try again.')
  return payload
}
