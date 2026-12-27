import { useState } from 'react'
import { T, C } from '../lib/tokens'
import { docTone } from '../lib/documents'
import { Modal, Badge, askConfirm } from './UI'
import { ContractModal, ContractSignPanel } from './ActionModals'

export function Contracts({ data, setData, toast }) {
  const [modal, setModal] = useState(false)
  const [viewModal, setViewModal] = useState(null)
  const [sendModal, setSendModal] = useState(null)
  const [signModal, setSignModal] = useState(null)
  const deleteContract = async (k) => {
    const signed = k.status === 'signed'
    if (
      !(await askConfirm(
        `Delete the ${k.type || 'contract'} for ${k.client}?${signed ? ' It has been signed — you will lose the signed copy.' : ''} This cannot be undone.`,
        {
          title: signed ? 'Delete a signed contract?' : 'Delete contract?',
          confirmLabel: 'Delete contract',
          danger: true,
        },
      ))
    )
      return
    setData((d) => ({ ...d, contracts: d.contracts.filter((c) => c.id !== k.id) }))
    toast('Contract deleted')
  }
  return (
    <div>
      <div style={T.pageHeader} className="page-header-wrap">
        <div>
          <div style={T.pageTitle}>Contracts</div>
          <div style={T.pageSub}>
            {data.contracts.filter((k) => docTone('contract', k) === 'done').length} fully signed ·{' '}
            {data.contracts.filter((k) => docTone('contract', k) !== 'done').length} waiting
          </div>
        </div>
        <button style={T.btnPrimary} onClick={() => setModal(true)}>
          + New contract
        </button>
      </div>
      <div className="invoice-card-grid">
        {data.contracts.length === 0 && (
          <div style={{ ...T.card, color: C.faint, textAlign: 'center' }}>No contracts yet</div>
        )}
        {data.contracts.map((k) => (
          <article
            key={k.id}
            className={`invoice-summary-card doc-card-${docTone('contract', k)}`}
            onClick={() => setViewModal(k)}
          >
            <div className="inv-card-top">
              <div style={{ minWidth: 0 }}>
                <div className="inv-card-num">{k.type || 'Contract'}</div>
                <div className="inv-card-client">{k.client}</div>
                <div className="inv-card-meta">
                  {k.status === 'signed'
                    ? `Signed${k.signedBy ? ` by ${k.signedBy}` : ''}${k.signedAt ? ` · ${k.signedAt}` : ''}${k.fields?.studioSignature?.name ? '' : ' · needs your signature'}`
                    : k.fields?.sentAt
                      ? `Sent ${new Date(k.fields.sentAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}${k.fields.sentTo ? ` to ${k.fields.sentTo}` : ''} · waiting for signature`
                      : `Created ${k.sent || '—'} · not sent yet`}
                </div>
              </div>
              <Badge
                type={docTone('contract', k) === 'done' ? 'signed' : 'pending'}
                label={
                  docTone('contract', k) === 'done'
                    ? 'signed'
                    : k.status === 'signed'
                      ? 'sign now'
                      : k.fields?.sentAt
                        ? 'sent'
                        : 'draft'
                }
              />
            </div>
            <div className="card-actions">
              <button
                style={T.btnSm}
                onClick={(e) => {
                  e.stopPropagation()
                  setViewModal(k)
                }}
              >
                View
              </button>
              {k.status === 'signed' && !k.fields?.studioSignature?.name && (
                <button
                  style={{ ...T.btnSm, color: C.green, borderColor: C.green }}
                  onClick={(e) => {
                    e.stopPropagation()
                    setViewModal(k)
                  }}
                >
                  Add your signature
                </button>
              )}
              {k.status === 'pending' && (
                <button
                  style={T.btnSm}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSendModal(k)
                  }}
                >
                  {k.fields?.sentAt ? 'Resend' : 'Send to sign'}
                </button>
              )}
              {k.status === 'pending' && (
                <button
                  style={{ ...T.btnSm, color: C.green, borderColor: C.green }}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSignModal(k)
                  }}
                >
                  Sign in person
                </button>
              )}
              <button
                style={{ ...T.btnSm, color: C.red, borderColor: C.red }}
                onClick={(e) => {
                  e.stopPropagation()
                  deleteContract(k)
                }}
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      {modal && <ContractModal data={data} setData={setData} toast={toast} onClose={() => setModal(false)} />}
      {viewModal && (
        <ContractModal
          contract={viewModal}
          data={data}
          setData={setData}
          toast={toast}
          onClose={() => setViewModal(null)}
        />
      )}
      {sendModal && (
        <ContractModal
          contract={sendModal}
          startMode="send"
          data={data}
          setData={setData}
          toast={toast}
          onClose={() => setSendModal(null)}
        />
      )}
      {signModal && (
        <Modal
          title={`${signModal.type || 'Contract'} — ${signModal.client} signs in person`}
          onClose={() => setSignModal(null)}
          wide
        >
          <ContractSignPanel
            contract={signModal}
            role="client"
            clientName={signModal.client}
            setData={setData}
            toast={toast}
            onDone={() => setSignModal(null)}
            onCancel={() => setSignModal(null)}
          />
        </Modal>
      )}
    </div>
  )
}

// One conversation per client: emails you send, their email replies and
// their chat messages. On phones the list and the conversation are two
// screens, like a messaging app.
