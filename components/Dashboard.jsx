import { T, C } from '../lib/tokens'
import { fmtDate, fmtTime, fmtDollars } from '../lib/format'
import { nextInstallment } from '../lib/invoices'
import { docTone } from '../lib/documents'
import { Badge, Avatar } from './UI'
import { MoneyCard } from './Expenses'

// Upcoming sessions for the dashboard: real sessions (not canceled) plus any
// booked project whose session date is coming up but has no session made for
// it yet — so a booked client still shows up before a session is created.
function upcomingSessions(data) {
  const today = new Date().toLocaleDateString('en-CA')
  const live = data.bookings.filter((b) => b.status !== 'canceled' && b.date && b.date >= today)
  const fromProjects = data.clients
    .filter((c) => !c.archived && c.status === 'booked' && c.date && c.date >= today)
    .filter((c) => !live.some((b) => b.clientId === c.id || (!b.clientId && b.client === c.name)))
    .map((c) => ({
      id: `project-${c.id}`,
      clientId: c.id,
      client: c.name,
      date: c.date,
      time: '',
      type: c.type,
      status: 'confirmed',
      fromProject: true,
    }))
  return [...live, ...fromProjects].sort((x, y) => `${x.date}${x.time || ''}`.localeCompare(`${y.date}${y.time || ''}`))
}

function MiniCalendar({ bookings, onOpen }) {
  const now = new Date(),
    year = now.getFullYear(),
    month = now.getMonth()
  const first = new Date(year, month, 1).getDay(),
    days = new Date(year, month + 1, 0).getDate()
  const dateFor = (day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const next = [...bookings]
    .filter((item) => item.date >= new Date().toLocaleDateString('en-CA') && item.status !== 'canceled')
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0]
  return (
    <div style={T.card} className="dashboard-calendar-card">
      <div className="dashboard-card-title">
        <strong>{now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
        <button style={T.btnGhost} onClick={onOpen}>
          Full calendar
        </button>
      </div>
      <div className="mini-calendar-grid">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
          <small key={`${day}-${index}`}>{day}</small>
        ))}
        {Array(first)
          .fill(null)
          .map((_, index) => (
            <span key={`blank-${index}`} />
          ))}
        {Array.from({ length: days }, (_, index) => index + 1).map((day) => {
          const count = bookings.filter((item) => item.date === dateFor(day) && item.status !== 'canceled').length
          return (
            <button
              key={day}
              className={`${dateFor(day) === new Date().toLocaleDateString('en-CA') ? 'today' : ''} ${count ? 'booked' : ''}`}
              onClick={onOpen}
            >
              {day}
              {count > 0 && <i>{count}</i>}
            </button>
          )
        })}
      </div>
      <div className="mini-calendar-next">
        {next ? (
          <>
            <small>Next session</small>
            <strong>{next.client}</strong>
            <span>
              {fmtDate(next.date)}
              {next.time ? ` · ${fmtTime(next.time)}` : next.type ? ` · ${next.type}` : ''}
            </span>
          </>
        ) : (
          <span>No upcoming sessions</span>
        )}
      </div>
    </div>
  )
}

