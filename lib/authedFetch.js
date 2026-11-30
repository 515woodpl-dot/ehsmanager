import { pibase } from './pibase'
import { requestUnlock, unlockToken } from './unlock'

// Calls one of the app's own API routes as the signed-in studio. The passkey
// unlock token (if there is one) goes along for the routes that need it.
export async function authedFetch(path, init = {}) {
  const { data: { session } } = await pibase.auth.getSession()
  const unlock = unlockToken()
  return fetch(path, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${session?.access_token || ''}`, ...(unlock ? { 'X-Unlock': unlock } : {}) } })
}

// POST JSON. If the server says "locked" (saved passwords and files need your
// passkey), the unlock prompt appears and the request is retried once.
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
