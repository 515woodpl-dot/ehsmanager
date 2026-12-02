import { useEffect, useState } from 'react'
import { T, C } from '../lib/tokens'
import { checklistProgress, checklistUid, groupChecklist, isComplete, missingFromTemplate } from '../lib/checklist'
import { LoginPanel } from './LoginPanel'
import { askConfirm } from './UI'
import { NoteEditor } from './NoteEditor'
import { KeysPanel } from './KeysPanel'
import { NoteView } from '../lib/noteFormat'

// Website build checklist for one client. Starts empty; "Start checklist"
// adds the default items, which can then be ticked, skipped, noted or removed.
export function Checklist({ items, onChange, onStart, template, toast = () => {}, contextLabel = '', startTitle = 'Website checklist', startText = 'Track the domain, hosting, email, template and launch steps for this project.' }) {
  const list = Array.isArray(items) ? items : null
  const [noteOpen, setNoteOpen] = useState(null)
  const [loginOpen, setLoginOpen] = useState(null)
  const [keysOpen, setKeysOpen] = useState(null)
  const [menuOpen, setMenuOpen] = useState(null)
  useEffect(() => {
    if (!menuOpen) return
    const close = e => { if (!e.target.closest?.('[role=menu]')) setMenuOpen(null) }
    const t = setTimeout(() => document.addEventListener('click', close), 0)
    return () => { clearTimeout(t); document.removeEventListener('click', close) }
  }, [menuOpen])
  const [newLabel, setNewLabel] = useState('')
  const [newGroup, setNewGroup] = useState('')

  const save = onChange
  const patch = (id, changes) => save(list.map(item => item.id === id ? { ...item, ...changes } : item))
  const toggle = item => patch(item.id, { done: !item.done, skip: false, doneAt: !item.done ? new Date().toISOString() : null })
  const skip = item => patch(item.id, { skip: !item.skip, done: false, doneAt: null })
  const remove = item => save(list.filter(x => x.id !== item.id))
  // A step with a saved login, keys or a note asks first: those would be lost.
  const removeAsk = async item => {
    const saved = [item.login && 'a login', item.keys?.length && `${item.keys.length} API key${item.keys.length === 1 ? '' : 's'}`, item.note && 'a note'].filter(Boolean)
    if (saved.length && !(await askConfirm(`Remove "${item.label}"? Its ${saved.join(', ')} will be deleted too.`, { confirmLabel: 'Remove', danger: true }))) return
    remove(item)
  }

  if (!list) {
    return (
      <div style={{ textAlign: 'center', padding: '26px 8px' }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>{startTitle}</div>
        <p style={{ fontSize: 13, color: C.muted, lineHeight: 1.5, margin: '0 0 16px' }}>{startText}</p>
        <button style={T.btnPrimary} onClick={onStart}>Start checklist</button>
      </div>
    )
  }

  const progress = checklistProgress(list)
  const groups = groupChecklist(list)
  const groupNames = groups.map(g => g.name)
  const missing = template ? missingFromTemplate(list, template) : []
  const addMissing = () => save([...list, ...missing.map(t => ({ id: checklistUid(), group: t.group, label: t.label, hint: t.hint || '', done: false, skip: false, note: '', doneAt: null }))])
  const addItem = () => {
    const label = newLabel.trim()
    if (!label) return
    save([...list, { id: checklistUid(), group: newGroup || groupNames[groupNames.length - 1] || 'Other', label: label.slice(0, 120), hint: '', done: false, skip: false, note: '', doneAt: null }])
    setNewLabel('')
  }

  return (
    <div className="checklist">
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
          <strong style={{ fontSize: 14 }}>{progress.done} of {progress.total} done</strong>
          <span style={{ fontSize: 12, color: C.muted }}>{progress.pct}%</span>
        </div>
        <div style={{ height: 6, background: C.surface3, borderRadius: 99, overflow: 'hidden' }} role="progressbar" aria-valuenow={progress.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Checklist progress">
          <div style={{ width: `${progress.pct}%`, height: '100%', background: progress.pct === 100 ? C.green : C.text, transition: 'width .25s' }} />
        </div>
      </div>

      {groups.map(group => {
        const groupDone = group.items.filter(isComplete).length
        return (
          <div key={group.name} style={{ marginBottom: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint, marginBottom: 6 }}>
              <span>{group.name}</span><span>{groupDone}/{group.items.length}</span>
            </div>
            {group.items.map(item => (
              <div key={item.id} className="checklist-row" style={{ display: 'flex', gap: 10, padding: '9px 0', borderBottom: `1px solid ${C.border}`, alignItems: 'flex-start' }}>
                <button type="button" role="checkbox" aria-checked={!!item.done} aria-label={`${item.label}: ${item.done ? 'done' : item.skip ? 'not needed' : 'not done'}`} onClick={() => toggle(item)}
                  style={{ width: 22, height: 22, flexShrink: 0, marginTop: 1, borderRadius: 6, border: `1.5px solid ${item.done ? C.green : C.border2}`, background: item.done ? C.green : '#fff', color: '#fff', fontSize: 14, lineHeight: '18px', padding: 0, cursor: 'pointer' }}>{item.done ? '✓' : ''}</button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 500, color: isComplete(item) ? C.muted : C.text, textDecoration: isComplete(item) ? 'line-through' : 'none' }}>
                    {item.label}{item.skip && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 500, color: C.faint, textDecoration: 'none', display: 'inline-block' }}>Not needed</span>}
                  </div>
                  {item.hint && !isComplete(item) && <div style={{ fontSize: 12, color: C.muted, marginTop: 1 }}>{item.hint}</div>}
                  {item.note && noteOpen !== item.id && (
                    <div role="button" tabIndex={0} title="Tap to edit" onClick={() => setNoteOpen(item.id)} onKeyDown={e => { if (e.key === 'Enter') setNoteOpen(item.id) }}
                      style={{ fontSize: 13, color: C.text, background: C.surface2, borderRadius: 8, padding: '7px 10px', marginTop: 6, cursor: 'text' }}>
                      <NoteView note={item.note} />
                    </div>
                  )}
                  {noteOpen === item.id && <NoteEditor initial={item.note || ''} onSave={note => { if (note !== (list.find(x => x.id === item.id)?.note || '')) patch(item.id, { note }) }} onClose={() => setNoteOpen(null)} />}
                  {item.login && loginOpen !== item.id && (item.login.service || item.login.user) && <div style={{ fontSize: 12.5, color: C.muted, marginTop: 4, wordBreak: 'break-word' }}>🔑 {[item.login.service, item.login.user].filter(Boolean).join(' · ')}{item.login.pw ? ' · 🔒' : ''}</div>}
                  {Array.isArray(item.keys) && item.keys.length > 0 && keysOpen !== item.id && <div style={{ fontSize: 12.5, color: C.muted, marginTop: 4, wordBreak: 'break-word' }}>🗝 {item.keys.length} API key{item.keys.length === 1 ? '' : 's'}: {item.keys.map(k => k.name).join(', ')}</div>}
                  {keysOpen === item.id && <KeysPanel keys={item.keys} toast={toast} context={[contextLabel, item.label].filter(Boolean).join(' · ')} onClose={() => setKeysOpen(null)} onSave={keys => patch(item.id, { keys })} />}
                  {loginOpen === item.id && <LoginPanel login={item.login} toast={toast} context={[contextLabel, item.label].filter(Boolean).join(' · ')} onClose={() => setLoginOpen(null)} onSave={login => patch(item.id, { login: login || null })} />}
                  <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center', position: 'relative' }}>
                    <button type="button" style={chip(!!item.note, noteOpen === item.id)} onClick={() => setNoteOpen(noteOpen === item.id ? null : item.id)}>📝 Note</button>
                    <button type="button" style={chip(!!item.login, loginOpen === item.id)} onClick={() => setLoginOpen(loginOpen === item.id ? null : item.id)}>🔑 Login</button>
                    <button type="button" style={chip(!!item.keys?.length, keysOpen === item.id)} onClick={() => setKeysOpen(keysOpen === item.id ? null : item.id)}>🗝 Keys{item.keys?.length ? ` ${item.keys.length}` : ''}</button>
                    <button type="button" aria-label={`More for ${item.label}`} aria-expanded={menuOpen === item.id} style={{ ...chip(false, menuOpen === item.id), marginLeft: 'auto', padding: '3px 10px', letterSpacing: 1 }} onClick={() => setMenuOpen(menuOpen === item.id ? null : item.id)}>⋯</button>
                    {menuOpen === item.id && (
                      <div role="menu" style={{ position: 'absolute', right: 0, top: 'calc(100% + 4px)', zIndex: 5, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', padding: 4, minWidth: 150 }}>
                        <button type="button" role="menuitem" style={menuItem} onClick={() => { setMenuOpen(null); skip(item) }}>{item.skip ? 'Mark as needed' : 'Not needed'}</button>
                        <button type="button" role="menuitem" style={{ ...menuItem, color: C.red }} onClick={() => { setMenuOpen(null); removeAsk(item) }}>Remove step</button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      })}

      {missing.length > 0 && (
        <div style={{ background: C.surface2, borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 13 }}>
          <div style={{ marginBottom: 8 }}>{missing.length} new step{missing.length === 1 ? '' : 's'} in the template: {missing.slice(0, 3).map(m => m.label).join(', ')}{missing.length > 3 ? '…' : ''}</div>
          <button type="button" style={T.btn} onClick={addMissing}>Add {missing.length === 1 ? 'it' : 'them'} to this checklist</button>
        </div>
      )}

      <div style={{ marginTop: 6 }}>
        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint, marginBottom: 6 }}>Add your own item</div>
        <input style={{ ...T.formInput, fontSize: 16 }} placeholder="For example: Stripe set up" maxLength={120} value={newLabel} onChange={e => setNewLabel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addItem() }} />
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <select aria-label="Section" style={{ ...T.formInput, flex: 1, fontSize: 16 }} value={newGroup || groupNames[groupNames.length - 1] || ''} onChange={e => setNewGroup(e.target.value)}>
            {groupNames.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
          <button type="button" style={T.btn} onClick={addItem} disabled={!newLabel.trim()}>Add</button>
        </div>
      </div>
    </div>
  )
}

// Small pill buttons under each step; filled when something is saved there.
const chip = (has, open) => ({ border: `1px solid ${open ? C.text : has ? C.border2 : C.border}`, background: open ? C.text : has ? C.surface2 : '#fff', color: open ? '#fff' : has ? C.text : C.muted, borderRadius: 99, padding: '3px 9px', fontSize: 12, lineHeight: 1.4, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap', fontWeight: has ? 500 : 400 })
const menuItem = { display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '8px 10px', fontSize: 13.5, borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', color: C.text }
