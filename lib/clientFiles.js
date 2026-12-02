// Server only: private files saved on a client (purchase invoices, receipts).
// They sit in FILES_DIR on the server's disk, outside the code folder, so deploys
// never touch them and the web server never serves them directly. Back this
// folder up with the database. Files are opened only through short-lived signed links.
import crypto from 'crypto'
import path from 'path'
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'fs/promises'

export const FILES_DIR = process.env.FILES_DIR || '/var/www/515-files'
export const CHUNK = 512 * 1024
export const MAX_FILE = 25 * 1024 * 1024
export const MAX_CHUNKS = Math.ceil(MAX_FILE / CHUNK)
export const KINDS = ['Invoice', 'Receipt', 'Contract', 'Other']
export const CATEGORIES = ['Domain', 'Hosting', 'Business email', 'Email API', 'Template', 'Payments', 'Software', 'Other']
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Trust the bytes, not the browser's label.
export function detectType(buf) {
  if (!buf || buf.length < 12) return null
  if (buf.subarray(0, Math.min(buf.length, 1024)).includes(Buffer.from('%PDF-'))) return { mime: 'application/pdf', ext: 'pdf' }
  if (buf[0] === 0xff && buf[1] === 0xd8) return { mime: 'image/jpeg', ext: 'jpg' }
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' }
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return { mime: 'image/webp', ext: 'webp' }
  return null
}

export const cleanName = name => String(name || 'file').replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'file'
export const filePath = (userId, id, ext) => path.join(/*turbopackIgnore: true*/ FILES_DIR, userId, `${id}.${ext}`)
const tmpDir = (userId, uploadId) => path.join(/*turbopackIgnore: true*/ FILES_DIR, '.tmp', userId, uploadId)

export async function saveChunk(userId, uploadId, index, bytes) {
  const dir = tmpDir(userId, uploadId)
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, String(index)), bytes)
}

export async function assemble(userId, uploadId, total) {
  const parts = []
  let size = 0
  for (let i = 0; i < total; i++) {
    let part
    try { part = await readFile(path.join(tmpDir(userId, uploadId), String(i))) } catch { throw Object.assign(new Error('Some parts of the upload are missing. Please try again.'), { status: 409 }) }
    size += part.length
    if (size > MAX_FILE) throw Object.assign(new Error('That file is too large (max 25 MB)'), { status: 413 })
    parts.push(part)
  }
  return Buffer.concat(parts)
}

export const removeUpload = (userId, uploadId) => rm(tmpDir(userId, uploadId), { recursive: true, force: true })

// Half-finished uploads older than a day are removed.
export async function cleanupStale(userId) {
  const base = path.join(/*turbopackIgnore: true*/ FILES_DIR, '.tmp', userId)
  try {
    for (const name of await readdir(base)) {
      const info = await stat(path.join(base, name)).catch(() => null)
      if (info && Date.now() - info.mtimeMs > 24 * 3600 * 1000) await rm(path.join(base, name), { recursive: true, force: true })
    }
  } catch {}
}

// ── Short-lived download links ────────────────────────────────────
const secret = () => process.env.CONTRACT_SIGNING_SECRET
export function signDownload(fileId, ttlSeconds = 600) {
  if (!secret()) throw new Error('Signing secret is not configured')
  const payload = Buffer.from(JSON.stringify({ f: fileId, exp: Math.floor(Date.now() / 1000) + ttlSeconds })).toString('base64url')
  const sig = crypto.createHmac('sha256', `515-file:${secret()}`).update(payload).digest('base64url')
  return `${payload}.${sig}`
}
export function verifyDownload(token) {
  if (!secret()) return null
  const [payload, sig] = String(token || '').split('.')
  if (!payload || !sig) return null
  const expected = crypto.createHmac('sha256', `515-file:${secret()}`).update(payload).digest('base64url')
  const a = Buffer.from(sig), b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return data?.f && UUID.test(data.f) && data.exp > Date.now() / 1000 ? data.f : null
  } catch { return null }
}
