import { useState, useMemo } from 'react'
import { T } from '../lib/tokens'
import { fmtTime, uid } from '../lib/format'
import { availabilitySettings, money, overlapsSession, todayInZone } from '../lib/booking'
import { Modal, Badge, askConfirm } from './UI'
import { studioAddressNow } from './LocationField'
import { field, input } from './BookingFields'
import s from '../styles/BookingAdmin.module.css'

// "Sat, Jul 4, 2026 · 7:00 PM" — either part may be missing.
const fmtWhen = (date, time) => {
  const d = date ? new Date(date + 'T00:00:00') : null
  const day =
    d && !isNaN(d)
      ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      : date || ''
  return [day, fmtTime(time)].filter(Boolean).join(' · ')
}

export function Sessions({ data, setData, toast, setView }) {
  const [tab, setTab] = useState('All Sessions')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState({ clientId: '', typeId: '', date: '', time: '10:00', notes: '' })
  const today = todayInZone(availabilitySettings(data.availability).timezone)
  const rows = useMemo(
    () =>
      [...data.bookings]
        .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
        .filter((b) => {
          const client = data.clients.find((c) => c.id === b.clientId)
          if (query && !`${b.client} ${client?.email || ''}`.toLowerCase().includes(query.toLowerCase())) return false
          if (tab === 'Upcoming') return b.date >= today && b.status === 'confirmed'
          if (tab === 'Inquiry') return b.status === 'inquiry'
          if (tab === 'Awaiting Client') return b.status === 'pending'
          if (tab === 'Past') return b.date < today && b.status !== 'canceled'
          if (tab === 'Canceled') return b.status === 'canceled'
          return true
        }),
    [data.bookings, data.clients, query, tab, today],
  )
  const create = () => {
    const client = data.clients.find((c) => c.id === form.clientId),
      type = data.sessionCatalog.find((t) => t.id === form.typeId)
    if (!client || !type || !form.date || !form.time) return toast('Choose a client, session type, date and time')
    if (overlapsSession(data.bookings, { ...form, durationMinutes: type.durationMinutes }))
      return toast('That time overlaps another session')
    const booking = {
      id: uid(),
      clientId: client.id,
      client: client.name,
      sessionTypeId: type.id,
      type: type.name,
      date: form.date,
      time: form.time,
      durationMinutes: type.durationMinutes,
      price: type.price,
      finalPrice: type.price,
      location: type.location || studioAddressNow(),
      notes: form.notes,
      status: 'pending',
      source: 'manual',
    }
    setData((v) => ({ ...v, bookings: [...v.bookings, booking] }))
    setCreating(false)
    toast('Session created')
  }
  return (
    <div>
      <div className={s.heading}>
        <div>
          <h1>Sessions</h1>
          <p>Booking requests and scheduled sessions in one place.</p>
        </div>
        <button className={s.primaryButton} onClick={() => setCreating(true)}>
          + New session
        </button>
      </div>
      <input
        className={s.search}
        placeholder="Search email or contact name"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className={s.tabs}>
        {['All Sessions', 'Upcoming', 'Inquiry', 'Awaiting Client', 'Past', 'Canceled'].map((t) => (
          <button key={t} className={tab === t ? s.activeTab : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {!rows.length ? (
        <div className={s.empty}>
          <div className={s.emptyIcon}>▦</div>
          <h2>{tab === 'All Sessions' ? 'Book & schedule sessions easily' : `No ${tab.toLowerCase()} sessions`}</h2>
          <p>Get started by creating a new session or a bookable session type.</p>
          <button className={s.primaryButton} onClick={() => setCreating(true)}>
            New Session
          </button>
          <button className={s.textButton} onClick={() => setView('sessiontypes')}>
            Session Types
          </button>
        </div>
      ) : (
        <div className={s.sessionGrid}>
          {rows.map((b) => (
            <article className={s.sessionCard} key={b.id} onClick={() => setSelected(b)}>
              <div style={{ minWidth: 0 }}>
                <Badge type={b.status} label={b.status === 'pending' ? 'Awaiting Client' : b.status} />
                <strong>{b.client}</strong>
                <small>{b.type}</small>
                <small className={s.sessionWhen}>{fmtWhen(b.date, b.time)}</small>
                <small>
                  {b.location || 'Location TBD'}
                  {b.source === 'public' ? ' · Online request' : ''}
                </small>
                {b.discountCode && (
                  <small>
                    {b.discountCode} · {money(b.finalPrice)} after discount
                  </small>
                )}
              </div>
              <button
                className={s.textButton}
                onClick={(event) => {
                  event.stopPropagation()
                  setSelected(b)
                }}
              >
                View details →
              </button>
              <span className={s.sessionChevron} aria-hidden="true">
                ›
              </span>
            </article>
          ))}
        </div>
      )}
      {creating && (
        <Modal
          title="New Session"
          onClose={() => setCreating(false)}
          footer={
            <>
              <button style={T.btn} onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button style={T.btnPrimary} onClick={create}>
                Create Session
              </button>
            </>
          }
        >
          {field(
            'Client',
            <select
              className={s.input}
              value={form.clientId}
              onChange={(e) => setForm((v) => ({ ...v, clientId: e.target.value }))}
            >
              <option value="">Choose a client</option>
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.email}
                </option>
              ))}
            </select>,
          )}
          {field(
            'Session Type',
            <select
              className={s.input}
              value={form.typeId}
              onChange={(e) => setForm((v) => ({ ...v, typeId: e.target.value }))}
            >
              <option value="">Choose a session type</option>
              {data.sessionCatalog.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {money(t.price)}
                </option>
              ))}
            </select>,
          )}
          <div className={s.formGrid}>
            {field(
              'Date',
              input(form.date, (date) => setForm((v) => ({ ...v, date })), { type: 'date' }),
            )}
            {field(
              'Time',
              input(form.time, (time) => setForm((v) => ({ ...v, time })), { type: 'time', step: 1800 }),
            )}
          </div>
          {field(
            'Notes',
            <textarea
              className={s.input}
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((v) => ({ ...v, notes: e.target.value }))}
            />,
          )}
        </Modal>
      )}
      {selected && (
        <Modal
          title={`${selected.client} · ${selected.type}`}
          onClose={() => setSelected(null)}
          footer={
            <>
              <button style={T.btn} onClick={() => setSelected(null)}>
                Close
              </button>
              <button
                style={T.btnDanger}
                onClick={async () => {
                  if (await askConfirm(`Delete session for ${selected.client}?`)) {
                    setData((v) => ({ ...v, bookings: v.bookings.filter((item) => item.id !== selected.id) }))
                    setSelected(null)
                    toast('Session deleted')
                  }
                }}
              >
                Delete session
              </button>
            </>
          }
        >
          <div className={s.sessionDetail}>
            <div>
              <span>Date</span>
              <strong>{fmtWhen(selected.date)}</strong>
            </div>
            <div>
              <span>Time</span>
              <strong>{fmtWhen('', selected.time) || 'TBD'}</strong>
            </div>
            <div>
              <span>Location</span>
              <strong>{selected.location || 'TBD'}</strong>
            </div>
            <div>
              <span>Price</span>
              <strong>{money(selected.finalPrice ?? selected.price)}</strong>
            </div>
          </div>
          {field(
            'Status',
            <select
              className={s.input}
              value={selected.status}
              onChange={(e) => {
                const next = { ...selected, status: e.target.value }
                setSelected(next)
                setData((v) => ({ ...v, bookings: v.bookings.map((item) => (item.id === selected.id ? next : item)) }))
                toast('Session updated')
              }}
            >
              <option value="inquiry">Inquiry</option>
              <option value="pending">Awaiting Client</option>
              <option value="confirmed">Confirmed</option>
              <option value="canceled">Canceled</option>
            </select>,
          )}
          {selected.notes && <p className={s.hint}>{selected.notes}</p>}
        </Modal>
      )}
    </div>
  )
}
