import { requireUser } from '../../../lib/api-auth'
import { saveStudioSecrets } from '../../../lib/studioConfig'
import { authUrl, disconnect, googleRedirectUri, googleSettings, saveGoogleSettings } from '../../../lib/google'
import { syncStudio } from '../../../lib/googleSync'

// Studio only: Google Calendar settings (Settings → Google Calendar).
//   { action: 'status' }                          → settings, redirect URI, whether keys are saved
//   { action: 'credentials', clientId, clientSecret }
//   { action: 'connect' }                         → { url } to Google's sign-in page
//   { action: 'options', sync, blockBusy, calendarId }
//   { action: 'sync' }                            → runs the sync now
//   { action: 'disconnect' }
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const auth = await requireUser(req, res)
  if (!auth) return
  const { config, db } = auth
  const userId = auth.user.id
  const status = () => {
    const g = googleSettings(config)
    return {
      google: {
        clientId: g.clientId,
        email: g.email,
        calendarId: g.calendarId,
        sync: g.sync !== false,
        blockBusy: g.blockBusy !== false,
        connected: !!(g.connected && config.secrets.googleRefreshToken),
        lastSyncAt: g.lastSyncAt || null,
        lastError: g.lastError || '',
      },
      hasSecret: !!config.secrets.googleClientSecret,
      redirectUri: googleRedirectUri(),
    }
  }
  try {
    const action = String(req.body?.action || '')
    if (action === 'status') return res.status(200).json(status())
    if (action === 'credentials') {
      const clientId = String(req.body?.clientId || '').trim()
      const clientSecret = String(req.body?.clientSecret || '').trim()
      if (!/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(clientId))
        return res.status(400).json({ error: 'The Client ID ends with .apps.googleusercontent.com' })
      if (clientSecret && clientSecret.length < 20)
        return res.status(400).json({ error: 'That Client secret looks too short' })
      if (clientSecret) {
        await saveStudioSecrets(db, userId, { googleClientSecret: clientSecret })
        config.secrets.googleClientSecret = clientSecret
      }
      await saveGoogleSettings(db, userId, config, { clientId })
      return res.status(200).json(status())
    }
    if (action === 'connect') {
      const g = googleSettings(config)
      if (!g.clientId || !config.secrets.googleClientSecret)
        return res.status(400).json({ error: 'Save the Client ID and Client secret first' })
      return res.status(200).json({ url: authUrl(config, userId) })
    }
    if (action === 'options') {
      const calendarId =
        String(req.body?.calendarId ?? googleSettings(config).calendarId)
          .trim()
          .slice(0, 200) || 'primary'
      await saveGoogleSettings(db, userId, config, {
        sync: req.body?.sync !== false,
        blockBusy: req.body?.blockBusy !== false,
        calendarId,
      })
      return res.status(200).json(status())
    }
    if (action === 'sync') {
      const result = await syncStudio(db, config)
      return res.status(200).json({ ...status(), result })
    }
    if (action === 'disconnect') {
      await disconnect(db, userId)
      const now = status()
      return res.status(200).json({ ...now, google: { ...now.google, connected: false, email: '' } })
    }
    return res.status(400).json({ error: 'Unknown action' })
  } catch (error) {
    console.error('[google]', error.message)
    return res
      .status(error.status && error.status < 500 ? 400 : 500)
      .json({ error: error.message || 'Google Calendar request failed' })
  }
}
