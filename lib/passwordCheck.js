// Server only: confirms the signed-in person's account password through PiBase's
// own sign-in, then ends that one temporary session again (scope=local).
export async function passwordMatches(email, password) {
  const base = process.env.PIBASE_INTERNAL_URL || process.env.NEXT_PUBLIC_PIBASE_URL
  const anon = process.env.NEXT_PUBLIC_PIBASE_ANON_KEY
  if (!base || !anon || !email || !password) return false
  const response = await fetch(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
  if (response.status === 429) throw new Error('Too many tries. Wait a minute and try again.')
  if (!response.ok) return false
  const session = await response.json().catch(() => ({}))
  if (session.access_token) {
    await fetch(`${base}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${session.access_token}` } }).catch(() => {})
  }
  return true
}