// What is waiting on the studio, worst first. Each one opens the page where it is handled.
function needsAttention(data) {
  const today = new Date().toLocaleDateString('en-CA'),
    many = (n, one, more) => (n === 1 ? one : more)
  const late = data.invoices
    .map((i) => i.status !== 'paid' && nextInstallment(i))
    .filter((row) => row && /^\d{4}-\d{2}-\d{2}/.test(row.due) && row.due.slice(0, 10) < today)
  const toSign = data.contracts.filter((k) => k.status === 'signed' && docTone('contract', k) !== 'done').length
  const unsigned = data.contracts.filter((k) => k.status === 'pending' && k.fields?.sentAt).length
  const drafts = data.contracts.filter((k) => k.status === 'pending' && !k.fields?.sentAt).length
  const unread = data.messages.filter((m) => m.unread).length
  const inquiries = data.clients.filter((c) => !c.archived && c.status === 'inquiry').length
  return [
    late.length > 0 && {
      view: 'invoices',
      tone: 'red',
      count: late.length,
      title: many(late.length, 'payment overdue', 'payments overdue'),
      detail: `${fmtDollars(late.reduce((sum, row) => sum + row.remaining, 0))} to collect`,
    },
    unread > 0 && {
      view: 'inbox',
      tone: 'rose',
      count: unread,
      title: many(unread, 'unread conversation', 'unread conversations'),
      detail: 'Clients waiting for a reply',
    },
    toSign > 0 && {
      view: 'contracts',
      tone: 'purple',
      count: toSign,
      title: many(toSign, 'contract to countersign', 'contracts to countersign'),
      detail: 'The client has signed',
    },
    inquiries > 0 && {
      view: 'projects',
      tone: 'blue',
      count: inquiries,
      title: many(inquiries, 'open inquiry', 'open inquiries'),
      detail: 'Not booked yet',
    },
    unsigned > 0 && {
      view: 'contracts',
      tone: 'amber',
      count: unsigned,
      title: many(unsigned, 'contract unsigned', 'contracts unsigned'),
      detail: 'Waiting for the client',
    },
    drafts > 0 && {
      view: 'contracts',
      tone: 'amber',
      count: drafts,
      title: many(drafts, 'contract not sent', 'contracts not sent'),
      detail: 'Send it to be signed',
    },
  ].filter(Boolean)
}

