import { useState, useEffect, useMemo, useRef } from 'react'
import Head from 'next/head'
import { T, C } from '../lib/tokens'
import { reloadApp } from '../lib/pwa'
import { SessionGuard, signOutNow } from '../components/SessionGuard'
import { PasskeyStepUp } from '../components/PasskeyStepUp'
import { listFactors, sessionAAL, verifiedPasskeys } from '../lib/mfa'
import { versionLabel } from '../lib/version'
import { seed } from '../lib/data'
import { pibase } from '../lib/pibase'
import { loadUserData, syncCollections } from '../lib/db'
import { assignInvoiceNumbers, hasInvoiceNumber, invoiceLabel } from '../lib/invoices'
import { Toast, askConfirm } from '../components/UI'
import Projects, { CardModalExport as CardModal } from '../components/Projects'
import Clients from '../components/Clients'
import Contacts from '../components/Contacts'
import ContactFormSettings from '../components/ContactForm'
import Proposals from '../components/Proposals'
import Finances from '../components/Finances'
import MyApps from '../components/MyApps'
import Settings from '../components/Settings'
import { Dashboard, Analytics, Calendar, Invoices, Contracts, Inbox } from '../components/Pages'
import { SessionTypes, Sessions, Discounts } from '../components/BookingAdmin'

