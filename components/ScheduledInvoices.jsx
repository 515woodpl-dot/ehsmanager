import { useCallback, useEffect, useState } from 'react'
import { T, C } from '../lib/tokens'
import { authedJson } from '../lib/authedFetch'
import { invoiceLabel } from '../lib/invoices'
import { SendInvoiceModal, listScheduled, whenLabel } from './InvoiceModals'

// Finances → Scheduled: every invoice email set to go out later, across all
// current jobs, plus a quick way to schedule one for an unpaid invoice.
const money = n => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const STATUS = { scheduled: ['Scheduled', C.text], sending: ['Sending…', C.amber], sent: ['Sent', C.green], skipped: ['Not sent', C.muted], failed: ['Failed', C.red], cancelled: ['Cancelled', C.faint] }

export function ScheduledInvoices({ data, toast }) {
  const [rows, setRows] = useState(null) // null = loading, 'error'
  const [picking, setPicking] = useState('')
  const [sendFor, setSendFor] = useState(null) // { invoice, client }

  const load = useCallback(() => listScheduled().then(setRows).catch(() => setRows('error')), [])
  useEffect(() => { load() }, [load])

  const invoices = data.invoices || []
  const clients = data.clients || []
  const clientOf = id => clients.find(c => c.id === id)
  // Current jobs: projects that are not archived, with an invoice that still has a balance.
  const open = invoices.filter(inv => inv.status !== 'paid' && inv.clientId && clientOf(inv.clientId) && !clientOf(inv.clientId).archived)
    .sort((a, b) => (clientOf(a.clientId)?.name || '').localeCompare(clientOf(b.clientId)?.name || ''))

  const cancel = async row => {
    try { await authedJson('/api/scheduled-invoice', { action: 'cancel', id: row.id }); toast('Scheduled email cancelled'); load() } catch (e) { toast(e.message) }
  }

  const list = Array.isArray(rows) ? rows : []
  const upcoming = list.filter(r => r.status === 'scheduled' || r.status === 'sending')
  const recent = list.filter(r => !(r.status === 'scheduled' || r.status === 'sending') && r.status !== 'cancelled').reverse().slice(0, 15)
  const describe = row => {
    const inv = invoices.find(i => i.id === row.invoice_id)
    const client = clientOf(row.client_id || inv?.clientId)
    return { title: `${inv ? invoiceLabel(inv) : 'Invoice'} · ${client?.name || inv?.client || 'Client'}`, amount: inv ? money(inv.amount - (inv.paid || 0)) + (inv.paid ? ' due' : '') : '' }
  }
  const Row = ({ row }) => {
    const d = describe(row), [label, color] = STATUS[row.status] || [row.status, C.muted]
    return (
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '11px 0', borderBottom: `1px solid ${C.border}` }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 500, wordBreak: 'break-word' }}>{d.title}</div>
          <div style={{ fontSize: 12.5, color: C.muted }}>{whenLabel(new Date(row.send_at))}{d.amount ? ` · ${d.amount}` : ''}{row.result && row.status !== 'scheduled' ? ` · ${row.result}` : ''}</div>
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, color, whiteSpace: 'nowrap' }}>{label}</span>
        {row.status === 'scheduled' && <button type="button" style={T.btnSm} onClick={() => cancel(row)}>Cancel</button>}
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 720 }}>
      <div style={{ padding: '14px 16px', background: C.surface2, borderRadius: 12, marginBottom: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Schedule an invoice email</div>
        <div style={{ fontSize: 12.5, color: C.muted, marginBottom: 10, lineHeight: 1.45 }}>Pick an unpaid invoice from a current job, then choose "Send later" and the date. You can also do this from any invoice's email window.</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select aria-label="Invoice" style={{ ...T.formInput, flex: '1 1 240px', fontSize: 16 }} value={picking} onChange={e => setPicking(e.target.value)}>
            <option value="">{open.length ? 'Choose an invoice…' : 'No unpaid invoices on current jobs'}</option>
            {open.map(inv => <option key={inv.id} value={inv.id}>{clientOf(inv.clientId)?.name} · {invoiceLabel(inv)} · {money(inv.amount - (inv.paid || 0))} due</option>)}
          </select>
          <button type="button" style={T.btnPrimary} disabled={!picking} onClick={() => { const inv = invoices.find(i => i.id === picking); setSendFor({ invoice: inv, client: clientOf(inv.clientId) }) }}>Schedule…</button>
        </div>
      </div>

      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint, marginBottom: 4 }}>Upcoming</div>
      {rows === null && <div style={{ fontSize: 13, color: C.muted, padding: '10px 0' }}>Loading…</div>}
      {rows === 'error' && <div className="fin-note">Could not load scheduled invoices. Check your connection and try again.</div>}
      {Array.isArray(rows) && !upcoming.length && <div style={{ fontSize: 13, color: C.muted, padding: '10px 0' }}>Nothing scheduled.</div>}
      {upcoming.map(row => <Row key={row.id} row={row} />)}

      {recent.length > 0 && <>
        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint, margin: '24px 0 4px' }}>Last 30 days</div>
        {recent.map(row => <Row key={row.id} row={row} />)}
      </>}

      {sendFor && <SendInvoiceModal invoice={sendFor.invoice} client={sendFor.client} toast={toast} startLater onClose={() => { setSendFor(null); setPicking(''); load() }} />}
    </div>
  )
}
