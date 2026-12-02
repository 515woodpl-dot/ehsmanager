import { useState } from 'react'
import { T, C } from '../lib/tokens'
import { pibase } from '../lib/pibase'
import { authedJson } from '../lib/authedFetch'
import { buildHandoverHtml, handoverFileName } from '../lib/handover'

// End of the job: one file for the client with the checklist, notes, their
// logins (passwords included only if you choose) and copies of their documents.
const FILE_BUDGET = 40 * 1024 * 1024 // copies of saved files are put inside the handover file up to this size

const toDataUrl = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob) })

export function HandoverExport({ client, checklist, invoices = [], toast }) {
  const [open, setOpen] = useState(false)
  const [includePasswords, setIncludePasswords] = useState(true)
  const [includeFiles, setIncludeFiles] = useState(true)
  const [includeSkipped, setIncludeSkipped] = useState(false)
  const [includeInvoices, setIncludeInvoices] = useState(true)
  const [busy, setBusy] = useState('')
  const hasPasswords = (checklist || []).some(item => (item.login?.pw || item.keys?.length) && (includeSkipped || !item.skip))

  const build = async mode => {
    let passwords = {}
    if (includePasswords && hasPasswords) {
      setBusy('Reading passwords…')
      const included = checklist.filter(item => includeSkipped || !item.skip)
      const items = [
        ...included.filter(item => item.login?.pw).map(item => ({ id: item.id, cipher: item.login.pw })),
        ...included.flatMap(item => (item.keys || []).map(key => ({ id: `${item.id}|${key.id}`, cipher: key.cipher }))),
      ]
      passwords = (await authedJson('/api/vault', { action: 'decryptMany', items, context: client.name })).texts || {}
    }
    let files = []
    setBusy('Gathering documents…')
    const { data, error } = await pibase.from('client_files').select('id, name, kind, category, size, note, created_at').eq('client_id', client.id).order('created_at', { ascending: true })
    if (error) throw new Error('Could not load the saved documents')
    files = data || []
    if (includeFiles && mode === 'download' && files.length) { // a printout can't hold files
      let used = 0
      for (const [index, file] of files.entries()) {
        if (used + (file.size || 0) > FILE_BUDGET) continue // too big to put inside: listed with "ask us for a copy"
        setBusy(`Adding documents ${index + 1}/${files.length}…`)
        try {
          const { url } = await authedJson('/api/client-file', { action: 'link', id: file.id })
          const response = await fetch(url)
          if (!response.ok) continue
          file.dataUrl = await toDataUrl(await response.blob())
          used += file.size || 0
        } catch {}
      }
    }
    let invoiceRows = []
    if (includeInvoices && invoices.length) {
      setBusy('Adding invoices…')
      invoiceRows = await Promise.all([...invoices].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).map(async inv => {
        let url = null
        try { url = (await authedJson('/api/invoice-link', { invoiceId: inv.id })).url } catch {}
        return { number: inv.number, note: inv.note, createdAt: inv.createdAt, amount: inv.amount, paid: inv.paid, status: inv.status, paidAt: inv.paidAt, url }
      }))
    }
    return buildHandoverHtml({ client, checklist, options: { includeSkipped, includePasswords, passwords, files, invoices: invoiceRows } })
  }

  const run = async mode => {
    try {
      const html = await build(mode)
      if (mode === 'download') {
        const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
        const a = document.createElement('a')
        a.href = url; a.download = handoverFileName(client)
        document.body.appendChild(a); a.click(); a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 60000)
        toast('Handover file saved. Send it to the client privately.')
      } else {
        const frame = document.createElement('iframe')
        frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
        frame.srcdoc = html
        frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.print(); setTimeout(() => frame.remove(), 60000) }
        document.body.appendChild(frame)
      }
    } catch (e) {
      if (e.status !== 423) toast(e.message || 'Could not make the handover')
    }
    setBusy('')
  }

  const check = (value, set, label, hint) => (
    <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13.5, padding: '6px 0', cursor: 'pointer' }}>
      <input type="checkbox" checked={value} onChange={e => set(e.target.checked)} style={{ marginTop: 3, width: 16, height: 16 }} />
      <span>{label}{hint && <span style={{ display: 'block', fontSize: 12, color: C.muted }}>{hint}</span>}</span>
    </label>
  )

  return (
    <div style={{ marginTop: 22, padding: '14px 14px 12px', border: `1px solid ${C.border}`, borderRadius: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Handover for the client</div>
          <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.4 }}>One file with the checklist, notes, their logins, invoices and documents, so they have their own access.</div>
        </div>
        {!open && <button type="button" style={T.btn} onClick={() => setOpen(true)}>Export</button>}
      </div>
      {open && (
        <div style={{ marginTop: 10 }}>
          {check(includePasswords, setIncludePasswords, 'Include passwords and API keys', hasPasswords ? 'Needs your passkey. The file then holds them in plain text: send it privately (not plain email) and ask the client to change them.' : 'No saved passwords or keys on this checklist.')}
          {check(includeInvoices, setIncludeInvoices, 'Include your invoices', invoices.length ? `${invoices.length} invoice${invoices.length === 1 ? '' : 's'}: amounts, payments and a link to each invoice page.` : 'No invoices for this client yet.')}
          {check(includeFiles, setIncludeFiles, 'Include copies of saved documents', 'Invoices and receipts are put inside the file so the client can save them.')}
          {check(includeSkipped, setIncludeSkipped, 'Include steps marked "Not needed"')}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <button type="button" style={T.btnPrimary} disabled={!!busy} onClick={() => run('download')}>{busy || 'Download file'}</button>
            <button type="button" style={T.btn} disabled={!!busy} onClick={() => run('print')}>Print / save as PDF</button>
            <button type="button" style={T.btn} disabled={!!busy} onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  )
}
