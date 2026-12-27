import crypto from 'crypto'
import { createServiceClient } from '../../../lib/pibase'
import { loadStudioConfig } from '../../../lib/studioConfig'
import { googleReady, saveGoogleSettings } from '../../../lib/google'
import { syncStudio } from '../../../lib/googleSync'

// Server job: puts meetings into each connected studio's Google Calendar. Called every
// minute by cron (/etc/cron.d/ehs-google-sync) with the CRON_SECRET from the app's env.
const sameSecret = (a, b) => {
  const x = Buffer.from(String(a || '')),
    y = Buffer.from(String(b || ''))
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y)
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!process.env.CRON_SECRET) return res.status(503).json({ error: 'CRON_SECRET is not set' })
  if (!sameSecret(req.headers['x-cron-secret'], process.env.CRON_SECRET))
    return res.status(401).json({ error: 'Unauthorized' })
  const db = createServiceClient()
  if (!db) return res.status(500).json({ error: 'Database not configured' })
  const { data: rows, error } = await db.from('studio_settings').select('user_id, integrations').limit(1000)
  if (error) return res.status(500).json({ error: error.message })
  const results = []
  for (const row of rows || []) {
    if (!row.integrations?.google?.connected) continue
    const config = await loadStudioConfig(db, row.user_id)
    if (!googleReady(config)) continue
    try {
      const result = await syncStudio(db, config)
      if (result.created || result.updated || result.removed)
        results.push({ studio: row.user_id.slice(0, 8), ...result })
    } catch (e) {
      console.error('[google-sync]', row.user_id.slice(0, 8), e.message)
      // Shown in Settings → Google Calendar; a revoked key there means "connect again".
      const message = e.code === 'invalid_grant' ? 'Google access was removed or expired. Connect again.' : e.message
      await saveGoogleSettings(db, row.user_id, config, {
        lastError: String(message).slice(0, 300),
        ...(e.code === 'invalid_grant' ? { connected: false } : {}),
      }).catch(() => {})
      results.push({ studio: row.user_id.slice(0, 8), error: String(message).slice(0, 120) })
    }
  }
  return res.status(200).json({ processed: results.length, results })
}