export function Dashboard({ data, setData, toast, setView, openClientCard }) {
  const totalRevenue = data.invoices.reduce((s, i) => s + i.paid, 0)
  const outstanding = data.invoices.reduce((s, i) => s + (i.amount - i.paid), 0)
  const active = data.clients.filter((c) => !c.archived && c.status !== 'done').length
  const upcomingList = upcomingSessions(data)
  const upcoming = upcomingList.filter((b) => b.status === 'confirmed').length
  const next = upcomingList[0],
    attention = needsAttention(data)
  const nextDate = next ? new Date(`${next.date}T00:00:00`) : null
  const daysAway = next ? Math.round((nextDate - new Date(new Date().toDateString())) / 86400000) : 0
  const openNext = () => {
    const client = data.clients.find((c) => c.id === next.clientId || c.name === next.client)
    client && openClientCard ? openClientCard(client) : setView('calendar')
  }
  return (
    <div>
      <div className="next-banner">
        {next ? (
          <>
            <div className="next-banner-date">
              <strong>{nextDate.getDate()}</strong>
              <span>{nextDate.toLocaleDateString('en-US', { month: 'short' })}</span>
            </div>
            <div className="next-banner-text">
              <p>
                {daysAway === 0
                  ? 'Next session is today'
                  : daysAway === 1
                    ? 'Next session is tomorrow'
                    : `Next session in ${daysAway} days`}
              </p>
              <h2>{next.client}</h2>
              <span>
                {[
                  nextDate.toLocaleDateString('en-US', { weekday: 'long' }),
                  fmtTime(next.time),
                  next.type,
                  next.location,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </div>
            <button onClick={openNext}>Open client</button>
          </>
        ) : (
          <>
            <div className="next-banner-text">
              <h2>No sessions coming up</h2>
              <span>Booked sessions will show here.</span>
            </div>
            <button onClick={() => setView('calendar')}>Open calendar</button>
          </>
        )}
      </div>
      <section className="attention" aria-label="Needs your attention">
        <h3>Needs your attention</h3>
        {attention.length === 0 ? (
          <p>You&apos;re all caught up.</p>
        ) : (
          <div>
            {attention.map((a) => (
              <button type="button" key={a.title} className={`attention-${a.tone}`} onClick={() => setView(a.view)}>
                <i>{a.count}</i>
                <span>
                  <strong>{a.title}</strong>
                  <small>{a.detail}</small>
                </span>
                <b aria-hidden="true">›</b>
              </button>
            ))}
          </div>
        )}
      </section>
      <MoneyCard data={data} setData={setData} toast={toast} setView={setView} />
      <div className="dashboard-metric-grid metric-strip">
        {[
          { label: 'Revenue collected', value: fmtDollars(totalRevenue), sub: 'all time' },
          {
            label: 'Outstanding',
            value: fmtDollars(outstanding),
            sub: `${data.invoices.filter((i) => i.status !== 'paid').length} invoices`,
          },
          { label: 'Active clients', value: active, sub: `of ${data.clients.filter((c) => !c.archived).length} total` },
          { label: 'Sessions confirmed', value: upcoming, sub: 'upcoming' },
        ].map((m, i) => (
          <button
            key={m.label}
            className={`dashboard-metric-card tone-${i}`}
            onClick={() => setView(i === 0 || i === 1 ? 'invoices' : i === 2 ? 'clients' : 'sessions')}
          >
            <div style={T.metricLabel}>{m.label}</div>
            <div className="metric-value" style={T.metricValue}>
              {m.value}
            </div>
            <div style={T.metricSub}>{m.sub}</div>
          </button>
        ))}
      </div>
      <div className="dashboard-content-grid">
        <div style={T.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <div style={{ fontWeight: 500, fontSize: 14 }}>Recent clients</div>
            <button style={{ ...T.btnGhost, color: C.muted, fontSize: 12 }} onClick={() => setView('clients')}>
              View all
            </button>
          </div>
          {data.clients
            .filter((c) => !c.archived)
            .slice(0, 5)
            .map((c, i, arr) => (
              <div
                key={c.id}
                className="data-row-mobile"
                onClick={() => openClientCard?.(c)}
                role={openClientCard ? 'button' : undefined}
                tabIndex={openClientCard ? 0 : undefined}
                onKeyDown={(e) => {
                  if (openClientCard && (e.key === 'Enter' || e.key === ' ')) openClientCard(c)
                }}
                style={{
                  ...T.dataRow,
                  borderBottom: i === arr.length - 1 ? 'none' : `1px solid ${C.border}`,
                  cursor: openClientCard ? 'pointer' : 'default',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                  <Avatar name={c.name} size={32} />
                  <div>
                    <div style={{ fontWeight: 500, fontSize: 13.5 }}>{c.name}</div>
                    <div style={{ fontSize: 12, color: C.muted }}>
                      {c.type} · {fmtDate(c.date)}
                    </div>
                  </div>
                </div>
                <Badge type={c.status} label={c.status} />
              </div>
            ))}
        </div>
        <div style={T.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <div style={{ fontWeight: 500, fontSize: 14 }}>Upcoming sessions</div>
            <button style={{ ...T.btnGhost, color: C.muted, fontSize: 12 }} onClick={() => setView('calendar')}>
              Calendar
            </button>
          </div>
          {upcomingList.slice(0, 5).map((b, i, arr) => (
            <div
              key={b.id}
              className="data-row-mobile"
              onClick={() => {
                const client = data.clients.find((c) => c.id === b.clientId || c.name === b.client)
                if (client) openClientCard?.(client)
              }}
              style={{
                ...T.dataRow,
                borderBottom: i === arr.length - 1 ? 'none' : `1px solid ${C.border}`,
                cursor: openClientCard ? 'pointer' : 'default',
              }}
            >
              <div>
                <div style={{ fontWeight: 500, fontSize: 13.5 }}>{b.client}</div>
                <div style={{ fontSize: 12, color: C.muted }}>
                  {fmtDate(b.date)}
                  {b.time ? ` · ${fmtTime(b.time)}` : b.type ? ` · ${b.type}` : ''}
                </div>
              </div>
              <Badge type={b.fromProject ? 'booked' : b.status} label={b.fromProject ? 'booked' : b.status} />
            </div>
          ))}
          {upcomingList.length === 0 && (
            <div style={{ textAlign: 'center', padding: '24px 0', color: C.faint, fontSize: 13 }}>
              No upcoming sessions
            </div>
          )}
        </div>
        <MiniCalendar
          bookings={[...data.bookings, ...upcomingList.filter((b) => b.fromProject)]}
          onOpen={() => setView('calendar')}
        />
      </div>
    </div>
  )
}
