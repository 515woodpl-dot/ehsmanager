import { randomUUID } from 'crypto'
import { mkdir, unlink, writeFile } from 'fs/promises'
import path from 'path'
import { requireUser } from '../../lib/api-auth'
import { CATEGORIES, CHUNK, KINDS, MAX_CHUNKS, UUID, assemble, cleanName, cleanupStale, detectType, filePath, removeUpload, saveChunk } from '../../lib/clientFiles'

// Studio only: receives a PDF or photo in small pieces (the web server limits a
// request to 1 MB), checks it really is a PDF/photo, then saves it for a client.
export const config = { api: { bodyParser: false } }
const MAX_BODY = CHUNK + 64 * 1024

const readBody = req => new Promise((resolve, reject) => {
  const chunks = []; let size = 0
  req.on('data', chunk => { size += chunk.length; if (size > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy() } else chunks.push(chunk) })
  req.on('end', () => resolve(Buffer.concat(chunks)))
  req.on('error', reject)
})

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const auth = await requireUser(req, res)
  if (!auth) return
  const { upload, i, n, clientId, name, kind, category, note } = req.query
  const index = Number(i), total = Number(n)
  if (!UUID.test(String(upload || '')) || !UUID.test(String(clientId || '')) || !Number.isInteger(index) || !Number.isInteger(total) || total < 1 || total > MAX_CHUNKS || index < 0 || index >= total) {
    return res.status(400).json({ error: 'Bad upload request' })
  }
  let bytes
  try { bytes = await readBody(req) } catch (error) { return res.status(error.status || 400).json({ error: 'That upload piece is too large' }) }
  if (!bytes.length) return res.status(400).json({ error: 'Empty upload' })
  const userId = auth.user.id
  try {
    if (index === 0) await cleanupStale(userId)
    await saveChunk(userId, upload, index, bytes)
    if (index < total - 1) return res.status(200).json({ received: index })

    const { data: client } = await auth.db.from('clients').select('id').eq('id', clientId).eq('user_id', userId).maybeSingle()
    if (!client) { await removeUpload(userId, upload); return res.status(404).json({ error: 'Client not found' }) }
    const file = await assemble(userId, upload, total)
    const type = detectType(file)
    if (!type) { await removeUpload(userId, upload); return res.status(400).json({ error: 'Only PDF files and photos (JPG, PNG, WebP) can be saved' }) }

    const id = randomUUID()
    const target = filePath(userId, id, type.ext)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, file, { flag: 'wx' })
    const row = { id, user_id: userId, client_id: clientId, name: cleanName(name), kind: KINDS.includes(String(kind)) ? String(kind) : 'Other', category: CATEGORIES.includes(String(category)) ? String(category) : 'Other', mime: type.mime, ext: type.ext, size: file.length, note: String(note || '').slice(0, 300) || null }
    const { data, error } = await auth.db.from('client_files').insert(row).select('id, name, kind, category, mime, size, note, created_at').single()
    if (error) { await unlink(target).catch(() => {}); console.error('[client-file-upload] db', error.message); return res.status(500).json({ error: 'Could not save the file record' }) }
    await removeUpload(userId, upload)
    return res.status(201).json({ file: data })
  } catch (error) {
    console.error('[client-file-upload]', error.message)
    return res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not save the file on the server' })
  }
}
