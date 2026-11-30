import { unlink } from 'fs/promises'
import { requireUser } from '../../lib/api-auth'
import { UUID, filePath, signDownload } from '../../lib/clientFiles'
import { lockedOut } from '../../lib/passkeys'

// Studio only: open a saved file (returns a link that works for 10 minutes),
// delete one, or delete every file of a client.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const auth = await requireUser(req, res)
  if (!auth) return
  const userId = auth.user.id
  const action = String(req.body?.action || '')
  const remove = async row => { await unlink(filePath(userId, row.id, row.ext)).catch(() => {}); await auth.db.from('client_files').delete().eq('id', row.id).eq('user_id', userId) }

  if (action === 'link' || action === 'delete') {
    const id = String(req.body?.id || '')
    if (!UUID.test(id)) return res.status(400).json({ error: 'Bad file' })
    const { data: row } = await auth.db.from('client_files').select('id, ext').eq('id', id).eq('user_id', userId).maybeSingle()
    if (!row) return res.status(404).json({ error: 'File not found' })
    // Opening and deleting a single file both need the passkey when the lock is on.
    if (await lockedOut(auth.db, userId, req)) return res.status(423).json({ error: 'Unlock with your passkey first', code: 'locked' })
    if (action === 'delete') { await remove(row); return res.status(200).json({ deleted: true }) }
    try { return res.status(200).json({ url: `/api/client-file-download?t=${signDownload(row.id)}` }) } catch { return res.status(503).json({ error: 'Set CONTRACT_SIGNING_SECRET on the server to open files' }) }
  }
  if (action === 'purge') {
    const clientId = String(req.body?.clientId || '')
    if (!UUID.test(clientId)) return res.status(400).json({ error: 'Bad client' })
    const { data: rows } = await auth.db.from('client_files').select('id, ext').eq('client_id', clientId).eq('user_id', userId)
    for (const row of rows || []) await remove(row)
    return res.status(200).json({ deleted: (rows || []).length })
  }
  return res.status(400).json({ error: 'Unknown action' })
}
