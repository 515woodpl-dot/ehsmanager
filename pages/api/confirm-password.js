import { requireUser } from '../../lib/api-auth'
import { passwordMatches } from '../../lib/passwordCheck'

// Studio only: checks the account password before the first passkey is added.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const auth = await requireUser(req, res)
  if (!auth) return
  try {
    if (!(await passwordMatches(auth.user.email, String(req.body?.password || '')))) return res.status(401).json({ error: 'That is not your account password.' })
  } catch (error) {
    return res.status(429).json({ error: error.message })
  }
  return res.status(200).json({ ok: true })
}
