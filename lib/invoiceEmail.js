import { emailWrap, sendStudioEmail, signOffHtml } from './email'
import { createInvoiceToken } from './signingTokens'
import { invoiceFromRow, payableOptions, paymentSchedule } from './invoices'

const escapeHtml = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const failure = (status, message) => Object.assign(new Error(message), { status })

// Emails one invoice to its client. Used by the "Email invoice" window and by the
// scheduler (Send later). Throws an Error with .status on a problem.
export async function sendInvoiceEmail({ db, config, userId, invoiceId, subject = '', message = '', idempotencyKey = null }) {
  const bizName = config.branding.businessName
  const ownerName = (config.branding.ownerName || '').split(' ')[0] || bizName

  const { data: row } = await db.from('invoices').select('*')
    .eq('id', invoiceId).eq('user_id', userId).single()
  if (!row) throw failure(404, 'Invoice not found')
  if (!row.client_id) throw failure(400, 'Invoice has no linked client')
  const { data: client } = await db.from('clients').select('name, email')
    .eq('id', row.client_id).eq('user_id', userId).single()
  if (!client?.email) throw failure(400, 'Client email is missing')
  const invoice = { ...row, client: row.client_name, lineItems: Array.isArray(row.line_items) ? row.line_items : row.line_items?.items || [] }
  const clientEmail = client.email
  const clientName = client.name

  const pct = invoice.amount > 0 ? Math.round((invoice.paid / invoice.amount) * 100) : 0
  const owing = invoice.amount - invoice.paid
  const fmt = n => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })
  const fmtDate = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'TBD'

  const plan = paymentSchedule(invoiceFromRow(row))
  const dueNow = payableOptions(invoiceFromRow(row))[0] || null
  const planHtml = plan.length > 1
    ? plan.map(p => `<div class="box-row"><span class="label">${escapeHtml(p.label)}${p.due ? ` · due ${fmtDate(p.due)}` : ''}</span><span class="value">${p.status === 'paid' ? 'Paid' : fmt(p.remaining)}</span></div>`).join('')
    : ''
  const statusLabel = invoice.status === 'paid' ? 'Paid in full' : invoice.status === 'partial' ? `${fmt(invoice.paid)} paid · ${fmt(owing)} remaining` : `${fmt(invoice.amount)} due`

  const lineItemsHtml = invoice.lineItems?.length
    ? invoice.lineItems.map(li => `<div class="box-row"><span class="label">${escapeHtml(li.name || li.description || 'Item')}${li.qty > 1 ? ` ×${Number(li.qty)}` : ''}</span><span class="value">${fmt((li.price || 0) * (li.qty || 1))}</span></div>`).join('')
    : ''

  const label = invoice.number || 'Invoice'
  let viewUrl = null
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://manager.515studio.net'
    viewUrl = new URL(`/invoice/${createInvoiceToken(invoice.id)}`, baseUrl).toString()
  } catch {
    viewUrl = null
  }

  // The studio can write its own message in the send dialog; keep the
  // default wording for callers that don't send one.
  const customMessage = typeof message === 'string' ? message.trim().slice(0, 5000) : ''
  const intro = customMessage
    ? customMessage.split(/\n{2,}/).map(paragraph => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br/>')}</p>`).join('')
    : `<p>Hi ${escapeHtml(clientName || 'there')},</p>
    <p>Please find your invoice details below. ${invoice.status !== 'paid' ? (dueNow ? `${plan.length > 1 ? `Your ${escapeHtml(dueNow.label.toLowerCase())} of ` : ''}${fmt(dueNow.amount)} is due${dueNow.due ? ' by ' + fmtDate(dueNow.due) : ''}.` : '') : 'Thank you for your payment!'}</p>`
  const customSubject = typeof subject === 'string' ? subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : ''

  const html = emailWrap(`
    <h1>Invoice ${escapeHtml(label)}</h1>
    ${intro}
    ${viewUrl ? `<p><a href="${escapeHtml(viewUrl)}" class="btn" style="color:#ffffff;">View invoice ${escapeHtml(label)}</a></p>` : ''}

    ${dueNow
      ? `<p style="margin:16px 0 0;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#9B9B98;">${plan.length > 1 ? `Due now · ${escapeHtml(dueNow.label)}` : 'Amount due'}</p>
    <div class="amount">${fmt(dueNow.amount)}</div>${dueNow.due ? `<p>Due by ${fmtDate(dueNow.due)}</p>` : ''}`
      : `<div class="amount">${fmt(invoice.amount)}</div><p>Paid in full — thank you!</p>`}

    ${planHtml ? `<div class="box"><div class="box-row"><span class="label"><strong>Payment plan</strong></span><span class="value"></span></div>${planHtml}</div>` : ''}

    <div class="box">
      ${lineItemsHtml}
      <div class="box-row"><span class="label">Invoice</span><span class="value">${escapeHtml(label)}</span></div>
      <div class="box-row"><span class="label">Invoice total</span><span class="value">${fmt(invoice.amount)}</span></div>
      <div class="box-row"><span class="label">Status</span><span class="value">${statusLabel}</span></div>
      ${invoice.note ? `<div class="box-row"><span class="label">Note</span><span class="value">${escapeHtml(invoice.note)}</span></div>` : ''}
    </div>

    ${customMessage ? '' : `<p>If you have any questions about this invoice, please don't hesitate to reach out.</p>
    <p>Thank you for choosing ${escapeHtml(bizName)}.</p>`}
    ${signOffHtml(config)}
  `, config)

  const result = await sendStudioEmail(config, {
    to: clientEmail,
    clientId: row.client_id,
    subject: customSubject || `Invoice ${label} from ${bizName}`,
    html,
    idempotencyKey,
  })
  if (result.error) throw Object.assign(failure(400, result.error), { code: result.code })
  return { id: result.id, to: clientEmail, clientName, label, row }
}
