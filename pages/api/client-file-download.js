import { createReadStream } from 'fs'
import { stat } from 'fs/promises'
import { createServiceClient } from '../../lib/pibase'
import { filePath, verifyDownload } from '../../lib/clientFiles'

// Opens a saved file. The link comes from a signed-in studio session and
// expires after 10 minutes; nothing else can reach the files.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end()
  const fileId = verifyDownload(req.query.t)
  if (!fileId) return res.status(403).send('This link has expired. Open the file again from the app.')
  const db = createServiceClient()
  const { data: row } = db ? await db.from('client_files').select('id, user_id, name, mime, ext').eq('id', fileId).maybeSingle() : { data: null }
  if (!row) return res.status(404).send('File not found')
  const target = filePath(row.user_id, row.id, row.ext)
  const info = await stat(target).catch(() => null)
  if (!info) return res.status(404).send('File not found')
  const filename = /\.[a-z0-9]{2,4}$/i.test(row.name) ? row.name : `${row.name}.${row.ext}`
  res.setHeader('Content-Type', row.mime)
  res.setHeader('Content-Length', info.size)
  res.setHeader('Content-Disposition', `inline; filename="${filename.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(filename)}`)
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  const stream = createReadStream(target)
  stream.on('error', () => res.destroy())
  stream.pipe(res)
}
