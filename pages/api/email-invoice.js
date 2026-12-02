import { requireUser } from '../../lib/api-auth'
import { sendInvoiceEmail } from '../../lib/invoiceEmail'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  const auth = await requireUser(req, res)
  if (!auth) return
  const invoiceId = req.body?.invoice?.id
  if (!invoiceId) return res.status(400).json({ error: 'Missing invoice ID' })
  try {
    const sent = await sendInvoiceEmail({ db: auth.db, config: auth.config, userId: auth.user.id, invoiceId, subject: req.body?.subject, message: req.body?.message })
    return res.status(200).json({ id: sent.id })
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || 'Could not send the invoice' })
  }
}
