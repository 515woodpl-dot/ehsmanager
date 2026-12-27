import { pibase } from './pibase'

// Calls one of the app's own API routes as the signed-in studio.
export async function authedFetch(path, init = {}) {
  const {
    data: { session },
  } = await pibase.auth.getSession()
  return fetch(path, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${session?.access_token || ''}` },
  })
}

// POST JSON; throws with the server's message when the request fails.
export async function authedJson(path, body) {
  const response = await authedFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'Something went wrong. Please try again.')
  return payload
}