const todayLabel = () => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
const VIEW_STORAGE_KEY = 'ehs-studio-active-view'
const VALID_VIEWS = new Set(['dashboard', 'analytics', 'finances', 'projects', 'clients', 'contacts', 'sessiontypes', 'sessions', 'calendar', 'discounts', 'invoices', 'contracts', 'proposals', 'myapps', 'inbox', 'contactform', 'settings'])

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
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  const results = useMemo(() => {
    if (!q.trim()) return []
    const lo = q.toLowerCase(); const r = []
    data.clients.filter(c => !c.archived).forEach(c => { if (c.name.toLowerCase().includes(lo) || (c.email || '').toLowerCase().includes(lo)) r.push({ cat: 'Client', label: c.name, sub: `${c.type} · ${c.email || ''}`, view: 'clients' }) })
    data.invoices.forEach(i => { if (i.client.toLowerCase().includes(lo) || (i.number || '').toLowerCase().includes(lo)) r.push({ cat: 'Invoice', label: `${invoiceLabel(i)} · ${i.client}`, sub: '$' + i.amount.toLocaleString(), view: 'invoices' }) })
    data.bookings.forEach(b => { if (b.client.toLowerCase().includes(lo)) r.push({ cat: 'Booking', label: b.client, sub: b.date + ' · ' + b.location, view: 'calendar' }) })
    return r.slice(0, 7)
  }, [q, data])
  return (
    <div style={{ flex: 1, position: 'relative' }} ref={ref}>
      <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: C.faint, fontSize: 14, pointerEvents: 'none' }}>⌕</span>
      <input
        style={{ ...T.formInput, paddingLeft: 32, paddingRight: q ? 32 : 12, background: C.surface2, fontSize: 13.5 }}
        placeholder="Search clients, invoices, bookings..."
        value={q} onChange={e => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
      />
      {q && (
        <button onClick={() => { setQ(''); setOpen(false) }}
          style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: C.faint, fontSize: 16, lineHeight: 1 }}>×</button>
      )}
      {open && results.length > 0 && (
        <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, boxShadow: '0 12px 40px rgba(0,0,0,0.1)', zIndex: 50, overflow: 'hidden' }}>
          {results.map((r, i) => (
            <div key={i} onClick={() => { setView(r.view); setOpen(false); setQ('') }}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 16px', borderBottom: i < results.length - 1 ? `1px solid ${C.border}` : 'none', cursor: 'pointer' }}
              onMouseEnter={e => e.currentTarget.style.background = C.surface2}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: C.faint, fontWeight: 600, marginBottom: 1 }}>{r.cat}</div>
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

// ── Sidebar ───────────────────────────────────────────────────────
function Sidebar({ active, setActive, unread, open, onClose, user, onSignOut }) {
  const nav1 = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'finances', label: 'Finances' },
    { id: 'projects', label: 'Projects' },
    { id: 'clients', label: 'Clients' },
    { id: 'contacts', label: 'Contacts' },
  ]
  const nav2 = [
    { id: 'proposals', label: 'Proposals' },
    { id: 'sessiontypes', label: 'Services' },
    { id: 'sessions', label: 'Meetings' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'discounts', label: 'Discounts' },
    { id: 'invoices', label: 'Invoices' },
    { id: 'contracts', label: 'Contracts' },
    { id: 'myapps', label: 'My apps' },
    { id: 'inbox', label: 'Inbox', badge: unread },
    { id: 'contactform', label: 'Contact Form' },
    { id: 'settings', label: 'Settings' },
  ]

  const handleNav = (id) => { setActive(id); onClose() }

  return (
    <>
      {/* Mobile backdrop */}
      <div onClick={onClose} className={`mobile-backdrop${open ? ' mobile-backdrop-open' : ''}`} />
      <div style={{
        width: 220,
        background: C.surface,
        borderRight: `1px solid ${C.border}`,
        display: 'flex',
        flexDirection: 'column',
        position: 'fixed',
        top: 0, left: 0, bottom: 0,
        zIndex: 30,
        transition: 'transform 0.25s ease',
      }}
        className={`sidebar-nav${open ? ' sidebar-open' : ''}`}
      >
        {/* Logo */}
        <div style={{ padding: '24px 22px 18px', borderBottom: `1px solid ${C.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontFamily: "'DM Serif Display', Georgia, serif", fontSize: 17, color: C.text, letterSpacing: '-0.2px', lineHeight: 1.2, display: 'flex', alignItems: 'center', gap: 8 }}><img src="/515-logo.png" alt="" style={{ height: 26, width: 'auto' }} />515Studio</div>
            <div style={{ fontFamily: "'DM Serif Display', Georgia, serif", fontSize: 17, color: C.text, letterSpacing: '-0.2px' }}>Manager</div>
            <div style={{ fontSize: 10, color: C.faint, marginTop: 3, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Leads &amp; Clients</div>
          </div>
          {/* Mobile close button */}
          <button onClick={onClose} className="mobile-close-btn" style={{ display: 'none', background: 'none', border: 'none', fontSize: 20, color: C.muted, cursor: 'pointer', padding: 4 }}>×</button>
        </div>

        <div style={{ flex: 1, padding: '8px 0', overflowY: 'auto' }}>
          <div style={T.navSection}>Overview</div>
          {nav1.map(n => (
            <div key={n.id} style={T.navItem(active === n.id)} onClick={() => handleNav(n.id)}
              onMouseEnter={e => { if (active !== n.id) e.currentTarget.style.background = C.surface2 }}
              onMouseLeave={e => { if (active !== n.id) e.currentTarget.style.background = 'transparent' }}>
              {n.label}
            </div>
          ))}
          <div style={T.navSection}>Workflow</div>
          {nav2.map(n => (
            <div key={n.id} style={T.navItem(active === n.id)} onClick={() => handleNav(n.id)}
              onMouseEnter={e => { if (active !== n.id) e.currentTarget.style.background = C.surface2 }}
              onMouseLeave={e => { if (active !== n.id) e.currentTarget.style.background = 'transparent' }}>
              <span style={{ flex: 1 }}>{n.label}</span>
              {n.badge > 0 && <span style={T.navBadge}>{n.badge}</span>}
            </div>
          ))}
        </div>

        <div style={{ padding: '14px 16px', borderTop: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 6px', borderRadius: 8 }}>
            <div style={{ width: 30, height: 30, borderRadius: '50%', background: C.text, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 500, flexShrink: 0 }}>
              {user ? user.email.slice(0,2).toUpperCase() : '515'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 500, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user ? user.email : '515Studio'}</div>
              <button onClick={onSignOut} style={{ background: 'none', border: 'none', padding: 0, fontSize: 11, color: C.faint, cursor: 'pointer', fontFamily: 'inherit' }}>Sign out</button>
            </div>
          </div>
          <div title="App version · build · date" style={{ fontSize: 11, color: C.faint, padding: '2px 6px 0', letterSpacing: '0.02em' }}>{versionLabel()}</div>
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
          .mobile-close-btn { display: block !important; }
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
  const [stepUp, setStepUp] = useState(null) // passkeys to confirm before the studio opens
  const [retryTick, setRetryTick] = useState(0)
  const toast = msg => setToastMsg(msg)

  useEffect(() => {
    setView(getInitialView())
    setLocalReady(true)
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.body.style.overflow = sidebarOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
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
    if (!pibase) { setDbReady(false); setLoadError('PIBASE is not configured. Set NEXT_PUBLIC_PIBASE_URL and NEXT_PUBLIC_PIBASE_ANON_KEY.'); return }

    let loadGeneration = 0

    const loadSession = async session => {
      const generation = ++loadGeneration
      if (!session) { setUser(null); setStepUp(null); setDbReady(false); setData(seed); setAuthChecked(true); return }
      setUser(session.user)
      // Passkey step: with a passkey set up, nothing loads until this session has
      // used it (PiBase then marks the session aal2 on the server).
      try {
        const passkeys = verifiedPasskeys(await listFactors(session.access_token))
        if (generation !== loadGeneration) return
        if (passkeys.length && sessionAAL(session.access_token) !== 'aal2') { setStepUp(passkeys); setDbReady(false); setAuthChecked(true); return }
      } catch (error) {
        if (generation !== loadGeneration) return
        setLoadError(`Could not check your passkey: ${error.message}`)
        setDbReady(false); setAuthChecked(true)
        return
      }
      try {
        const dbData = await loadUserData(session.user.id)
        if (generation !== loadGeneration) return
        setData(dbData)
        setLoadError('')
        setDbReady(true)
        setStepUp(null) // keep "Opening your studio…" until the data is in
      } catch (error) {
        if (generation !== loadGeneration) return
        console.error('[db] initial load', error)
        setStepUp(null)
        setLoadError(error.message)
        setDbReady(false)
      }
      setAuthChecked(true)
    }

    pibase.auth.getSession().then(({ data: { session } }) => loadSession(session))

    const { data: { subscription } } = pibase.auth.onAuthStateChange((event, session) => {
      // The auth client holds a lock during this callback. Database queries
      // must run after it returns, or session lookup can deadlock.
      if (event === 'SIGNED_IN' && session) setTimeout(() => loadSession(session), 0)
      if (event === 'SIGNED_OUT') setTimeout(() => loadSession(null), 0)
    })
    return () => { ++loadGeneration; subscription.unsubscribe() }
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
      syncPromiseRef.current = syncPromiseRef.current.then(async () => {
        if (syncUserRef.current !== user.id || !snapshotRef.current) return
        await syncCollections(user.id, snapshotRef.current, data)
        snapshotRef.current = data
        if (JSON.stringify(latestDataRef.current) === JSON.stringify(data)) setSaveStatus('saved')
      }).catch(error => {
        console.error('[sync]', error)
        if (syncUserRef.current !== user.id) return
        setSaveStatus('retrying')
        clearTimeout(retryTimerRef.current)
        retryTimerRef.current = setTimeout(() => setRetryTick(tick => tick + 1), 3000)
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
        const { data: row, error } = await pibase.from('data_versions').select('version').eq('user_id', user.id).maybeSingle()
        return error ? undefined : (row?.version ?? 0)
      } catch { return undefined }
    }
    const refresh = async ({ minGap = 15000 } = {}) => {
      if (document.visibilityState !== 'visible' || refreshing || Date.now() - lastRefresh < minGap) return
      const idle = () => snapshotRef.current && JSON.stringify(snapshotRef.current) === JSON.stringify(latestDataRef.current)
      if (!idle()) return
      refreshing = true; lastRefresh = Date.now()
      try {
        const version = await currentVersion()
        if (version !== undefined && version === lastVersion) return // nothing changed
        const fresh = await loadUserData(user.id)
        if (!idle() || syncUserRef.current !== user.id) return
        snapshotRef.current = fresh
        setData(fresh)
        lastVersion = version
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
    return () => { clearInterval(timer); window.removeEventListener('focus', onWake); document.removeEventListener('visibilitychange', onWake) }
  }, [dbReady, user?.id])

  // Notifications tapped while the app is open switch to their page.
  useEffect(() => {
    const go = event => setActiveView(event.detail)
    window.addEventListener('ehs:navigate', go)
    return () => window.removeEventListener('ehs:navigate', go)
  }, [])

  // Unread conversations as a badge on the installed app's icon.
  const unreadCount = dbReady ? data.messages.filter(m => m.unread).length : 0
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('setAppBadge' in navigator)) return
    ;(unreadCount ? navigator.setAppBadge(unreadCount) : navigator.clearAppBadge()).catch(() => {})
  }, [unreadCount])

  // Older invoices were stored with only a UUID (or "INV-001"). Give each a
  // "#1xxx" number once after loading; the sync engine above persists it.
  useEffect(() => {
    if (!dbReady || data.invoices.every(hasInvoiceNumber)) return
    setData(d => ({ ...d, invoices: assignInvoiceNumbers(d.invoices) }))
  }, [dbReady, data.invoices])

  useEffect(() => {
    if (!pibase) return
    const warnOnExit = event => {
      if (!dbReady || !snapshotRef.current || JSON.stringify(snapshotRef.current) === JSON.stringify(latestDataRef.current)) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnOnExit)
    return () => window.removeEventListener('beforeunload', warnOnExit)
  }, [dbReady])

  const handleSignOut = async () => {
    if (saveStatus !== 'saved' && !window.confirm('Changes are still saving. Sign out anyway?')) return
    if (pibase) await signOutNow()
  }

  if (stepUp) {
    return <main style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: C.bg }}>
      {stepUp === 'opening'
        ? <div style={{ fontSize: 15, color: C.muted }}>Opening your studio…</div>
        : <PasskeyStepUp passkeys={stepUp} cancelLabel="Sign out" onCancel={() => signOutNow()} onDone={() => setStepUp('opening')} />}
    </main>
  }

  if (!dbReady) {
    return <main style={{ maxWidth: 520, margin: '12vh auto', padding: 24, fontFamily: 'sans-serif' }}>
      <h1>515Studio Manager</h1>
      <p>{typeof navigator !== 'undefined' && !navigator.onLine ? 'You\'re offline. Connect to the internet to load your studio.' : loadError || (authChecked ? 'Sign in to access your studio data.' : 'Loading studio data...')}</p>
      {authChecked && <a href="/login">Go to sign in</a>}
    </main>
  }

  const props = { data, setData, toast, setView: setActiveView }
  const unread = data.messages.filter(m => m.unread).length

  const pageTitles = {
    dashboard: ['Dashboard', todayLabel()],
    analytics: ['Analytics', 'Business overview'],
  }

  const views = {
    dashboard: <Dashboard {...props} openClientCard={c => setCalendarCardModal(c)} />,
    analytics: <Analytics {...props} />,
    finances: <Finances {...props} />,
    projects: <Projects {...props} />,
    clients: <Clients {...props} sessionTypes={data.sessionTypes} />,
    contacts: <Contacts {...props} />,
    sessiontypes: <SessionTypes {...props} />,
    sessions: <Sessions {...props} />,
    calendar: <Calendar {...props} openClientCard={c => setCalendarCardModal(c)} />,
    discounts: <Discounts {...props} />,
    invoices: <Invoices {...props} />,
    contracts: <Contracts {...props} />,
    inbox: <Inbox {...props} openClientCard={c => setCalendarCardModal(c)} />,
    contactform: <ContactFormSettings {...props} />,
    proposals: <Proposals {...props} />,
    myapps: <MyApps {...props} />,
    settings: <Settings {...props} />,
  }

  return (
    <>
      <Head>
        <title>515Studio Manager</title>
      </Head>

      <div style={{ display: 'flex', minHeight: '100vh', background: C.bg }}>
        <Sidebar active={view} setActive={setActiveView} unread={unread} open={sidebarOpen} onClose={() => setSidebarOpen(false)} user={user} onSignOut={handleSignOut} />

        <div className="layout-main" style={{ marginLeft: 220, flex: 1, padding: '36px 44px', minHeight: '100vh' }}>
          {/* Topbar */}
          <div className="topbar-wrap" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
            {/* Hamburger — mobile only */}
            <button
              className="hamburger-btn"
              onClick={() => setSidebarOpen(true)}
              style={{ display: 'none', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 6px', fontSize: 20, color: C.text, lineHeight: 1, flexShrink: 0 }}
            >
              ☰
            </button>
            <GlobalSearch data={data} setView={setActiveView} />
            <button type="button" className="reload-btn" title="Reload to get the latest version" aria-label="Reload app" disabled={reloading}
              onClick={async () => {
                if (pibase && saveStatus !== 'saved' && !(await askConfirm('Your latest changes are still saving. Reload anyway?', { confirmLabel: 'Reload anyway' }))) return
                setReloading(true); reloadApp()
              }}
              style={{ flexShrink: 0, width: 34, height: 34, borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.muted, fontSize: 17, lineHeight: 1, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
              <span aria-hidden="true" style={{ display: 'inline-block', animation: reloading ? 'reload-spin .8s linear infinite' : 'none' }}>↻</span>
            </button>
            {pibase && <span role="status" style={{ fontSize: 12, color: saveStatus === 'retrying' ? '#991F1F' : C.muted, whiteSpace: 'nowrap' }}>
              {saveStatus === 'saved' ? 'Saved' : saveStatus === 'retrying' ? 'Save failed · retrying' : 'Saving…'}
            </span>}
          </div>

          {/* Page title */}
          {pageTitles[view] && (
            <div className="page-header-wrap" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 28 }}>
              <div>
                <div className="page-title-text" style={T.pageTitle}>{pageTitles[view][0]}</div>
                <div style={T.pageSub}>{pageTitles[view][1]}</div>
              </div>
            </div>
          )}

          {views[view] || views.dashboard}
        </div>

        {toastMsg && <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />}
        {pibase && <SessionGuard user={user} saveStatus={saveStatus} />}
        {calendarCardModal && <CardModal client={calendarCardModal} stages={data.stages || []} sessionTypes={data.sessionTypes || []} data={data} setData={setData} onClose={() => setCalendarCardModal(null)} toast={toast} />}
      </div>

      <style>{`
        @media (max-width: 768px) {
          .hamburger-btn { display: block !important; }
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
