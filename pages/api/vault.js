import { requireUser } from '../../lib/api-auth'
import { decryptText, encryptText, vaultReady } from '../../lib/vault'
import { lockedOut } from '../../lib/passkeys'

// Studio only: encrypts a password before it is saved on a checklist step, and
// decrypts it again when you tap Show or Copy. The plain text is never stored
// and never written to a log.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const auth = await requireUser(req, res)
  if (!auth) return
  if (!vaultReady()) return res.status(503).json({ error: 'Saving passwords is not set up on the server' })
  const action = String(req.body?.action || '')
  try {
    if (action === 'encrypt') return res.status(200).json({ cipher: encryptText(auth.user.id, req.body?.text) })
    if (action === 'decrypt') {
      if (await lockedOut(auth.db, auth.user.id, req)) return res.status(423).json({ error: 'Unlock with your passkey first', code: 'locked' })
      return res.status(200).json({ text: decryptText(auth.user.id, req.body?.cipher) })
    }
  } catch (error) {
    return res.status(400).json({ error: action === 'decrypt' ? 'That password could not be read. Save it again.' : (error.message || 'Could not save that') })
  }
  return res.status(400).json({ error: 'Unknown action' })
}
