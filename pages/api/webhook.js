import { createServiceClient } from '../../lib/pibase'
import { notifyStudio } from '../../lib/push'
import { defaultStudioId, getStripe, loadStudioConfig } from '../../lib/studioConfig'
import { applyPayment, applyRefund, invoiceFromRow } from '../../lib/invoices'
import { sendPaymentReceipt } from '../../lib/paymentReceipt'
import { readRawBody } from '../../lib/rawBody'
export const config = { api: { bodyParser: false } }
// Stripe events are small; anything far bigger is not from Stripe.
const getRawBody = (req) => readRawBody(req, 1024 * 1024)
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const sig = req.headers['stripe-signature']
  // Keys come from the studio's Settings (?studio=<id> on the webhook URL,
  // or STUDIO_OWNER_USER_ID), falling back to the server environment.
  const serviceDb = createServiceClient()
  const studioId = defaultStudioId(req)
  const config = serviceDb && studioId ? await loadStudioConfig(serviceDb, studioId) : null
  const stripe = config ? getStripe(config) : null
  const webhookSecret = config?.secrets.stripeWebhookSecret || process.env.STRIPE_WEBHOOK_SECRET
  if (!stripe || !webhookSecret) return res.status(503).json({ error: 'Stripe webhook is not configured' })
  let event
  try {
    const rawBody = await getRawBody(req).catch((error) => {
      if (error.status === 413) return null
      throw error
    })
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret)
  } catch (err) {
    return res.status(400).json({ error: `Webhook Error: ${err.message}` })
  }
  switch (event.type) {
    case 'payment_intent.succeeded': {
      const intent = event.data.object
      const db = createServiceClient()
      if (!db) return res.status(503).json({ error: 'Database not configured' })
      const { invoiceId, userId, label } = intent.metadata || {}
      if (!invoiceId || !userId) break
      // Stripe's processing fee, for the accounting report (gross − fee = deposit).
      let fee = null,
        payerEmail = ''
      for (let attempt = 0; attempt < 4 && intent.latest_charge && fee == null; attempt++) {
        try {
          if (attempt) await new Promise((done) => setTimeout(done, 1500))
          const charge = await stripe.charges.retrieve(intent.latest_charge, { expand: ['balance_transaction'] })
          payerEmail = charge?.billing_details?.email || charge?.receipt_email || payerEmail
          if (charge?.balance_transaction?.fee != null) fee = charge.balance_transaction.fee / 100
        } catch (error) {
          console.error('[webhook] fee lookup', error.message)
          break
        }
      }
      if (fee == null && intent.latest_charge) console.log('[webhook] fee not available yet for', intent.id)
      // Payments can be one installment or the whole balance. Each Stripe
      // payment is logged once (by its id), so a retried webhook is a no-op.
      // The update only applies if nobody changed `paid` in between.
      let credited = false
      for (let attempt = 0; attempt < 3 && !credited; attempt++) {
        const { data: row, error: lookupError } = await db
          .from('invoices')
          .select('id, amount, paid, status, due, line_items, client_id, client_name, number, rev')
          .eq('id', invoiceId)
          .eq('user_id', userId)
          .single()
        if (lookupError || !row) return res.status(500).json({ error: 'Linked invoice not found' })
        const invoice = invoiceFromRow(row)
        if ((invoice.lineData.payments || []).some((p) => p.intentId === intent.id)) {
          credited = true
          break
        }
        const updated = applyPayment(invoice, {
          id: `stripe-${intent.id}`,
          amount: intent.amount_received / 100,
          method: 'Stripe',
          intentId: intent.id,
          fee,
        })
        const { data: saved, error } = await db
          .from('invoices')
          .update({
            paid: updated.paid,
            status: updated.status,
            payment_method: 'Stripe',
            paid_at: updated.paidAt,
            line_items: updated.lineData,
            updated_at: new Date().toISOString(),
          })
          .eq('id', invoiceId)
          .eq('user_id', userId)
          .eq('rev', row.rev)
          .select('id') // only if unchanged since read
        if (error) return res.status(500).json({ error: 'Unable to update invoice' })
        if (saved?.length) {
          credited = true
          // The client's receipt (once per payment — retried webhooks stop above).
          const receipt = await sendPaymentReceipt(db, {
            userId,
            invoiceRow: row,
            amount: intent.amount_received / 100,
            paidTotal: updated.paid,
            fallbackEmail: payerEmail || intent.receipt_email || '',
          })
          if (receipt.error) console.error('[webhook] receipt', receipt.error)
          await notifyStudio(db, userId, {
            type: 'payments',
            title: `💰 Payment received`,
            body: `$${(intent.amount_received / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })} paid online${label ? ` · ${label}` : ''}${updated.status === 'paid' ? ' · invoice paid in full' : ''}`,
            url: '/?view=invoices',
            tag: `payment-${intent.id}`,
          })
        }
      }
      if (!credited) return res.status(500).json({ error: 'Invoice changed while recording payment, retry' })
      break
    }
    case 'charge.refunded': {
      // Full or partial refunds made in the Stripe Dashboard. amount_refunded
      // is a running total, so only the part not yet recorded is added;
      // retried webhooks change nothing.
      const charge = event.data.object
      const db = createServiceClient()
      if (!db || !charge.payment_intent) break
      const intent = await stripe.paymentIntents.retrieve(
        typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent.id,
      )
      const { invoiceId, userId } = intent.metadata || {}
      if (!invoiceId || !userId) break
      let recordedRefund = false
      for (let attempt = 0; attempt < 4; attempt++) {
        const { data: row } = await db
          .from('invoices')
          .select('id, amount, paid, status, due, line_items, rev')
          .eq('id', invoiceId)
          .eq('user_id', userId)
          .single()
        if (!row) {
          recordedRefund = true
          break
        } // invoice deleted: nothing to record
        const invoice = invoiceFromRow(row)
        const recorded = -(invoice.lineData.payments || [])
          .filter((p) => p.refundOf === intent.id)
          .reduce((s, p) => s + (Number(p.amount) || 0), 0)
        const owed = Math.round((charge.amount_refunded / 100 - recorded) * 100) / 100
        if (owed <= 0) {
          recordedRefund = true
          break
        } // already recorded (retried event)
        const updated = applyRefund(invoice, {
          id: `refund-${charge.id}-${charge.amount_refunded}`,
          amount: owed,
          method: 'Stripe refund',
          refundOf: intent.id,
        })
        const { data: saved } = await db
          .from('invoices')
          .update({
            paid: updated.paid,
            status: updated.status,
            paid_at: updated.paidAt,
            line_items: updated.lineData,
            updated_at: new Date().toISOString(),
          })
          .eq('id', invoiceId)
          .eq('user_id', userId)
          .eq('rev', row.rev)
          .select('id')
        if (saved?.length) {
          recordedRefund = true
          await notifyStudio(db, userId, {
            type: 'payments',
            title: 'Refund recorded',
            body: `$${owed.toFixed(2)} refunded in Stripe`,
          }).catch(() => {})
          break
        }
      }
      // Not recorded: answer with an error so Stripe sends the event again later.
      if (!recordedRefund) return res.status(500).json({ error: 'Refund not recorded yet, retry' })
      break
    }
    case 'payment_intent.payment_failed': {
      console.log(`❌ Payment failed: ${event.data.object.metadata.clientName}`)
      break
    }
  }
  res.status(200).json({ received: true })
}
