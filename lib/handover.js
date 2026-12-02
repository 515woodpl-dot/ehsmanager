// Client handover: one self-contained HTML file with the website checklist, notes,
// saved logins and copies of the client's saved files. The client opens it in
// any browser, prints it or saves it as PDF. Built in the browser; nothing is
// stored on the server.
import { groupChecklist } from './checklist'
import { noteToHtml } from './noteFormat'

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const day = iso => iso ? new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : ''
const size = n => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`

export const handoverFileName = client => `${String(client?.name || 'Client').replace(/[\\/:*?"<>|]+/g, '').trim() || 'Client'} - website handover.html`

// options: { includeSkipped, includePasswords, passwords: {itemId: text|null}, files: [{ name, kind, category, size, created_at, note, dataUrl }] }
export function buildHandoverHtml({ client, checklist, studio = '515Studio', options = {} }) {
  const { includeSkipped = false, includePasswords = true, passwords = {}, files = [], invoices = [] } = options
  const list = (Array.isArray(checklist) ? checklist : []).filter(item => includeSkipped || !item.skip)
  const groups = groupChecklist(list)
  const logins = list.filter(item => item.login && (item.login.service || item.login.user || item.login.pw))
  const status = item => item.done ? '<span class="st done">Done</span>' : item.skip ? '<span class="st skip">Not needed</span>' : '<span class="st open">Open</span>'

  const checklistHtml = groups.map(group => `
    <h3>${esc(group.name)}</h3>
    <table>
      ${group.items.map(item => `<tr>
        <td class="c-status">${status(item)}</td>
        <td><strong>${esc(item.label)}</strong>${item.doneAt && item.done ? ` <span class="muted">· ${esc(day(item.doneAt))}</span>` : ''}
          ${item.note ? `<div class="note">${noteToHtml(item.note)}</div>` : ''}</td>
      </tr>`).join('')}
    </table>`).join('')

  const pw = item => {
    if (!item.login.pw) return '<span class="muted">—</span>'
    if (!includePasswords) return '<span class="muted">Ask us for it</span>'
    const text = passwords[item.id]
    return text == null ? '<span class="muted">Could not be read; ask us for it</span>' : `<code>${esc(text)}</code>`
  }
  const loginsHtml = logins.length ? `
    <h2>Your logins</h2>
    <p class="muted">${includePasswords ? 'Keep this page private. <strong>Change each password after you sign in the first time</strong> and save the new one in a password manager.' : 'Passwords are not included in this copy. Ask us and we will share them securely.'}</p>
    <table class="logins">
      <tr><th>For</th><th>Service</th><th>Email or username</th><th>Password</th></tr>
      ${logins.map(item => `<tr><td>${esc(item.label)}</td><td>${esc(item.login.service) || '<span class="muted">—</span>'}</td><td><code>${esc(item.login.user) || '—'}</code></td><td>${pw(item)}</td></tr>`).join('')}
    </table>` : ''

  const money = n => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const shortDay = iso => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : String(iso || '') }
  const invStatus = inv => inv.status === 'paid' ? '<span class="st done">Paid</span>' : inv.status === 'partial' ? '<span class="st open">Part paid</span>' : '<span class="st open">Unpaid</span>'
  const billed = invoices.reduce((t, i) => t + (Number(i.amount) || 0), 0), paidTotal = invoices.reduce((t, i) => t + (Number(i.paid) || 0), 0)
  const invoicesHtml = invoices.length ? `
    <h2>Your invoices</h2>
    <table>
      <tr><th>Invoice</th><th>Amount</th><th>Status</th><th></th></tr>
      ${invoices.map(inv => `<tr><td><strong style="white-space:nowrap">${esc(inv.number || 'Invoice')}</strong><div class="muted" style="white-space:nowrap">${esc(shortDay(inv.createdAt))}</div>${inv.note ? `<div class="note">${noteToHtml(inv.note)}</div>` : ''}</td>
        <td style="white-space:nowrap">${esc(money(inv.amount))}${inv.status !== 'paid' && inv.paid ? `<div class="muted">${esc(money(inv.paid))} paid</div>` : ''}</td>
        <td style="white-space:nowrap">${invStatus(inv)}${inv.status === 'paid' && inv.paidAt ? `<div class="muted">${esc(shortDay(inv.paidAt))}</div>` : ''}</td>
        <td>${inv.url ? `<a class="dl" href="${esc(inv.url)}" target="_blank" rel="noopener">View</a>` : ''}</td></tr>`).join('')}
    </table>
    <p class="muted">Total ${esc(money(billed))} · paid ${esc(money(paidTotal))}${billed - paidTotal > 0.004 ? ` · <strong>balance ${esc(money(billed - paidTotal))}</strong>` : ''}. "View" opens the invoice page, where you can see the payments, pay a balance or print it.</p>` : ''

  const keyed = list.filter(item => Array.isArray(item.keys) && item.keys.length)
  const keyValue = (item, key) => {
    if (!includePasswords) return '<span class="muted">Ask us for it</span>'
    const text = passwords[`${item.id}|${key.id}`]
    return text == null ? '<span class="muted">Could not be read; ask us for it</span>' : `<code class="key">${esc(text)}</code>`
  }
  const keysHtml = keyed.length ? `
    <h2>Your API keys</h2>
    <p class="muted">${includePasswords ? 'Treat these like passwords. If one was ever shared by email or chat, create a new key in that service and delete the old one.' : 'Keys are not included in this copy. Ask us and we will share them securely.'}</p>
    <table>
      <tr><th>For</th><th>Key</th></tr>
      ${keyed.flatMap(item => item.keys.map(key => `<tr><td><strong>${esc(item.label)}</strong><div class="muted">${esc(key.name)}</div></td><td>${keyValue(item, key)}</td></tr>`)).join('')}
    </table>` : ''

  const filesHtml = files.length ? `
    <h2>Your documents</h2>
    <table>
      <tr><th>Document</th><th>Type</th><th>Added</th><th></th></tr>
      ${files.map(f => `<tr><td><strong>${esc(f.name)}</strong>${f.note ? `<div class="note">${noteToHtml(f.note)}</div>` : ''}</td><td>${esc([f.category, f.kind].filter(Boolean).join(' · '))}</td><td style="white-space:nowrap">${esc(f.created_at ? new Date(f.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '')}</td>
        <td>${f.dataUrl ? `<a class="dl" href="${esc(f.dataUrl)}" download="${esc(f.name)}">Save (${esc(size(f.size || 0))})</a>` : '<span class="muted">Ask us for a copy</span>'}</td></tr>`).join('')}
    </table>` : ''

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(client?.name || 'Client')} · Website handover</title>
<style>
  :root { color-scheme: light; }
  body { font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1a1a1a; background: #fff; margin: 0; padding: 28px 16px 60px; }
  main { max-width: 820px; margin: 0 auto; }
  h1 { font: 400 30px/1.2 Georgia, serif; margin: 0 0 4px; }
  h2 { font: 400 22px/1.3 Georgia, serif; margin: 34px 0 10px; padding-top: 14px; border-top: 1px solid #e6e6e6; }
  h3 { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #777; margin: 22px 0 6px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 12px; color: #777; font-weight: 600; padding: 6px 8px; border-bottom: 1px solid #ddd; }
  td { padding: 8px; border-bottom: 1px solid #eee; vertical-align: top; word-break: break-word; }
  .c-status { width: 92px; }
  @media (max-width: 600px) { .c-status { width: 70px; } }
  .st { display: inline-block; font-size: 11.5px; font-weight: 600; padding: 2px 8px; border-radius: 99px; }
  .done { background: #e3f4e8; color: #17703a; } .open { background: #fff3dc; color: #8a5a00; } .skip { background: #eee; color: #666; }
  .note { font-size: 13.5px; color: #444; background: #f6f6f4; border-radius: 6px; padding: 4px 8px; margin-top: 4px; }
  .muted { color: #777; font-size: 13.5px; }
  code { font: 13.5px ui-monospace, Menlo, Consolas, monospace; background: #f3f3f1; padding: 1px 5px; border-radius: 4px; user-select: all; }
  code.key { display: block; word-break: break-all; white-space: pre-wrap; }
  .summary { display: flex; gap: 22px; flex-wrap: wrap; margin: 16px 0 0; padding: 14px 16px; background: #f6f6f4; border-radius: 10px; font-size: 14px; }
  .warn { margin: 16px 0 0; padding: 12px 14px; border-radius: 10px; background: #fff3dc; color: #5c3d00; font-size: 14px; }
  .bar { display: flex; gap: 8px; margin: 18px 0 0; }
  button, .dl { font: inherit; font-size: 14px; padding: 7px 14px; border-radius: 8px; border: 1px solid #1a1a1a; background: #1a1a1a; color: #fff; cursor: pointer; text-decoration: none; display: inline-block; white-space: nowrap; }
  .dl { background: #fff; color: #1a1a1a; padding: 4px 10px; font-size: 13px; }
  footer { margin-top: 40px; font-size: 12.5px; color: #888; }
  @media (max-width: 600px) { .logins th:first-child, .logins td:first-child { display: none; } td, th { padding: 7px 5px; } }
  @media print { .bar, .dl { display: none; } body { padding: 0; } h2 { break-after: avoid; } tr { break-inside: avoid; } }
</style></head>
<body><main>
  <div class="muted">${esc(studio)} · Website handover</div>
  <h1>${esc(client?.name || 'Your website')}</h1>
  <div class="muted">Prepared ${esc(day(new Date().toISOString()))}</div>
  <div class="summary">
    <span><strong>${list.filter(i => i.done).length}</strong> of ${list.filter(i => !i.skip).length} steps done</span>
    ${logins.length ? `<span><strong>${logins.length}</strong> login${logins.length === 1 ? '' : 's'}</span>` : ''}
    ${keyed.length ? `<span><strong>${keyed.reduce((n, i) => n + i.keys.length, 0)}</strong> API key${keyed.reduce((n, i) => n + i.keys.length, 0) === 1 ? '' : 's'}</span>` : ''}
    ${invoices.length ? `<span><strong>${invoices.length}</strong> invoice${invoices.length === 1 ? '' : 's'}</span>` : ''}
    ${files.length ? `<span><strong>${files.length}</strong> document${files.length === 1 ? '' : 's'}</span>` : ''}
  </div>
  ${includePasswords && (logins.some(i => i.login.pw) || keyed.length) ? '<div class="warn">This file contains passwords and keys. Store it somewhere private and do not forward it by email.</div>' : ''}
  <div class="bar"><button type="button" onclick="window.print()">Print or save as PDF</button></div>
  ${loginsHtml}
  ${keysHtml}
  <h2>Project checklist</h2>
  ${checklistHtml || '<p class="muted">No checklist items.</p>'}
  ${invoicesHtml}
  ${filesHtml}
  <footer>Everything in this file belongs to you. Questions? Contact ${esc(studio)}.</footer>
</main></body></html>`
}
