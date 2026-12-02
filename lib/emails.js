// A project can have more than one email: the main one plus "also email" addresses that
// are copied (CC) on every email the studio sends that client.
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/

// "a@x.com; b@y.com, c@z.com" → ['a@x.com', 'b@y.com', 'c@z.com'] (valid, no repeats)
export function splitEmails(value) {
  const seen = new Set(), out = []
  for (const part of String(value || '').split(/[\s,;]+/)) {
    const email = part.trim().replace(/^<|>$/g, '')
    if (!EMAIL.test(email) || seen.has(email.toLowerCase())) continue
    seen.add(email.toLowerCase()); out.push(email)
  }
  return out
}

// Main email + extra emails from what was typed. Extra addresses typed into the main box
// move to "also email".
export function normaliseProjectEmails(email, ccEmails) {
  const [main = '', ...extra] = splitEmails(email)
  const cc = splitEmails([...extra, ...splitEmails(ccEmails)].join(',')).filter(e => e.toLowerCase() !== main.toLowerCase())
  return { email: main, ccEmails: cc.slice(0, 10).join(', ') }
}
