// Small in-memory rate limiter for public endpoints (the app runs as one
// process, so memory is shared by every request). Keyed by visitor IP.
const buckets = new Map()

export const clientIp = (req) =>
  String(
    req.headers['x-real-ip'] ||
      String(req.headers['x-forwarded-for'] || '').split(',')[0] ||
      req.socket?.remoteAddress ||
      '',
  ).trim()

// true when this key has used up `limit` requests in the last `windowMs`.
export function overLimit(name, key, { limit, windowMs }) {
  const now = Date.now()
  const id = `${name}:${key}`
  const recent = (buckets.get(id) || []).filter((at) => now - at < windowMs)
  if (recent.length >= limit) {
    buckets.set(id, recent)
    return true
  }
  recent.push(now)
  buckets.set(id, recent)
  if (buckets.size > 5000) {
    // forget the oldest visitors so memory stays small
    for (const old of buckets.keys()) {
      buckets.delete(old)
      if (buckets.size <= 4000) break
    }
  }
  return false
}
