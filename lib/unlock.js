// Browser side of the passkey lock. After you unlock with a passkey the server
// gives a short-lived token (15 minutes). It is kept for this tab only and sent
// with the requests that open saved passwords and client files.
const KEY = '515-unlock'
let memory = null

const load = () => {
  if (memory) return memory
  try { memory = JSON.parse(sessionStorage.getItem(KEY) || 'null') } catch { memory = null }
  return memory
}
export function unlockToken() {
  const saved = load()
  return saved && saved.expiresAt - 5000 > Date.now() ? saved.token : null
}
export const unlockExpiresAt = () => (unlockToken() ? load().expiresAt : 0)
export function setUnlock(unlock) {
  memory = { token: unlock.token, expiresAt: unlock.expiresAt }
  try { sessionStorage.setItem(KEY, JSON.stringify(memory)) } catch {}
  window.dispatchEvent(new CustomEvent('ehs:unlock-changed'))
}
export function clearUnlock() {
  memory = null
  try { sessionStorage.removeItem(KEY) } catch {}
  window.dispatchEvent(new CustomEvent('ehs:unlock-changed'))
}

// Asks the person to unlock. <UnlockHost /> shows the prompt; resolves once unlocked.
export function requestUnlock() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('Unlock needed'))
    window.dispatchEvent(new CustomEvent('ehs:unlock-needed', { detail: { resolve, reject } }))
  })
}
