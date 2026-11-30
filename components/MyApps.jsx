import { useState } from 'react'
import { T, C } from '../lib/tokens'
import { askConfirm } from './UI'
import { Checklist } from './Checklist'
import { APP_KINDS, checklistProgress, checklistUid, newAppChecklist, templateItems } from '../lib/checklist'

// Personal launch checklists for your own products (Omnia = SaaS, PiBase = BaaS).
// Not tied to a client. Stored in studio_settings.checklists.
const SUGGESTED = [{ name: 'Omnia', kind: 'saas' }, { name: 'PiBase', kind: 'baas' }]

export default function MyApps({ data, setData, toast }) {
  const apps = Array.isArray(data.checklists) ? data.checklists : []
  const [openId, setOpenId] = useState(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState('saas')
  const open = apps.find(a => a.id === openId)

  const setApps = next => setData(d => ({ ...d, checklists: next }))
  const createApp = (appName, appKind) => {
    const clean = appName.trim().slice(0, 60)
    if (!clean) { toast('Give the app a name'); return }
    if (apps.some(a => a.name.toLowerCase() === clean.toLowerCase())) { toast(`${clean} is already in the list`); return }
    const app = { id: checklistUid(), name: clean, kind: appKind, createdAt: new Date().toISOString(), items: newAppChecklist(appKind) }
    setApps([...apps, app]); setOpenId(app.id); setName('')
    toast(`${clean} checklist started`)
  }
  const updateItems = (id, items) => setApps(apps.map(a => a.id === id ? { ...a, items } : a))
  const removeApp = async app => {
    if (!(await askConfirm(`Delete the ${app.name} checklist? All ticks and notes are lost. This cannot be undone.`, { confirmLabel: 'Delete', danger: true }))) return
    setApps(apps.filter(a => a.id !== app.id)); setOpenId(null); toast(`${app.name} checklist deleted`)
  }

  const heading = (title, sub, right) => (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 22, flexWrap: 'wrap' }}>
      <div><div style={T.pageTitle}>{title}</div><div style={T.pageSub}>{sub}</div></div>{right}
    </div>
  )

  if (!data.checklistsReady) {
    return <div>{heading('My apps', 'Launch checklists for your own products')}
      <div className="fin-note">This page needs a one-time database update (<code>pibase-migration-009-app-checklists.sql</code>). Ask for it to be applied, then reload.</div></div>
  }

  if (open) {
    const progress = checklistProgress(open.items)
    return (
      <div style={{ maxWidth: 640 }}>
        <button type="button" style={{ ...T.btnGhost, padding: '0 0 10px', color: C.muted }} onClick={() => setOpenId(null)}>← All apps</button>
        {heading(open.name, `${(APP_KINDS[open.kind] || APP_KINDS.other).label} · ${progress.done} of ${progress.total} done`,
          <button type="button" style={{ ...T.btn, color: C.red, borderColor: C.red }} onClick={() => removeApp(open)}>Delete</button>)}
        <div style={{ ...T.card, padding: '20px 22px' }}>
          <Checklist items={open.items} template={templateItems(open.kind)} toast={toast} contextLabel={open.name} onChange={items => updateItems(open.id, items)} />
        </div>
      </div>
    )
  }

  const suggestions = SUGGESTED.filter(s => !apps.some(a => a.name.toLowerCase() === s.name.toLowerCase()))
  return (
    <div style={{ maxWidth: 760 }}>
      {heading('My apps', 'Launch checklists for your own products: domain, hosting, email, billing, template and more')}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
        {apps.map(app => {
          const progress = checklistProgress(app.items)
          return (
            <button key={app.id} type="button" onClick={() => setOpenId(app.id)} style={{ ...T.card, textAlign: 'left', cursor: 'pointer', font: 'inherit', padding: '18px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <strong style={{ fontSize: 17 }}>{app.name}</strong>
                <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', color: C.muted }}>{(APP_KINDS[app.kind] || APP_KINDS.other).label}</span>
              </div>
              <div style={{ fontSize: 13, color: C.muted, margin: '6px 0 10px' }}>{progress.done} of {progress.total} done</div>
              <div style={{ height: 6, background: C.surface3, borderRadius: 99, overflow: 'hidden' }}><div style={{ width: `${progress.pct}%`, height: '100%', background: progress.pct === 100 ? C.green : C.text }} /></div>
            </button>
          )
        })}
        {suggestions.map(s => (
          <button key={s.name} type="button" onClick={() => createApp(s.name, s.kind)} style={{ border: `1.5px dashed ${C.border2}`, borderRadius: 12, background: 'transparent', padding: '18px 20px', textAlign: 'left', cursor: 'pointer', font: 'inherit', color: C.text }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <strong style={{ fontSize: 17 }}>{s.name}</strong>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', color: C.muted }}>{APP_KINDS[s.kind].label}</span>
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>Start checklist</div>
          </button>
        ))}
      </div>

      <div style={{ ...T.card, marginTop: 22, padding: '18px 20px' }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>Add another app</div>
        <div style={{ fontSize: 12, color: C.muted, marginBottom: 10 }}>SaaS = subscription software · BaaS = backend platform for developers</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input aria-label="App name" style={{ ...T.formInput, flex: '2 1 160px', fontSize: 16 }} placeholder="App name" maxLength={60} value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') createApp(name, kind) }} />
          <select aria-label="Type of app" style={{ ...T.formInput, flex: '1 1 120px', fontSize: 16 }} value={kind} onChange={e => setKind(e.target.value)}>
            <option value="saas">SaaS</option>
            <option value="baas">BaaS</option>
            <option value="other">Other app</option>
          </select>
          <button type="button" style={T.btnPrimary} onClick={() => createApp(name, kind)} disabled={!name.trim()}>Add</button>
        </div>
      </div>
    </div>
  )
}
