import { needsStepUp, requireUser } from '../../lib/api-auth'
import { logSecurityEvent } from '../../lib/securityLog'
import { decryptText, encryptText, vaultReady } from '../../lib/vault'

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
      const context = String(req.body?.context || '').slice(0, 120)
      if (needsStepUp(auth)) {
        await logSecurityEvent(auth, req, 'password_reveal_blocked', context ? { item: context } : {})
        return res.status(423).json({ error: 'Confirm with your passkey first', code: 'locked' })
      }
      const text = decryptText(auth.user.id, req.body?.cipher)
      await logSecurityEvent(auth, req, 'password_revealed', context ? { item: context } : {})
      return res.status(200).json({ text })
    }
    // Handover for a client: every saved password on one checklist at once (passkey needed).
    if (action === 'decryptMany') {
      const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 200) : []
      const context = String(req.body?.context || '').slice(0, 120)
      if (needsStepUp(auth)) {
        await logSecurityEvent(auth, req, 'handover_blocked', context ? { item: context } : {})
        return res.status(423).json({ error: 'Confirm with your passkey first', code: 'locked' })
      }
      const texts = {}
      for (const item of items) {
        const id = String(item?.id || '').slice(0, 80)
        if (!id) continue
        try { texts[id] = decryptText(auth.user.id, item.cipher) } catch { texts[id] = null }
      }
      await logSecurityEvent(auth, req, 'handover_exported', { ...(context ? { item: context } : {}), passwords: Object.values(texts).filter(t => t !== null).length })
      return res.status(200).json({ texts })
    }
  } catch (error) {
    return res.status(400).json({ error: action === 'decrypt' ? 'That password could not be read. Save it again.' : (error.message || 'Could not save that') })
  }
  return res.status(400).json({ error: 'Unknown action' })
}
