import crypto from 'crypto'
import { createServiceClient } from '../../../lib/pibase'
import { loadStudioConfig } from '../../../lib/studioConfig'
import { sendInvoiceEmail } from '../../../lib/invoiceEmail'
import { notifyStudio } from '../../../lib/push'

// Server job: emails invoices whose "Send later" time has come. Called every
// minute by cron on the server (/etc/cron.d/ehs-515-scheduled-invoices) with the
// CRON_SECRET from .env.local. Each row is claimed before sending, so it is
// never sent twice, and an invoice that is already paid is skipped.
const RETRY_NOTE = 'Retrying after an interruption'
const sameSecret = (a, b) => {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''))
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y)
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!process.env.CRON_SECRET) return res.status(503).json({ error: 'CRON_SECRET is not set' })
  if (!sameSecret(req.headers['x-cron-secret'], process.env.CRON_SECRET)) return res.status(401).json({ error: 'Unauthorized' })
  const db = createServiceClient()
  if (!db) return res.status(500).json({ error: 'Database not configured' })

  // A run that stopped mid-send leaves a row in "sending" (sent_at = when it was claimed).
  // After 15 minutes it is tried once more with the SAME idempotency key: if the first try
  // did reach Resend, Resend does not send it again. A second interruption is reported.
  const stale = new Date(Date.now() - 15 * 60000).toISOString()
  const { data: stuck } = await db.from('scheduled_sends').select('id, result').eq('status', 'sending').lt('sent_at', stale)
  for (const row of stuck || []) {
    const again = row.result !== RETRY_NOTE
    await db.from('scheduled_sends').update(again ? { status: 'scheduled', result: RETRY_NOTE } : { status: 'failed', result: 'Interrupted twice while sending. Check with the client before sending it again.' })
      .eq('id', row.id).eq('status', 'sending')
  }

  const { data: due, error } = await db.from('scheduled_sends').select('id, user_id, invoice_id, subject, message')
    .eq('status', 'scheduled').lte('send_at', new Date().toISOString()).order('send_at', { ascending: true }).limit(20)
  if (error) return res.status(500).json({ error: error.message })

  const results = []
  const configs = new Map()
  for (const job of due || []) {
    const { data: claimed } = await db.from('scheduled_sends').update({ status: 'sending', sent_at: new Date().toISOString() }).eq('id', job.id).eq('status', 'scheduled').select('id')
    if (!claimed?.length) continue // cancelled or taken by another run
    let status = 'sent', result = '', label = 'Invoice', clientName = ''
    try {
      const { data: invoice } = await db.from('invoices').select('status, number').eq('id', job.invoice_id).eq('user_id', job.user_id).maybeSingle()
      label = invoice?.number || 'Invoice'
      if (!invoice) { status = 'failed'; result = 'The invoice was deleted' }
      else if (invoice.status === 'paid') { status = 'skipped'; result = 'Already paid, so it was not sent' }
      else {
        if (!configs.has(job.user_id)) configs.set(job.user_id, await loadStudioConfig(db, job.user_id))
        const sent = await sendInvoiceEmail({ db, config: configs.get(job.user_id), userId: job.user_id, invoiceId: job.invoice_id, subject: job.subject, message: job.message, idempotencyKey: `scheduled-invoice-${job.id}` })
        clientName = sent.clientName || ''
        result = `Sent to ${sent.to}`
      }
    } catch (e) {
      // Same key, different content: the first try was accepted by Resend.
      if (/idempotent/i.test(`${e.code || ''} ${e.message || ''}`)) { status = 'sent'; result = 'Sent (confirmed after an interruption)' }
      else { status = 'failed'; result = String(e.message || 'Could not send').slice(0, 300) }
    }
    await db.from('scheduled_sends').update({ status, result, sent_at: status === 'sent' ? new Date().toISOString() : null }).eq('id', job.id)
    await notifyStudio(db, job.user_id, {
      type: 'scheduledInvoice', tag: `scheduled-${job.id}`, url: '/?view=finances',
      title: status === 'sent' ? `Invoice ${label} sent` : status === 'skipped' ? `Invoice ${label} not sent` : `Invoice ${label} could not be sent`,
      body: status === 'sent' ? `Scheduled email went to ${clientName || 'the client'}.` : result,
    })
    results.push({ id: job.id, status })
  }
  return res.status(200).json({ processed: results.length, results })
}
