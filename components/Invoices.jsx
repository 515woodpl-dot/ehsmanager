import { useState } from 'react'
import { T, C } from '../lib/tokens'
import { fmtDate, fmtDollars } from '../lib/format'
import { invoiceLabel, nextInstallment, paymentSchedule } from '../lib/invoices'
import { docTone } from '../lib/documents'
import { Modal, Badge, askConfirm } from './UI'
import {
  InvoiceModal,
  RecordPaymentModal,
  SendInvoiceModal,
  PaymentLinkModal,
  emailPaymentReceipt,
} from './InvoiceModals'

export function Invoices({ data, setData, toast }) {
  const [modal, setModal] = useState(false)
  const [payModal, setPayModal] = useState(null) // invoice being marked paid
  const [sendFor, setSendFor] = useState(null) // invoice being emailed
  const [linkFor, setLinkFor] = useState(null) // invoice whose payment link is open
  const [editFor, setEditFor] = useState(null) // invoice being edited
  const [viewId, setViewId] = useState(null)
  const [show, setShow] = useState('all') // all | open | paid
  const viewInvoice = viewId ? data.invoices.find((i) => i.id === viewId) : null
  const clientFor = (inv) =>
    data.clients.find((c) => c.id === inv.clientId) || data.clients.find((c) => c.name === inv.client)
  const del = async (inv) => {
    if (
      !(await askConfirm(
        `Delete ${invoiceLabel(inv)}?${Number(inv.paid) > 0 ? ` It has ${fmtDollars(inv.paid)} in payments, which will disappear from Finances and your tax reports. Only delete it if the money was refunded or it was a test.` : ''} This cannot be undone.`,
      ))
    )
      return
    setData((d) => ({ ...d, invoices: d.invoices.filter((i) => i.id !== inv.id) }))
    setViewId(null)
    toast(`${invoiceLabel(inv)} deleted`)
  }
  const total = data.invoices.reduce((s, i) => s + i.amount, 0)
  const collected = data.invoices.reduce((s, i) => s + i.paid, 0)
  return (
    <div>
      <div style={T.pageHeader} className="page-header-wrap">
        <div>
          <div style={T.pageTitle}>Invoices</div>
          <div style={T.pageSub}>
            {fmtDollars(collected)} collected · {fmtDollars(total - collected)} outstanding
          </div>
        </div>
        <button style={T.btnPrimary} onClick={() => setModal(true)}>
          + New invoice
        </button>
      </div>
      <div className="chip-tabs" role="tablist" style={{ marginBottom: 16 }}>
        {[
          ['all', 'All', data.invoices.length],
          ['open', 'Waiting', data.invoices.filter((i) => i.status !== 'paid').length],
          ['paid', 'Paid', data.invoices.filter((i) => i.status === 'paid').length],
        ].map(([value, label, count]) => (
          <button
            key={value}
            role="tab"
            aria-selected={show === value}
            className={show === value ? 'active' : ''}
            onClick={() => setShow(value)}
          >
            {label} <span>{count}</span>
          </button>
        ))}
      </div>
      <div className="invoice-card-grid">
        {data.invoices
          .filter((i) => show === 'all' || (show === 'paid') === (i.status === 'paid'))
          .map((inv) => {
            const pct = inv.amount > 0 ? Math.round((inv.paid / inv.amount) * 100) : 0
            const owing = inv.amount - inv.paid
            return (
              <article
                key={inv.id}
                className={`invoice-summary-card doc-card-${docTone('invoice', inv)}`}
                onClick={() => setViewId(inv.id)}
              >
                <div className="inv-card-top">
                  <div style={{ minWidth: 0 }}>
                    <div className="inv-card-num">
                      {invoiceLabel(inv)} <Badge type={inv.status} label={inv.status} />
                    </div>
                    <div className="inv-card-client">{inv.client}</div>
                    <div className="inv-card-meta">
                      {(() => {
                        const next = paymentSchedule(inv).length > 1 && nextInstallment(inv)
                        return next
                          ? `Next: ${next.label} ${fmtDollars(next.remaining)}${next.due ? ` · due ${fmtDate(next.due)}` : ''}`
                          : `Due ${fmtDate(inv.due)}${inv.paymentMethod ? ` · Paid via ${inv.paymentMethod}` : ''}`
                      })()}
                    </div>
                  </div>
                  <div className="inv-card-amount">
                    <div>{fmtDollars(inv.amount)}</div>
                    {inv.status === 'partial' && <small>{fmtDollars(inv.paid)} paid</small>}
                  </div>
                </div>
                <div style={T.progress}>
                  <div
                    style={{
                      height: '100%',
                      borderRadius: 2,
                      background: inv.status === 'paid' ? C.green : inv.status === 'partial' ? C.amber : C.border2,
                      width: pct + '%',
                      transition: 'width 0.4s',
                    }}
                  />
                </div>
                <div className="card-actions">
                  {inv.status !== 'paid' && owing > 0 && (
                    <button
                      style={{ ...T.btnSm, color: C.green, borderColor: C.green }}
                      onClick={(event) => {
                        event.stopPropagation()
                        setPayModal(inv)
                      }}
                    >
                      Record payment
                    </button>
                  )}
                  <button
                    style={T.btnSm}
                    onClick={(event) => {
                      event.stopPropagation()
                      setEditFor(inv)
                    }}
                  >
                    Edit
                  </button>
                  <button
                    style={T.btnSm}
                    onClick={(event) => {
                      event.stopPropagation()
                      setSendFor(inv)
                    }}
                  >
                    Send
                  </button>
                  {inv.status !== 'paid' && (
                    <button
                      style={T.btnSm}
                      onClick={(event) => {
                        event.stopPropagation()
                        setLinkFor(inv)
                      }}
                    >
                      Pay link
                    </button>
                  )}
                </div>
              </article>
            )
          })}
      </div>
      {modal && <InvoiceModal data={data} setData={setData} toast={toast} onClose={() => setModal(false)} />}
      {editFor && (
        <InvoiceModal
          invoice={editFor}
          client={clientFor(editFor)}
          data={data}
          setData={setData}
          toast={toast}
          onClose={() => setEditFor(null)}
        />
      )}
      {sendFor && (
        <SendInvoiceModal
          invoice={sendFor}
          client={clientFor(sendFor)}
          toast={toast}
          onClose={() => setSendFor(null)}
        />
      )}
      {viewInvoice && (
        <Modal
          title={`${invoiceLabel(viewInvoice)} · ${viewInvoice.client}`}
          onClose={() => setViewId(null)}
          wide
          footer={
            <>
              <button style={{ ...T.btn, color: C.red, borderColor: C.red }} onClick={() => del(viewInvoice)}>
                Delete
              </button>
              <div style={{ flex: 1 }} />
              {viewInvoice.status !== 'paid' && (
                <button
                  style={T.btn}
                  onClick={() => {
                    setLinkFor(viewInvoice)
                    setViewId(null)
                  }}
                >
                  Payment link
                </button>
              )}
              <button
                style={T.btn}
                onClick={() => {
                  setEditFor(viewInvoice)
                  setViewId(null)
                }}
              >
                Edit
              </button>
              <button
                style={T.btn}
                onClick={() => {
                  setSendFor(viewInvoice)
                  setViewId(null)
                }}
              >
                Email client
              </button>
              {Number(viewInvoice.paid) > 0 && (
                <button style={T.btn} onClick={() => emailPaymentReceipt({ invoiceId: viewInvoice.id, toast })}>
                  Email receipt
                </button>
              )}
              {viewInvoice.status !== 'paid' && (
                <button
                  style={T.btnPrimary}
                  onClick={() => {
                    setPayModal(viewInvoice)
                    setViewId(null)
                  }}
                >
                  Record payment
                </button>
              )}
            </>
          }
        >
          <div className="invoice-detail-grid">
            <div>
              <span>Status</span>
              <Badge type={viewInvoice.status} label={viewInvoice.status} />
            </div>
            <div>
              <span>Total</span>
              <strong>{fmtDollars(viewInvoice.amount)}</strong>
            </div>
            <div>
              <span>Paid</span>
              <strong>{fmtDollars(viewInvoice.paid)}</strong>
            </div>
            <div>
              <span>Balance</span>
              <strong>{fmtDollars(viewInvoice.amount - viewInvoice.paid)}</strong>
            </div>
            <div>
              <span>Due date</span>
              <strong>{fmtDate(viewInvoice.due)}</strong>
            </div>
            <div>
              <span>Payment</span>
              <strong>{viewInvoice.paymentMethod || 'Not recorded'}</strong>
            </div>
          </div>
          {paymentSchedule(viewInvoice).length > 1 && (
            <div className="invoice-line-items">
              <h3>Payment plan</h3>
              {paymentSchedule(viewInvoice).map((row) => (
                <div key={row.id}>
                  <span>
                    <strong style={{ fontWeight: 500 }}>{row.label}</strong>
                    {row.due ? (
                      <>
                        <br />
                        <small style={{ color: C.muted }}>Due {fmtDate(row.due)}</small>
                      </>
                    ) : null}
                  </span>
                  <strong
                    style={{ color: row.status === 'paid' ? C.green : row.status === 'partial' ? C.amber : C.text }}
                  >
                    {row.status === 'paid'
                      ? `${fmtDollars(row.amount)} · paid`
                      : row.status === 'partial'
                        ? `${fmtDollars(row.remaining)} of ${fmtDollars(row.amount)} left`
                        : fmtDollars(row.amount)}
                  </strong>
                </div>
              ))}
            </div>
          )}
          {!!viewInvoice.lineData?.payments?.length && (
            <div className="invoice-line-items">
              <h3>Payments received</h3>
              {viewInvoice.lineData.payments.map((p) => (
                <div key={p.id}>
                  <span>
                    {new Date(p.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    <br />
                    <small style={{ color: C.muted }}>{p.method || 'Payment'}</small>
                  </span>
                  <strong>{fmtDollars(p.amount)}</strong>
                </div>
              ))}
            </div>
          )}
          {viewInvoice.note && (
            <div className="invoice-note">
              <span>Invoice note</span>
              <p>{viewInvoice.note}</p>
            </div>
          )}
          {!!viewInvoice.lineData?.items?.length && (
            <div className="invoice-line-items">
              <h3>Items</h3>
              {viewInvoice.lineData.items.map((item) => (
                <div key={item.id}>
                  <span>
                    <strong style={{ fontWeight: 500 }}>{item.name || 'Item'}</strong>
                    {item.description ? (
                      <>
                        <br />
                        <small style={{ color: C.muted, whiteSpace: 'pre-wrap' }}>{item.description}</small>
                      </>
                    ) : null}
                  </span>
                  <strong>
                    {item.qty} × {fmtDollars(item.price)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {linkFor && (
        <PaymentLinkModal
          invoice={data.invoices.find((i) => i.id === linkFor.id) || linkFor}
          client={clientFor(linkFor)}
          setData={setData}
          toast={toast}
          onClose={() => setLinkFor(null)}
        />
      )}
      {payModal && (
        <RecordPaymentModal
          invoice={data.invoices.find((i) => i.id === payModal.id) || payModal}
          setData={setData}
          toast={toast}
          onClose={() => setPayModal(null)}
        />
      )}
    </div>
  )
}
