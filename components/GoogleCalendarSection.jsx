import { useEffect, useState } from 'react'
import { T, C } from '../lib/tokens'
import { authedJson } from '../lib/authedFetch'

// Settings → Google Calendar: meetings go into Google Calendar, and the booking
// page hides times when the studio is busy there. Uses the studio's own Google
// Cloud OAuth client (one-time setup, steps below).
export function GoogleCalendarSection({ Section, toast }) {
  const [state, setState] = useState(null)
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [busy, setBusy] = useState('')
  const [showSetup, setShowSetup] = useState(false)

  const call = async (action, extra = {}) => {
    setBusy(action)
    try {
      const body = await authedJson('/api/google', { action, ...extra })
      if (body.google) {
        setState(body)
        setClientId((c) => c || body.google.clientId || '')
      }
      return body
    } catch (e) {
      toast(e.message)
    } finally {
      setBusy('')
    }
  }
  useEffect(() => {
    call('status')
    // Back from Google's sign-in page.
    const params = new URLSearchParams(window.location.search)
    if (params.get('google') === 'connected') toast('Google Calendar connected. Your meetings are being added now.')
    if (params.get('google') === 'error') toast(`Google Calendar: ${params.get('reason') || 'could not connect'}`)
    if (params.get('google')) {
      params.delete('google')
      params.delete('reason')
      window.history.replaceState(null, '', `${window.location.pathname}?${params}`)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!state)
    return (
      <Section title="Google Calendar" subtitle="Loading…">
        <div />
      </Section>
    )
  const g = state.google
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      toast('Copied')
    } catch {
      toast(text)
    }
  }
  const when = (iso) =>
    iso
      ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
      : ''
  const toggle = (field, text, hint) => (
    <label
      style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, padding: '6px 0', cursor: 'pointer' }}
    >
      <input
        type="checkbox"
        checked={g[field]}
        disabled={!!busy}
        onChange={(e) =>
          call('options', {
            sync: field === 'sync' ? e.target.checked : g.sync,
            blockBusy: field === 'blockBusy' ? e.target.checked : g.blockBusy,
            calendarId: g.calendarId,
          })
        }
        style={{ marginTop: 3, width: 16, height: 16 }}
      />
      <span>
        {text}
        <span style={{ display: 'block', fontSize: 12.5, color: C.muted }}>{hint}</span>
      </span>
    </label>
  )
  const steps = (
    <ol style={{ fontSize: 13.5, lineHeight: 1.65, paddingLeft: 20, margin: '8px 0 0', color: C.text }}>
      <li>
        Open{' '}
        <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">
          console.cloud.google.com
        </a>{' '}
        with the Google account whose calendar you use, and create a project (any name, e.g. “Studio calendar”).
      </li>
      <li>
        Turn on the calendar:{' '}
        <a
          href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com"
          target="_blank"
          rel="noreferrer"
        >
          Google Calendar API
        </a>{' '}
        → <b>Enable</b>.
      </li>
      <li>
        Open{' '}
        <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noreferrer">
          Google Auth Platform
        </a>{' '}
        → <b>Get started</b>: app name (your studio), your email, audience <b>External</b>, your email again, agree,{' '}
        <b>Create</b>.
      </li>
      <li>
        In <b>Audience</b>, click <b>Publish app</b> → Confirm. (Left in “Testing”, Google disconnects you every 7 days.
        No review is needed for your own account.)
      </li>
      <li>
        In <b>Clients</b> → <b>Create client</b> → type <b>Web application</b>. Under <b>Authorized redirect URIs</b>{' '}
        add exactly:
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '6px 0', flexWrap: 'wrap' }}>
          <code
            style={{
              background: C.surface2,
              padding: '4px 8px',
              borderRadius: 6,
              fontSize: 12.5,
              wordBreak: 'break-all',
            }}
          >
            {state.redirectUri}
          </code>
          <button type="button" style={T.btnSm} onClick={() => copy(state.redirectUri)}>
            Copy
          </button>
        </div>
        then <b>Create</b>.
      </li>
      <li>
        Copy the <b>Client ID</b> and <b>Client secret</b> into the boxes below and save, then click{' '}
        <b>Connect Google Calendar</b>. Google will say the app isn't verified: click <b>Advanced</b> → <b>Go to …</b>{' '}
        (it's your own app), and allow access.
      </li>
    </ol>
  )

  return (
    <Section
      title="Google Calendar"
      subtitle="Your meetings appear in your Google Calendar automatically, and your booking page hides times when you're busy in Google."
      status={!!g.connected}
    >
      {g.connected ? (
        <div>
          <div style={{ fontSize: 14, marginBottom: 8 }}>
            Connected to <strong>{g.email || 'your Google account'}</strong>
            {g.calendarId && g.calendarId !== 'primary' ? ` · calendar ${g.calendarId}` : ' · main calendar'}
          </div>
          {toggle(
            'sync',
            'Add my meetings to Google Calendar',
            'New, changed and cancelled meetings (from the app and the booking page) are updated there within a minute.',
          )}
          {toggle(
            'blockBusy',
            "Hide booking times when I'm busy in Google",
            'The public booking page leaves out any time that is busy in your Google Calendar.',
          )}
          <div style={{ fontSize: 12.5, color: g.lastError ? C.red : C.muted, margin: '8px 0 12px' }}>
            {g.lastError
              ? `Last problem: ${g.lastError}`
              : g.lastSyncAt
                ? `Last change sent ${when(g.lastSyncAt)}`
                : 'Nothing sent yet.'}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              style={T.btn}
              disabled={!!busy}
              onClick={async () => {
                const r = await call('sync')
                if (r?.result)
                  toast(
                    `Synced: ${r.result.created || 0} added, ${r.result.updated || 0} updated, ${r.result.removed || 0} removed`,
                  )
              }}
            >
              {busy === 'sync' ? 'Syncing…' : 'Sync now'}
            </button>
            <button
              style={{ ...T.btn, color: C.red, borderColor: C.red }}
              disabled={!!busy}
              onClick={async () => {
                if (confirm('Disconnect Google Calendar? Events already added stay in Google.')) {
                  await call('disconnect')
                  toast('Google Calendar disconnected')
                }
              }}
            >
              Disconnect
            </button>
          </div>
        </div>
      ) : (
        <div>
          {g.lastError && (
            <div className="fin-note" style={{ marginBottom: 12 }}>
              {g.lastError}
            </div>
          )}
          <button type="button" style={{ ...T.btnSm, marginBottom: 10 }} onClick={() => setShowSetup((v) => !v)}>
            {showSetup || !g.clientId ? 'One-time setup (about 5 minutes)' : 'Show setup steps'}
          </button>
          {(showSetup || !g.clientId) && steps}
          <div style={{ display: 'grid', gap: 10, marginTop: 14, maxWidth: 560 }}>
            <div>
              <label style={T.formLabel}>Client ID</label>
              <input
                style={{ ...T.formInput, fontSize: 16 }}
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="1234…apps.googleusercontent.com"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <div>
              <label style={T.formLabel}>
                Client secret{' '}
                {state.hasSecret && (
                  <span style={{ textTransform: 'none', letterSpacing: 0, color: C.green }}>· saved</span>
                )}
              </label>
              <input
                style={{ ...T.formInput, fontSize: 16 }}
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder={state.hasSecret ? 'Saved. Paste to replace it' : 'GOCSPX-…'}
                autoComplete="new-password"
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            <button
              style={T.btn}
              disabled={!!busy || !clientId.trim() || (!clientSecret.trim() && !state.hasSecret)}
              onClick={async () => {
                const r = await call('credentials', { clientId: clientId.trim(), clientSecret: clientSecret.trim() })
                if (r) {
                  setClientSecret('')
                  toast('Google keys saved')
                }
              }}
            >
              {busy === 'credentials' ? 'Saving…' : 'Save keys'}
            </button>
            <button
              style={T.btnPrimary}
              disabled={!!busy || !g.clientId || !state.hasSecret}
              onClick={async () => {
                const r = await call('connect')
                if (r?.url) window.location.href = r.url
              }}
            >
              {busy === 'connect' ? 'Opening Google…' : 'Connect Google Calendar'}
            </button>
          </div>
        </div>
      )}
    </Section>
  )
}
