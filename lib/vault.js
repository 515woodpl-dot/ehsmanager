// Server only: encrypts short secrets (website logins) before they are saved.
// AES-256-GCM, a key derived from the server's SETTINGS_ENCRYPTION_KEY, and the
// signed-in user's id bound in as authenticated data so a value can't be moved
// to another account. Format: v1.<iv>.<tag>.<ciphertext> (all base64).
import crypto from 'crypto'

const MAX_LENGTH = 4000 // passwords and API keys (some keys are long tokens)
const keyFor = () => {
  const secret = process.env.SETTINGS_ENCRYPTION_KEY || process.env.CONTRACT_SIGNING_SECRET
  return secret ? crypto.createHash('sha256').update(`515-vault:${secret}`).digest() : null
}
export const vaultReady = () => !!keyFor()

export function encryptText(userId, text) {
  const key = keyFor()
  if (!key) throw new Error('The server has no encryption key')
  const value = String(text ?? '')
  if (value.length > MAX_LENGTH) throw new Error('That is too long')
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(String(userId)))
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), body.toString('base64')].join('.')
}

export function decryptText(userId, payload) {
  const key = keyFor()
  if (!key) throw new Error('The server has no encryption key')
  const [version, iv, tag, body] = String(payload || '').split('.')
  if (version !== 'v1' || !iv || !tag || !body) throw new Error('Not a saved password')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'))
  decipher.setAAD(Buffer.from(String(userId)))
  decipher.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8')
}
