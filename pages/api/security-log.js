import { needsStepUp, requireUser } from '../../lib/api-auth'
import { logSecurityEvent } from '../../lib/securityLog'

// Studio only.
//  list  -> the newest security events and sign-ins (needs the passkey-confirmed session)
//  event -> records something that happened in the browser (passkey used, added, removed,
//           idle sign-out). Only these names are accepted.
const CLIENT_EVENTS = new Set(['passkey_signin', 'passkey_added', 'passkey_removed', 'signed_out_idle'])

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const auth = await requireUser(req, res)
  if (!auth) return
  const action = String(req.body?.action || '')

  if (action === 'event') {
    const type = String(req.body?.type || '')
    if (!CLIENT_EVENTS.has(type)) return res.status(400).json({ error: 'Unknown event' })
    const name = String(req.body?.name || '').slice(0, 80)
    await logSecurityEvent(auth, req, type, { ...(name ? { name } : {}), reported_by: 'app' })
    return res.status(200).json({ ok: true })
  }

  if (action === 'list') {
    if (needsStepUp(auth)) return res.status(423).json({ error: 'Confirm with your passkey first', code: 'locked' })
    const { data: events, error } = await auth.db.from('security_events').select('created_at, action, detail, ip, user_agent').eq('user_id', auth.user.id).order('created_at', { ascending: false }).limit(100)
    if (error) return res.status(500).json({ error: 'Could not load the security log' })
    // Sign-ins come from PiBase; the view only returns the caller's own rows.
    let signIns = []
    try {
      const base = process.env.PIBASE_INTERNAL_URL || process.env.NEXT_PUBLIC_PIBASE_URL
      const r = await fetch(`${base}/rest/v1/sign_in_history?select=created_at,success,reason,client_ip&order=created_at.desc&limit=50`, { headers: { apikey: process.env.NEXT_PUBLIC_PIBASE_ANON_KEY, Authorization: `Bearer ${auth.token}` } })
      if (r.ok) signIns = await r.json()
    } catch {}
    return res.status(200).json({ events: events || [], signIns: Array.isArray(signIns) ? signIns : [] })
  }
  return res.status(400).json({ error: 'Unknown action' })
}
