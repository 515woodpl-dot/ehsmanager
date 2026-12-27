import { useState, useRef, useEffect } from 'react'
import { T, C } from '../lib/tokens'
import { authedJson } from '../lib/authedFetch'
import { uid } from '../lib/format'
import { Modal, askConfirm } from './UI'

const QUICK_REPLIES = [
  "Thank you so much! I'll get back to you shortly.",
  'Your gallery is ready! 🎉',
  'Looking forward to your session!',
  'Could you share a few dates and times that work for you?',
]
const initials = (name) =>
  (name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

export function Inbox({ data, setData, toast, openClientCard }) {
  const [activeId, setActiveId] = useState(null)
  const [mobileThread, setMobileThread] = useState(false)
  const [filter, setFilter] = useState('all') // all | unread
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [newModal, setNewModal] = useState(false)
  const [nf, setNf] = useState({ clientId: '', body: '' })
  const [sending, setSending] = useState(false)
  const endRef = useRef(null)

  const lastOf = (m) => m.thread?.[m.thread.length - 1]
  const conversations = [...data.messages]
    .sort((a, b) => (lastOf(b)?.at || '').localeCompare(lastOf(a)?.at || ''))
    .filter((m) => filter === 'all' || m.unread)
    .filter((m) => !search.trim() || `${m.from} ${lastOf(m)?.text || ''}`.toLowerCase().includes(search.toLowerCase()))
  // Desktop shows the newest conversation straight away; phones start on the list.
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(min-width: 769px)')
    const update = () => setWide(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  const active = data.messages.find((m) => m.id === activeId) || (wide ? conversations[0] : null)
  const activeClient = active
    ? data.clients.find((c) => c.id === active.clientId) || data.clients.find((c) => c.name === active.from)
    : null
  const unreadCount = data.messages.filter((m) => m.unread).length

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [active?.id, active?.thread?.length])

  // The server saves the reply to the conversation too (same entry id), so
  // the client's open chat shows it within seconds.
  const deliver = (message) => authedJson('/api/email-message', message)
  const entry = (text) => ({
    id: uid(),
    from: 'You',
    text,
    time: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
    at: new Date().toISOString(),
    out: true,
    via: 'email',
  })
  const open = (m) => {
    setActiveId(m.id)
    setMobileThread(true)
    if (m.unread)
      setData((d) => ({ ...d, messages: d.messages.map((x) => (x.id === m.id ? { ...x, unread: false } : x)) }))
  }
  const send = async () => {
    if (!draft.trim() || !active || sending) return
    setSending(true)
    try {
      const item = entry(draft)
      await deliver({ clientId: activeClient?.id, clientName: active.from, message: draft, entryId: item.id })
      setData((d) => ({
        ...d,
        messages: d.messages.map((m) =>
          m.id === active.id
            ? { ...m, clientId: activeClient?.id || m.clientId, thread: [...m.thread, item], unread: false }
            : m,
        ),
      }))
      setDraft('')
      toast('Email sent')
    } catch (error) {
      toast(error.message)
    }
    setSending(false)
  }
  const sendNew = async () => {
    const selected = data.clients.find((c) => c.id === nf.clientId)
    if (!selected) return toast('Choose a client')
    if (!nf.body.trim() || sending) return
    setSending(true)
    try {
      const item = entry(nf.body)
      const sent = await deliver({
        clientId: selected.id,
        clientName: selected.name,
        message: nf.body,
        entryId: item.id,
      })
      const existing = data.messages.find((m) => m.clientId === selected.id)
      if (existing) {
        setData((d) => ({
          ...d,
          messages: d.messages.map((m) => (m.id === existing.id ? { ...m, thread: [...m.thread, item] } : m)),
        }))
        setActiveId(existing.id)
      } else {
        // Use the conversation the server just created, so there's only one.
        const nm = {
          id: sent.conversationId || uid(),
          clientId: selected.id,
          from: selected.name,
          thread: [item],
          unread: false,
        }
        setData((d) => ({ ...d, messages: [nm, ...d.messages] }))
        setActiveId(nm.id)
      }
      setMobileThread(true)
      setNewModal(false)
      setNf({ clientId: '', body: '' })
      toast('Email sent')
    } catch (error) {
      toast(error.message)
    }
    setSending(false)
  }
  const copyChat = async () => {
    if (!activeClient) return toast('This conversation has no linked client')
    try {
      const body = await authedJson('/api/chat-link', { clientId: activeClient.id })
      try {
        await navigator.clipboard.writeText(body.url)
        toast('Chat link copied')
      } catch {
        toast(body.url)
      }
    } catch (error) {
      toast(error.message)
    }
  }

  const deleteConversation = async () => {
    if (
      !(await askConfirm(
        `Delete the whole conversation with ${active.from}? All its messages are removed from your inbox.`,
        { title: 'Delete conversation?', confirmLabel: 'Delete conversation' },
      ))
    )
      return
    const id = active.id
    setData((d) => ({ ...d, messages: d.messages.filter((m) => m.id !== id) }))
    setActiveId(null)
    setMobileThread(false)
    toast('Conversation deleted')
  }
  const deleteMessage = async (msg) => {
    if (
      !(await askConfirm(
        'Delete this message from your inbox? (An email already sent to the client stays in their mailbox.)',
        { title: 'Delete message?', confirmLabel: 'Delete message' },
      ))
    )
      return
    const conversationId = active.id
    try {
      await authedJson('/api/delete-message', { conversationId, messageId: msg.id })
      setData((d) => ({
        ...d,
        messages: d.messages.map((m) =>
          m.id === conversationId ? { ...m, thread: m.thread.filter((t) => t.id !== msg.id) } : m,
        ),
      }))
      toast('Message deleted')
    } catch (error) {
      toast(error.message)
    }
  }

  return (
    <div className={`inbox${mobileThread && active ? ' inbox-thread-open' : ''}`}>
      <div style={T.pageHeader} className="page-header-wrap inbox-header">
        <div>
          <div style={T.pageTitle}>Inbox</div>
          <div style={T.pageSub}>
            {unreadCount ? `${unreadCount} unread · ` : ''}Email and chat with your clients, all in one place
          </div>
        </div>
        <button style={T.btnPrimary} onClick={() => setNewModal(true)}>
          + New message
        </button>
      </div>
      <div className="inbox-shell">
        {/* Conversation list */}
        <aside className="inbox-list">
          <div className="inbox-list-tools">
            <input
              aria-label="Search conversations"
              placeholder="Search conversations…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="chip-tabs">
              <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
                All <span>{data.messages.length}</span>
              </button>
              <button className={filter === 'unread' ? 'active' : ''} onClick={() => setFilter('unread')}>
                Unread <span>{unreadCount}</span>
              </button>
            </div>
          </div>
          {conversations.length === 0 && (
            <div className="inbox-empty-list">
              {filter === 'unread' ? "You're all caught up ✨" : 'No conversations yet'}
            </div>
          )}
          {conversations.map((m) => {
            const last = lastOf(m)
            return (
              <button
                key={m.id}
                className={`inbox-row${active?.id === m.id ? ' active' : ''}${m.unread ? ' unread' : ''}`}
                onClick={() => open(m)}
              >
                <span className="inbox-avatar">{initials(m.from)}</span>
                <span className="inbox-row-body">
                  <span className="inbox-row-top">
                    <strong>{m.from}</strong>
                    <small>{last?.time || ''}</small>
                  </span>
                  <span className="inbox-row-preview">
                    {last?.via === 'chat' ? '💬 ' : last && !last.out ? '✉ ' : ''}
                    {last ? `${last.out ? 'You: ' : ''}${last.text}` : 'No messages yet'}
                  </span>
                </span>
                {m.unread && <span className="inbox-dot" aria-label="Unread" />}
              </button>
            )
          })}
        </aside>

        {/* Conversation */}
        <section className="inbox-thread">
          {active ? (
            <>
              <header className="inbox-thread-head">
                <button
                  className="inbox-back"
                  onClick={() => setMobileThread(false)}
                  aria-label="Back to conversations"
                >
                  ‹
                </button>
                <span className="inbox-avatar">{initials(active.from)}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{active.from}</strong>
                  <small>{activeClient?.email || 'No email on file'}</small>
                </div>
                <button style={T.btnSm} onClick={copyChat} title="Copy this client's private chat link">
                  Chat link
                </button>
                {activeClient && openClientCard && (
                  <button style={T.btnSm} onClick={() => openClientCard(activeClient)}>
                    Client
                  </button>
                )}
                <button
                  style={{ ...T.btnSm, color: C.red, borderColor: C.red }}
                  onClick={deleteConversation}
                  title="Delete this conversation"
                >
                  Delete
                </button>
              </header>
              <div className="inbox-messages">
                {active.thread.map((msg) => (
                  <div key={msg.id} className={`inbox-bubble ${msg.out ? 'out' : 'in'}`}>
                    <div>{msg.text}</div>
                    <small>
                      {msg.time}
                      {msg.via ? ` · ${msg.via === 'chat' ? 'chat' : 'email'}` : ''}
                      <button
                        className="inbox-bubble-delete"
                        onClick={() => deleteMessage(msg)}
                        aria-label="Delete message"
                      >
                        Delete
                      </button>
                    </small>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              <div className="inbox-compose">
                <div className="inbox-quick">
                  {QUICK_REPLIES.map((text) => (
                    <button key={text} onClick={() => setDraft((d) => (d ? `${d} ${text}` : text))}>
                      {text}
                    </button>
                  ))}
                </div>
                <div className="inbox-compose-row">
                  <textarea
                    rows={2}
                    placeholder={`Reply to ${active.from.split(' ')[0]}…`}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send()
                    }}
                  />
                  <button
                    aria-label="Send email"
                    disabled={sending || !draft.trim()}
                    style={{ ...T.btnPrimary, opacity: sending || !draft.trim() ? 0.5 : 1 }}
                    onClick={send}
                  >
                    {sending ? '…' : 'Send'}
                  </button>
                </div>
                <small className="inbox-hint">
                  Sent by email with a link to their private chat. Replies show up here.
                </small>
              </div>
            </>
          ) : (
            <div className="inbox-placeholder">
              <div style={{ fontSize: 34 }}>💬</div>
              <strong>Pick a conversation</strong>
              <span>or start a new message to a client.</span>
            </div>
          )}
        </section>
      </div>

      {newModal && (
        <Modal
          title="New message"
          onClose={() => setNewModal(false)}
          footer={
            <>
              <button style={T.btn} onClick={() => setNewModal(false)}>
                Cancel
              </button>
              <button style={T.btnPrimary} disabled={sending} onClick={sendNew}>
                {sending ? 'Sending…' : 'Send email'}
              </button>
            </>
          }
        >
          <div style={T.formGroup}>
            <label style={T.formLabel}>To</label>
            <select
              style={T.formInput}
              value={nf.clientId}
              onChange={(e) => setNf({ ...nf, clientId: e.target.value })}
            >
              <option value="">Choose a client…</option>
              {data.clients
                .filter((c) => !c.archived)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.email ? ` · ${c.email}` : ' · no email'}
                  </option>
                ))}
            </select>
          </div>
          <div style={T.formGroup}>
            <label style={T.formLabel}>Message</label>
            <textarea
              style={{ ...T.formInput, resize: 'vertical' }}
              rows={6}
              value={nf.body}
              onChange={(e) => setNf({ ...nf, body: e.target.value })}
            />
          </div>
          <div className="inbox-quick" style={{ marginTop: -4 }}>
            {QUICK_REPLIES.map((text) => (
              <button key={text} onClick={() => setNf((v) => ({ ...v, body: v.body ? `${v.body} ${text}` : text }))}>
                {text}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
