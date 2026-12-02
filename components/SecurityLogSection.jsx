import { useEffect, useState } from 'react'
import { T, C } from '../lib/tokens'
import { authedJson } from '../lib/authedFetch'

const LABELS = {
  handover_exported: 'Client handover exported (with passwords)', handover_blocked: 'Client handover refused (no passkey)',
  password_revealed: 'Saved password or API key shown or copied', password_reveal_blocked: 'Saved password or API key refused (no passkey)',
  file_opened: 'Client file opened', file_deleted: 'Client file deleted', file_access_blocked: 'Client file refused (no passkey)',
  files_deleted_with_project: 'Files deleted with a project', password_check_failed: 'Wrong account password entered',
  passkey_signin: 'Passkey used to sign in', passkey_added: 'Passkey added', passkey_removed: 'Passkey removed',
  signed_out_idle: 'Signed out after 5 minutes idle',
  passkey_only_data_on: 'Studio data switched to passkey-only', passkey_only_data_off: 'Passkey-only data switched off',
}
const when = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const describe = d => [d?.client, d?.file, d?.item, d?.name, d?.count ? `${d.count} files` : '', d?.passwords ? `${d.passwords} passwords` : ''].filter(Boolean).join(' · ')
const device = ua => !ua ? '' : /iphone|ipad/i.test(ua) ? 'iPhone/iPad' : /android/i.test(ua) ? 'Android' : /mac os/i.test(ua) ? 'Mac' : /windows/i.test(ua) ? 'Windows' : 'Browser'

// Settings card: the newest security events and sign-ins, newest first.
export function SecurityLogSection({ Section }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    authedJson('/api/security-log', { action: 'list' }).then(({ events, signIns }) => {
      const merged = [
        ...events.map(e => ({ at: e.created_at, label: LABELS[e.action] || e.action, detail: describe(e.detail), where: [device(e.user_agent), e.ip].filter(Boolean).join(' · '), bad: /blocked|failed/.test(e.action) })),
        ...signIns.map(s => ({ at: s.created_at, label: s.success ? 'Signed in with password' : 'Sign-in failed', detail: s.success ? '' : String(s.reason || '').replace(/_/g, ' '), where: s.client_ip || '', bad: !s.success })),
      ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 80)
      setRows(merged)
    }).catch(e => setError(e.message))
  }, [])
  return (
    <Section title="Security log" subtitle="Sign-ins, passkey use, saved passwords shown and client files opened or deleted. Entries can't be edited or deleted.">
      {error && <div className="fin-note">{error}</div>}
      {!error && rows === null && <div style={{ fontSize: 13, color: C.muted }}>Loading…</div>}
      {rows && rows.length === 0 && <div style={{ fontSize: 13, color: C.muted }}>Nothing yet.</div>}
      {rows && rows.length > 0 && (
        <div style={{ maxHeight: 420, overflowY: 'auto', border: `1px solid ${C.border}`, borderRadius: 10 }}>
          {rows.map((r, i) => (
            <div key={i} style={{ padding: '9px 12px', borderTop: i ? `1px solid ${C.border}` : 'none', fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontWeight: 500, color: r.bad ? C.red : C.text }}>{r.label}</span>
                <span style={{ color: C.faint, whiteSpace: 'nowrap', fontSize: 12 }}>{when(r.at)}</span>
              </div>
              {(r.detail || r.where) && <div style={{ color: C.muted, fontSize: 12, marginTop: 2, wordBreak: 'break-word' }}>{[r.detail, r.where].filter(Boolean).join(' — ')}</div>}
            </div>
          ))}
        </div>
      )}
      <div style={{ ...T.pageSub, fontSize: 12, marginTop: 8 }}>Times are shown in this device's time zone.</div>
    </Section>
  )
}
