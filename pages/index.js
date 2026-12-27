import { useState, useEffect, useMemo, useRef } from 'react'
import Head from 'next/head'
import { T, C } from '../lib/tokens'
import { reloadApp } from '../lib/pwa'
import { versionLabel } from '../lib/version'
import { seed } from '../lib/data'
import { pibase } from '../lib/pibase'
import { loadUserData, syncCollections } from '../lib/db'
import { assignInvoiceNumbers, hasInvoiceNumber, invoiceLabel } from '../lib/invoices'
import { Toast, Splash, askConfirm } from '../components/UI'
import Projects, { CardModalExport as CardModal } from '../components/Projects'
import Clients from '../components/Clients'
import Contacts from '../components/Contacts'
import ContactFormSettings from '../components/ContactForm'
import Settings from '../components/Settings'
import Finances from '../components/Finances'
import { Dashboard } from '../components/Dashboard'
import { Analytics } from '../components/Analytics'
import { Calendar } from '../components/Calendar'
import { Invoices } from '../components/Invoices'
import { Contracts } from '../components/Contracts'
import { Inbox } from '../components/Inbox'
import { SessionTypes } from '../components/SessionTypes'
import { Sessions } from '../components/Sessions'
import { Discounts } from '../components/Discounts'

const todayLabel = () => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
const VIEW_STORAGE_KEY = 'ehs-studio-active-view'
const VALID_VIEWS = new Set([
  'dashboard',
  'analytics',
  'finances',
  'projects',
  'clients',
  'contacts',
  'sessiontypes',
  'sessions',
  'calendar',
  'discounts',
  'invoices',
  'contracts',
  'inbox',
  'contactform',
  'settings',
])

function getInitialView() {
  if (typeof window === 'undefined') return 'dashboard'
  const params = new URLSearchParams(window.location.search)
  const fromUrl = params.get('view')
  if (VALID_VIEWS.has(fromUrl)) return fromUrl
  const fromStorage = window.localStorage.getItem(VIEW_STORAGE_KEY)
  return VALID_VIEWS.has(fromStorage) ? fromStorage : 'dashboard'
}

