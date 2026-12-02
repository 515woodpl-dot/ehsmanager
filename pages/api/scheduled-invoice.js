import { requireUser } from '../../lib/api-auth'

// Studio only: "Send later" for invoices. The server emails them at the chosen
// time (see /api/cron/send-scheduled), even when the app is closed.
//   { action: 'list', invoiceId? }                       → { scheduled: [...] } (upcoming + recent)
//   { action: 'schedule', invoiceId, sendAt, subject, message } → { scheduled }
//   { action: 'cancel', id }                              → { cancelled: true }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FIELDS = 'id, invoice_id, client_id, send_at, subject, status, result, sent_at, created_at'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const auth = await requireUser(req, res)
  if (!auth) return
  const userId = auth.user.id
  const action = String(req.body?.action || '')

  if (action === 'list') {
    let query = auth.db.from('scheduled_sends').select(FIELDS).eq('user_id', userId)
    const invoiceId = String(req.body?.invoiceId || '')
    if (invoiceId) {
      if (!UUID.test(invoiceId)) return res.status(400).json({ error: 'Bad invoice' })
      query = query.eq('invoice_id', invoiceId)
    } else {
      // Upcoming, plus anything from the last 30 days so problems stay visible.
      query = query.or(`status.eq.scheduled,send_at.gte.${new Date(Date.now() - 30 * 86400000).toISOString()}`)
    }
    const { data, error } = await query.order('send_at', { ascending: true }).limit(200)
    if (error) return res.status(500).json({ error: 'Could not load scheduled invoices' })
    return res.status(200).json({ scheduled: data || [] })
  }

  if (action === 'schedule') {
    const invoiceId = String(req.body?.invoiceId || '')
    if (!UUID.test(invoiceId)) return res.status(400).json({ error: 'Bad invoice' })
    const sendAt = new Date(String(req.body?.sendAt || ''))
    if (isNaN(sendAt)) return res.status(400).json({ error: 'Pick a date and time' })
    if (sendAt.getTime() < Date.now() + 60 * 1000) return res.status(400).json({ error: 'Pick a time at least a minute from now' })
    if (sendAt.getTime() > Date.now() + 366 * 86400000) return res.status(400).json({ error: 'Pick a date within the next year' })
    const { data: invoice } = await auth.db.from('invoices').select('id, client_id').eq('id', invoiceId).eq('user_id', userId).maybeSingle()
    // A just-created invoice may still be saving: 404 lets the app retry.
    if (!invoice) return res.status(404).json({ error: 'The invoice is still saving. Try again in a moment.' })
    if (!invoice.client_id) return res.status(400).json({ error: 'Invoice has no linked client' })
    const { data: client } = await auth.db.from('clients').select('email').eq('id', invoice.client_id).eq('user_id', userId).maybeSingle()
    if (!client?.email) return res.status(400).json({ error: 'Client email is missing' })
    const row = {
      user_id: userId, invoice_id: invoiceId, client_id: invoice.client_id, send_at: sendAt.toISOString(),
      subject: typeof req.body?.subject === 'string' ? req.body.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : '',
      message: typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 5000) : '',
      status: 'scheduled',
    }
    const { data, error } = await auth.db.from('scheduled_sends').insert(row).select(FIELDS).single()
    if (error) return res.status(500).json({ error: 'Could not schedule the invoice' })
    return res.status(200).json({ scheduled: data })
  }

  if (action === 'cancel') {
    const id = String(req.body?.id || '')
    if (!UUID.test(id)) return res.status(400).json({ error: 'Bad id' })
    const { data, error } = await auth.db.from('scheduled_sends').update({ status: 'cancelled' })
      .eq('id', id).eq('user_id', userId).eq('status', 'scheduled').select('id')
    if (error) return res.status(500).json({ error: 'Could not cancel' })
    if (!data?.length) return res.status(409).json({ error: 'Already sent or cancelled' })
    return res.status(200).json({ cancelled: true })
  }

  return res.status(400).json({ error: 'Unknown action' })
}
