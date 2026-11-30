// Server only: writes one row to the append-only security log. Never throws, so
// logging can't break the action itself.
const ipOf = req => String(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket?.remoteAddress || '').trim().slice(0, 64)

export async function logSecurityEvent(auth, req, action, detail = {}) {
  try {
    const { error } = await auth.db.from('security_events').insert({
      user_id: auth.user.id, action: String(action).slice(0, 60), detail,
      ip: ipOf(req) || null, user_agent: String(req.headers['user-agent'] || '').slice(0, 200) || null,
    })
    if (error) console.error('[security-log]', error.message)
  } catch (error) {
    console.error('[security-log]', error.message)
  }
}
