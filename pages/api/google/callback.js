import { createServiceClient } from '../../../lib/pibase'
import { finishConnect, readState } from '../../../lib/google'
import { loadStudioConfig } from '../../../lib/studioConfig'
import { syncStudio } from '../../../lib/googleSync'

// Google sends the browser back here after "Connect Google Calendar". The signed
// state says which studio started it; the code is swapped for a long-term key.
export default async function handler(req, res) {
  const back = (result, message = '') =>
    res.redirect(
      302,
      `/?view=settings&google=${result}${message ? `&reason=${encodeURIComponent(message.slice(0, 160))}` : ''}`,
    )
  const userId = readState(req.query.state)
  if (!userId) return back('error', 'The sign-in link expired. Please try again.')
  if (req.query.error)
    return back(
      'error',
      req.query.error === 'access_denied' ? 'Google access was not allowed.' : String(req.query.error),
    )
  const db = createServiceClient()
  if (!db || !req.query.code) return back('error', 'Missing sign-in code')
  try {
    await finishConnect(db, userId, String(req.query.code))
    // First sync straight away so upcoming meetings appear now.
    syncStudio(db, await loadStudioConfig(db, userId)).catch((error) =>
      console.error('[google] first sync', error.message),
    )
    return back('connected')
  } catch (error) {
    console.error('[google] callback', error.message)
    return back('error', error.message)
  }
}
