// Asks the person to confirm with their passkey. <UnlockHost /> shows the prompt
// (a PiBase passkey check that upgrades the session to aal2) and resolves once done.
export function requestUnlock() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('Passkey check needed'))
    window.dispatchEvent(new CustomEvent('ehs:unlock-needed', { detail: { resolve, reject } }))
  })
}