// ── Global search ─────────────────────────────────────────────────
function GlobalSearch({ data, setView }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef()
  useEffect(() => {
    const h = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  const results = useMemo(() => {
    if (!q.trim()) return []
    const lo = q.toLowerCase()
    const r = []
    data.clients
      .filter((c) => !c.archived)
      .forEach((c) => {
        if (c.name.toLowerCase().includes(lo) || (c.email || '').toLowerCase().includes(lo))
          r.push({ cat: 'Client', label: c.name, sub: `${c.type} · ${c.email || ''}`, view: 'clients' })
      })
    data.invoices.forEach((i) => {
      if (i.client.toLowerCase().includes(lo) || (i.number || '').toLowerCase().includes(lo))
        r.push({
          cat: 'Invoice',
          label: `${invoiceLabel(i)} · ${i.client}`,
          sub: '$' + i.amount.toLocaleString(),
          view: 'invoices',
        })
    })
    data.bookings.forEach((b) => {
      if (b.client.toLowerCase().includes(lo))
        r.push({ cat: 'Booking', label: b.client, sub: b.date + ' · ' + b.location, view: 'calendar' })
    })
    return r.slice(0, 7)
  }, [q, data])
  return (
    <div style={{ flex: 1, position: 'relative' }} ref={ref}>
      <span
        style={{
          position: 'absolute',
          left: 11,
          top: '50%',
          transform: 'translateY(-50%)',
          color: C.faint,
          fontSize: 14,
          pointerEvents: 'none',
        }}
      >
        ⌕
      </span>
      <input
        style={{ ...T.formInput, paddingLeft: 32, paddingRight: q ? 32 : 12, background: C.surface, fontSize: 13.5 }}
        placeholder="Search clients, invoices, bookings..."
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
      />
      {q && (
        <button
          onClick={() => {
            setQ('')
            setOpen(false)
          }}
          style={{
            position: 'absolute',
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: C.faint,
            fontSize: 16,
            lineHeight: 1,
          }}
        >
          ×
        </button>
      )}
      {open && results.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 12,
            boxShadow: '0 12px 40px rgba(0,0,0,0.1)',
            zIndex: 50,
            overflow: 'hidden',
          }}
        >
          {results.map((r, i) => (
            <div
              key={i}
              onClick={() => {
                setView(r.view)
                setOpen(false)
                setQ('')
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '11px 16px',
                borderBottom: i < results.length - 1 ? `1px solid ${C.border}` : 'none',
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = C.surface2)}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            >
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontSize: 11,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: C.faint,
                    fontWeight: 600,
                    marginBottom: 1,
                  }}
                >
                  {r.cat}
                </div>
                <div style={{ fontWeight: 500, fontSize: 13.5 }}>{r.label}</div>
                <div style={{ fontSize: 12, color: C.muted }}>{r.sub}</div>
              </div>
              <span style={{ color: C.faint }}>→</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Nav icons ─────────────────────────────────────────────────────
const NAV_ICONS = {
  dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  analytics: 'M4 20V11M10 20V4M16 20v-7M3 20h18',
  finances:
    'M12 3v18M16.5 7.5c-.8-1.3-2.4-2-4.5-2-2.6 0-4.3 1.2-4.3 3.1 0 4.3 9 2.2 9 6.5 0 2-1.9 3.3-4.6 3.3-2.3 0-4-.9-4.8-2.4',
  projects: 'M3 6h6l2 2h10v11H3z',
  clients: 'M12 20s-8-4.6-8-10.4A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.6C20 15.4 12 20 12 20z',
  contacts:
    'M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M17 5a3 3 0 0 1 0 6M18 15c2.2.5 3.5 2.4 3.5 5',
  sessiontypes: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  sessions: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  discounts: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01',
  invoices: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  contracts: 'M6 3h9l4 4v14H6zM14 3v5h5M9 16c1-3 2-3 3 0s2 0 3-1',
  inbox: 'M3 6h18v13H3zM3 7l9 7 9-7',
  contactform: 'M5 4h14v17H5zM9 3h6v3H9zM9 11h6M9 15h4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  settings:
    'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
}
const NavIcon = ({ id }) => (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={NAV_ICONS[id]} />
  </svg>
)

// Grouped by the job being done, not one long list.
const NAV_GROUPS = [
  [
    '',
    [
      ['dashboard', 'Dashboard'],
      ['inbox', 'Inbox'],
      ['calendar', 'Calendar'],
    ],
  ],
  [
    'Clients',
    [
      ['projects', 'Projects'],
      ['clients', 'Clients'],
      ['contacts', 'Contacts'],
      ['contactform', 'Contact Form'],
    ],
  ],
  [
    'Bookings',
    [
      ['sessions', 'Sessions'],
      ['sessiontypes', 'Session Types'],
      ['discounts', 'Discounts'],
    ],
  ],
  [
    'Money',
    [
      ['invoices', 'Invoices'],
      ['contracts', 'Contracts'],
      ['finances', 'Finances'],
      ['analytics', 'Analytics'],
    ],
  ],
  ['', [['settings', 'Settings']]],
]
// Phones: the four pages used most stay one tap away, and Menu opens the rest.
const PHONE_TABS = [
  ['dashboard', 'Home'],
  ['projects', 'Projects'],
  ['calendar', 'Calendar'],
  ['inbox', 'Inbox'],
]

function PhoneTabs({ active, setActive, unread, onMenu }) {
  const inMenu = !PHONE_TABS.some(([id]) => id === active)
  return (
    <nav className="phone-tabs" aria-label="Main pages">
      {PHONE_TABS.map(([id, label]) => (
        <button
          type="button"
          key={id}
          className={active === id ? 'active' : ''}
          aria-current={active === id ? 'page' : undefined}
          onClick={() => {
            setActive(id)
            window.scrollTo(0, 0)
          }}
        >
          <NavIcon id={id} />
          <span>{label}</span>
          {id === 'inbox' && unread > 0 && <i aria-label={`${unread} unread`}>{unread}</i>}
        </button>
      ))}
      <button type="button" className={inMenu ? 'active' : ''} onClick={onMenu}>
        <NavIcon id="menu" />
        <span>Menu</span>
      </button>
    </nav>
  )
}

// ── Sidebar ───────────────────────────────────────────────────────
function Sidebar({ active, setActive, unread, open, onClose, user, onSignOut }) {
  const handleNav = (id) => {
    setActive(id)
    onClose()
  }

  return (
    <>
      {/* Mobile backdrop */}
      <div onClick={onClose} className={`mobile-backdrop${open ? ' mobile-backdrop-open' : ''}`} />
      <div className={`sidebar-nav${open ? ' sidebar-open' : ''}`}>
        {/* Logo */}
        <div className="side-brand">
          <div>
            <strong>Ellie&apos;s Heartstrings</strong>
            <span>Studio Manager</span>
          </div>
          {/* Mobile close button */}
          <button onClick={onClose} className="mobile-close-btn" aria-label="Close menu">
            ×
          </button>
        </div>

        <nav className="side-scroll">
          {NAV_GROUPS.map(([title, items]) => (
            <div key={items[0][0]} className="side-group">
              {title && <div className="side-section">{title}</div>}
              {items.map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  className={`side-item${active === id ? ' active' : ''}`}
                  aria-current={active === id ? 'page' : undefined}
                  onClick={() => handleNav(id)}
                >
                  <NavIcon id={id} />
                  <span style={{ flex: 1 }}>{label}</span>
                  {id === 'inbox' && unread > 0 && <span style={T.navBadge}>{unread}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="side-foot">
          <div className="side-user">
            <div className="side-avatar">{user ? user.email.slice(0, 2).toUpperCase() : 'EH'}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="side-email">{user ? user.email : 'Ellie Heartstrings'}</div>
              <button onClick={onSignOut}>Sign out</button>
            </div>
          </div>
          <div title="App version · build · date" className="side-version">
            {versionLabel()}
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 768px) {
          .sidebar-nav {
            backface-visibility: hidden;
            transform: translate3d(-100%, 0, 0);
            will-change: transform;
          }
          .sidebar-nav.sidebar-open {
            transform: translate3d(0, 0, 0);
            box-shadow: 4px 0 24px rgba(0,0,0,0.12);
          }
          .mobile-backdrop {
            background: rgba(17, 17, 16, 0.28);
            display: block !important;
            inset: 0;
            opacity: 0;
            pointer-events: none;
            position: fixed;
            transition: opacity 0.2s ease, visibility 0.2s ease;
            visibility: hidden;
            z-index: 25;
          }
          .mobile-backdrop.mobile-backdrop-open {
            opacity: 1;
            pointer-events: auto;
            visibility: visible;
          }
          .sidebar-nav .mobile-close-btn { display: block; }
        }
        @media (min-width: 769px) {
          .mobile-backdrop { display: none; }
        }
      `}</style>
    </>
  )
}

// ── Root ──────────────────────────────────────────────────────────
export default function Home() {
  const [view, setView] = useState('dashboard')
  const viewRef = useRef(view)
  viewRef.current = view
  const [data, setData] = useState(seed)
  const [localReady, setLocalReady] = useState(false)
  const [toastMsg, setToastMsg] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [calendarCardModal, setCalendarCardModal] = useState(null)
  const [user, setUser] = useState(null)
  const [dbReady, setDbReady] = useState(false)
  const [authChecked, setAuthChecked] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saveStatus, setSaveStatus] = useState('saved')
  const [reloading, setReloading] = useState(false)
  const [retryTick, setRetryTick] = useState(0)
  const toast = (msg) => setToastMsg(msg)

  useEffect(() => {
    setView(getInitialView())
    setLocalReady(true)
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.body.style.overflow = sidebarOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [sidebarOpen])

  const setActiveView = (nextView) => {
    const safeView = VALID_VIEWS.has(nextView) ? nextView : 'dashboard'
    setView(safeView)
    if (typeof window === 'undefined') return
    window.localStorage.setItem(VIEW_STORAGE_KEY, safeView)
    const url = new URL(window.location.href)
    url.searchParams.set('view', safeView)
    window.history.replaceState({}, '', url)
  }

  useEffect(() => {
    if (typeof window === 'undefined' || !localReady) return
    window.localStorage.setItem(VIEW_STORAGE_KEY, view)
    const url = new URL(window.location.href)
    if (url.searchParams.get('view') !== view) {
      url.searchParams.set('view', view)
      window.history.replaceState({}, '', url)
    }
  }, [view, localReady])

  // ── Auth + initial DB load ──────────────────────────────────────
  useEffect(() => {
    if (!pibase) {
      setDbReady(false)
      setLoadError('PIBASE is not configured. Set NEXT_PUBLIC_PIBASE_URL and NEXT_PUBLIC_PIBASE_ANON_KEY.')
      return
    }

    let loadGeneration = 0

    let loadedUserId = null
    const loadSession = async (session) => {
      if (session && session.user.id === loadedUserId) return
      const generation = ++loadGeneration
      if (!session) {
        loadedUserId = null
        setUser(null)
        setDbReady(false)
        setData(seed)
        setAuthChecked(true)
        return
      }
      setUser(session.user)
      try {
        const dbData = await loadUserData(session.user.id)
        if (generation !== loadGeneration) return
        setData(dbData)
        setLoadError('')
        setDbReady(true)
        loadedUserId = session.user.id
      } catch (error) {
        if (generation !== loadGeneration) return
        console.error('[db] initial load', error)
        setLoadError(error.message)
        setDbReady(false)
      }
      setAuthChecked(true)
    }

    pibase.auth.getSession().then(({ data: { session } }) => loadSession(session))

    const {
      data: { subscription },
    } = pibase.auth.onAuthStateChange((event, session) => {
      // The auth client holds a lock during this callback. Database queries
      // must run after it returns, or session lookup can deadlock.
      if (event === 'SIGNED_IN' && session) setTimeout(() => loadSession(session), 0)
      if (event === 'SIGNED_OUT') setTimeout(() => loadSession(null), 0)
    })
    return () => {
      ++loadGeneration
      subscription.unsubscribe()
    }
  }, [])

  // ── Collection sync engine ─────────────────────────────────────
  // Diffs current data vs last-synced snapshot and persists adds,
  // edits, and deletes to PIBASE. Debounced to batch rapid changes.
  const snapshotRef = useRef(null)
  const syncPromiseRef = useRef(Promise.resolve())
  const syncUserRef = useRef(null)
  const latestDataRef = useRef(data)
  const retryTimerRef = useRef(null)
  latestDataRef.current = data
  useEffect(() => {
    if (!dbReady || !user) {
      snapshotRef.current = null
      syncUserRef.current = null
      clearTimeout(retryTimerRef.current)
      return
    }
    syncUserRef.current = user.id
    if (snapshotRef.current === null) {
      // First run after DB load — take the baseline, don't sync
      snapshotRef.current = data
      setSaveStatus('saved')
      return
    }
    if (JSON.stringify(snapshotRef.current) === JSON.stringify(data)) return
    setSaveStatus('saving')
    const timer = setTimeout(() => {
      syncPromiseRef.current = syncPromiseRef.current
        .then(async () => {
          if (syncUserRef.current !== user.id || !snapshotRef.current) return
          await syncCollections(user.id, snapshotRef.current, data)
          snapshotRef.current = data
          if (JSON.stringify(latestDataRef.current) === JSON.stringify(data)) setSaveStatus('saved')
        })
        .catch((error) => {
          console.error('[sync]', error)
          if (syncUserRef.current !== user.id) return
          setSaveStatus('retrying')
          clearTimeout(retryTimerRef.current)
          retryTimerRef.current = setTimeout(() => setRetryTick((tick) => tick + 1), 3000)
        })
    }, 400)
    return () => clearTimeout(timer)
  }, [data, dbReady, user?.id, retryTick])

  // Clients accept quotes, answer questionnaires, sign contracts and reply
  // to messages from their own links and email. When the studio comes back to the tab, pull those
  // updates in — but only if nothing local is still waiting to save.
  useEffect(() => {
    if (!dbReady || !user) return
    let lastRefresh = Date.now()
    let refreshing = false
    // Every change bumps this studio's row in data_versions (migration 017): reading that
    // one number first means the full reload only runs when something really changed.
    let lastVersion = null
    const currentVersion = async () => {
      try {
        const { data: row, error } = await pibase
          .from('data_versions')
          .select('version')
          .eq('user_id', user.id)
          .maybeSingle()
        return error ? undefined : (row?.version ?? 0)
      } catch {
        return undefined
      }
    }
    const refresh = async ({ minGap = 15000 } = {}) => {
      if (document.visibilityState !== 'visible' || refreshing || Date.now() - lastRefresh < minGap) return
      const idle = () =>
        snapshotRef.current && JSON.stringify(snapshotRef.current) === JSON.stringify(latestDataRef.current)
      if (!idle()) return
      refreshing = true
      lastRefresh = Date.now()
      try {
        const version = await currentVersion()
        if (version !== undefined && version === lastVersion) return // nothing changed
        const fresh = await loadUserData(user.id)
        if (!idle() || syncUserRef.current !== user.id) return
        lastVersion = version
        if (JSON.stringify(fresh) === JSON.stringify(latestDataRef.current)) return
        snapshotRef.current = fresh
        setData(fresh)
      } catch (error) {
        console.error('[db] refresh', error)
      } finally {
        refreshing = false
      }
    }
    // Also check every minute so client replies and chat messages appear
    // while the app is open — every 10 seconds while the Inbox is open.
    const timer = setInterval(() => refresh({ minGap: viewRef.current === 'inbox' ? 9000 : 59000 }), 10000)
    const onWake = () => refresh()
    window.addEventListener('focus', onWake)
    document.addEventListener('visibilitychange', onWake)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onWake)
      document.removeEventListener('visibilitychange', onWake)
    }
  }, [dbReady, user?.id])

  // Notifications tapped while the app is open switch to their page.
  useEffect(() => {
    const go = (event) => setActiveView(event.detail)
    window.addEventListener('ehs:navigate', go)
    return () => window.removeEventListener('ehs:navigate', go)
  }, [])

  // Unread conversations as a badge on the installed app's icon.
  const unreadCount = dbReady ? data.messages.filter((m) => m.unread).length : 0
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('setAppBadge' in navigator)) return
    ;(unreadCount ? navigator.setAppBadge(unreadCount) : navigator.clearAppBadge()).catch(() => {})
  }, [unreadCount])

  // Older invoices were stored with only a UUID (or "INV-001"). Give each a
  // "#1xxx" number once after loading; the sync engine above persists it.
  useEffect(() => {
    if (!dbReady || data.invoices.every(hasInvoiceNumber)) return
    setData((d) => ({ ...d, invoices: assignInvoiceNumbers(d.invoices) }))
  }, [dbReady, data.invoices])

  useEffect(() => {
    if (!pibase) return
    const warnOnExit = (event) => {
      if (
        !dbReady ||
        !snapshotRef.current ||
        JSON.stringify(snapshotRef.current) === JSON.stringify(latestDataRef.current)
      )
        return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnOnExit)
    return () => window.removeEventListener('beforeunload', warnOnExit)
  }, [dbReady])

  const handleSignOut = async () => {
    if (
      saveStatus !== 'saved' &&
      !(await askConfirm('Changes are still saving. Sign out anyway?', { confirmLabel: 'Sign out' }))
    )
      return
    if (pibase) await pibase.auth.signOut()
  }

  if (!dbReady) {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine
    if (!offline && !loadError && !authChecked) return <Splash />
    return (
      <Splash>
        <p>
          {offline
            ? "You're offline. Connect to the internet to load your studio."
            : loadError || 'Sign in to access your studio data.'}
        </p>
        {authChecked && (
          <a href="/login" style={{ ...T.btnPrimary, marginTop: 16, textDecoration: 'none' }}>
            Go to sign in
          </a>
        )}
      </Splash>
    )
  }

  const props = { data, setData, toast, setView: setActiveView }
  const unread = data.messages.filter((m) => m.unread).length

  const pageTitles = {
    dashboard: ['Dashboard', todayLabel()],
    analytics: ['Analytics', 'Business overview'],
  }

  const views = {
    dashboard: <Dashboard {...props} openClientCard={(c) => setCalendarCardModal(c)} />,
    analytics: <Analytics {...props} />,
    finances: <Finances {...props} />,
    projects: <Projects {...props} />,
    clients: <Clients {...props} sessionTypes={data.sessionTypes} />,
    contacts: <Contacts {...props} />,
    sessiontypes: <SessionTypes {...props} />,
    sessions: <Sessions {...props} />,
    calendar: <Calendar {...props} openClientCard={(c) => setCalendarCardModal(c)} />,
    discounts: <Discounts {...props} />,
    invoices: <Invoices {...props} />,
    contracts: <Contracts {...props} />,
    inbox: <Inbox {...props} openClientCard={(c) => setCalendarCardModal(c)} />,
    contactform: <ContactFormSettings {...props} />,
    settings: <Settings {...props} />,
  }

  return (
    <>
      <Head>
        <title>EHS Studio Manager</title>
      </Head>

      <div className="studio" style={{ display: 'flex', minHeight: '100vh', background: C.bg }}>
        <Sidebar
          active={view}
          setActive={setActiveView}
          unread={unread}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          user={user}
          onSignOut={handleSignOut}
        />

        <div className="layout-main" style={{ marginLeft: 232, flex: 1, padding: '28px 40px', minHeight: '100vh' }}>
          {/* Topbar */}
          <div className="topbar-wrap" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
            <GlobalSearch data={data} setView={setActiveView} />
            <button
              type="button"
              className="reload-btn"
              title="Reload to get the latest version"
              aria-label="Reload app"
              disabled={reloading}
              onClick={async () => {
                if (
                  pibase &&
                  saveStatus !== 'saved' &&
                  !(await askConfirm('Your latest changes are still saving. Reload anyway?', {
                    confirmLabel: 'Reload anyway',
                  }))
                )
                  return
                setReloading(true)
                reloadApp()
              }}
              style={{
                flexShrink: 0,
                width: 34,
                height: 34,
                borderRadius: 8,
                border: `1px solid ${C.border}`,
                background: C.surface,
                color: C.muted,
                fontSize: 17,
                lineHeight: 1,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
              }}
            >
              <span
                aria-hidden="true"
                style={{ display: 'inline-block', animation: reloading ? 'reload-spin .8s linear infinite' : 'none' }}
              >
                ↻
              </span>
            </button>
            {pibase && (
              <span
                role="status"
                style={{ fontSize: 12, color: saveStatus === 'retrying' ? C.red : C.muted, whiteSpace: 'nowrap' }}
              >
                {saveStatus === 'saved' ? 'Saved' : saveStatus === 'retrying' ? 'Save failed · retrying' : 'Saving…'}
              </span>
            )}
          </div>

          {/* Page title */}
          {pageTitles[view] && (
            <div
              className="page-header-wrap"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 28 }}
            >
              <div>
                <div className="page-title-text" style={T.pageTitle}>
                  {pageTitles[view][0]}
                </div>
                <div style={T.pageSub}>{pageTitles[view][1]}</div>
              </div>
            </div>
          )}

          {views[view] || views.dashboard}
        </div>

        <PhoneTabs active={view} setActive={setActiveView} unread={unread} onMenu={() => setSidebarOpen(true)} />
        {toastMsg && <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />}
        {calendarCardModal && (
          <CardModal
            client={calendarCardModal}
            stages={data.stages || []}
            sessionTypes={data.sessionTypes || []}
            data={data}
            setData={setData}
            onClose={() => setCalendarCardModal(null)}
            toast={toast}
          />
        )}
      </div>

      <style>{`
        @media (max-width: 768px) {
          .layout-main {
            margin-left: 0 !important;
            padding: 16px !important;
            padding-top: 72px !important;
          }
          .topbar-wrap {
            position: fixed !important;
            top: 0; left: 0; right: 0;
            background: #fff;
            border-bottom: 1px solid #EAEAEA;
            padding: 12px 16px !important;
            margin-bottom: 0 !important;
            z-index: 15;
          }
        }
      `}</style>
    </>
  )
}
