import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { T, C } from '../lib/tokens'
import { pibase } from '../lib/pibase'
import { Modal, SearchBar, askConfirm } from './UI'
import {
  CONTACT_TYPES,
  contactRow,
  contactsToCsv,
  displayName,
  emailKey,
  formatPhone,
  fullName,
  initials,
  parseContactsCsv,
  planImport,
} from '../lib/contacts'

// Contacts: everyone the studio deals with (clients, leads, others). Separate
// from projects; every project's person is added here automatically (database
// trigger, migration 018). Import/Export use Pixieset's CSV columns.
const PAGE = 60
const uid = () => crypto.randomUUID()
const day = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''
const TYPE_STYLE = {
  client: { bg: '#EAF4EE', fg: '#1A6B3C' },
  lead: { bg: '#EAF0FB', fg: '#2D5DA8' },
  other: { bg: '#F1F1EF', fg: '#6B6B68' },
}
const BLANK = {
  first_name: '',
  last_name: '',
  company: '',
  email: '',
  phone: '',
  type: 'client',
  address1: '',
  address2: '',
  city: '',
  state: '',
  zip: '',
  country: '',
  notes: '',
}

function TypePill({ type }) {
  const s = TYPE_STYLE[type] || TYPE_STYLE.other
  return (
    <span
      style={{
        display: 'inline-block',
        background: s.bg,
        color: s.fg,
        borderRadius: 99,
        padding: '3px 10px',
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
      }}
    >
      {CONTACT_TYPES.find((t) => t.id === type)?.label || 'Other'}
    </span>
  )
}
function Initials({ contact, size = 34 }) {
  return (
    <div
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: C.surface2,
        border: `1px solid ${C.border}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: size * 0.34,
        fontWeight: 600,
        color: C.muted,
        flex: 'none',
      }}
    >
      {initials(contact)}
    </div>
  )
}

export default function Contacts({ data, setData, toast }) {
  const [contacts, setContacts] = useState(null) // null = loading, 'error'
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState({ key: 'created', dir: 'desc' })
  const [shown, setShown] = useState(PAGE)
  const [editing, setEditing] = useState(null) // contact (or BLANK for new)
  const [menu, setMenu] = useState(null) // contact id with the ⋯ menu open
  const [actionsOpen, setActionsOpen] = useState(false)
  const [importPlan, setImportPlan] = useState(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef(null)

  const load = useCallback(async () => {
    // PiBase returns at most 1,000 rows per request: read in pages.
    const all = []
    for (let from = 0; from < 20000; from += 1000) {
      const { data: rows, error } = await pibase
        .from('contacts')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, from + 999)
      if (error) {
        setContacts('error')
        return
      }
      all.push(...(rows || []))
      if (!rows || rows.length < 1000) break
    }
    setContacts(all)
  }, [])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (!menu && !actionsOpen) return
    const close = (e) => {
      if (!e.target.closest?.('[role=menu]')) {
        setMenu(null)
        setActionsOpen(false)
      }
    }
    const t = setTimeout(() => document.addEventListener('click', close), 0)
    return () => {
      clearTimeout(t)
      document.removeEventListener('click', close)
    }
  }, [menu, actionsOpen])

  const list = Array.isArray(contacts) ? contacts : []
  const counts = useMemo(
    () => Object.fromEntries(['client', 'lead', 'other'].map((t) => [t, list.filter((c) => c.type === t).length])),
    [list],
  )
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    const rows = list.filter(
      (c) =>
        (tab === 'all' || c.type === tab) &&
        (!q ||
          [fullName(c), c.company, c.email, c.notes].some((v) =>
            String(v || '')
              .toLowerCase()
              .includes(q),
          ) ||
          (digits.length >= 3 &&
            String(c.phone || '')
              .replace(/\D/g, '')
              .includes(digits))),
    )
    const dir = sort.dir === 'asc' ? 1 : -1
    return rows.sort((a, b) =>
      sort.key === 'name'
        ? displayName(a).localeCompare(displayName(b)) * dir
        : String(a.created_at).localeCompare(String(b.created_at)) * dir,
    )
  }, [list, tab, search, sort])
  useEffect(() => {
    setShown(PAGE)
  }, [tab, search, sort])

  const projectsOf = (c) =>
    c?.email ? (data.clients || []).filter((p) => emailKey(p.email) === emailKey(c.email)) : []

  const save = async (form) => {
    const row = contactRow(form)
    if (!row.first_name && !row.last_name && !row.company && !row.email) {
      toast('Add a name, company or email')
      return
    }
    if (row.email && !/^\S+@\S+\.\S+$/.test(row.email)) {
      toast('That email does not look right')
      return
    }
    setBusy(true)
    const query = form.id
      ? pibase
          .from('contacts')
          .update({ ...row, updated_at: new Date().toISOString() })
          .eq('id', form.id)
          .select('*')
          .single()
      : pibase
          .from('contacts')
          .insert({ ...row, user_id: (await pibase.auth.getUser()).data.user.id, source: 'manual' })
          .select('*')
          .single()
    const { data: saved, error } = await query
    setBusy(false)
    if (error) {
      toast(error.code === '23505' ? 'A contact with this email already exists' : error.message)
      return
    }
    setContacts((cs) => (form.id ? cs.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...cs]))
    toast(form.id ? 'Contact saved' : 'Contact added')
    setEditing(null)
  }
  const remove = async (c) => {
    if (
      !(await askConfirm(`Delete ${displayName(c)}? Their projects are not affected.`, {
        confirmLabel: 'Delete',
        danger: true,
      }))
    )
      return
    const { error } = await pibase.from('contacts').delete().eq('id', c.id)
    if (error) {
      toast(error.message)
      return
    }
    setContacts((cs) => cs.filter((x) => x.id !== c.id))
    setEditing(null)
    toast('Contact deleted')
  }
  const createProject = (c) => {
    const name = fullName(c) || c.company || c.email
    setData((d) => ({
      ...d,
      clients: [
        ...d.clients,
        {
          id: uid(),
          name,
          email: c.email || '',
          phone: c.phone || '',
          type: '',
          date: '',
          notes: c.notes || '',
          status: c.type === 'lead' ? 'inquiry' : 'booked',
          archived: false,
        },
      ],
    }))
    toast(`Project created for ${name} (see Projects)`)
    setEditing(null)
  }

  const exportCsv = () => {
    const rows = tab === 'all' ? list : list.filter((c) => c.type === tab)
    const blob = new Blob([contactsToCsv(rows)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `contacts-${tab}-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    toast(`Exported ${rows.length} contact${rows.length === 1 ? '' : 's'}`)
  }
  const pickFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const { rows, skipped } = parseContactsCsv(await file.text())
      if (!rows.length) {
        toast('No contacts found in that file. It needs a header row (for example First Name, Last Name, Email).')
        return
      }
      setImportPlan({ fileName: file.name, skipped, ...planImport(rows, list) })
    } catch (err) {
      toast(err.message || 'Could not read that file')
    }
  }
  const runImport = async () => {
    setBusy(true)
    try {
      const userId = (await pibase.auth.getUser()).data.user.id
      for (let i = 0; i < importPlan.inserts.length; i += 100) {
        const { error } = await pibase
          .from('contacts')
          .insert(importPlan.inserts.slice(i, i + 100).map((row) => ({ ...row, user_id: userId, source: 'import' })))
        if (error) throw error
      }
      for (const { id, changes } of importPlan.updates) {
        const { error } = await pibase
          .from('contacts')
          .update({ ...changes, updated_at: new Date().toISOString() })
          .eq('id', id)
        if (error) throw error
      }
      toast(`Imported: ${importPlan.inserts.length} added, ${importPlan.updates.length} updated`)
      setImportPlan(null)
      await load()
    } catch (err) {
      toast(`Import stopped: ${err.message}`)
      await load()
    }
    setBusy(false)
  }

  const tabs = [['all', 'All Contacts', list.length], ...CONTACT_TYPES.map((t) => [t.id, t.plural, counts[t.id]])]
  const sortBy = (key) =>
    setSort((s) =>
      s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' },
    )
  const arrow = (key) => (sort.key === key ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : '')
  const th = {
    textAlign: 'left',
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: C.faint,
    padding: '10px 10px',
    borderBottom: `1px solid ${C.border}`,
    whiteSpace: 'nowrap',
  }
  const menuBox = {
    position: 'absolute',
    right: 0,
    top: 'calc(100% + 4px)',
    zIndex: 20,
    background: '#fff',
    border: `1px solid ${C.border}`,
    borderRadius: 10,
    boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
    padding: 4,
    minWidth: 180,
  }
  const menuItem = {
    display: 'block',
    width: '100%',
    textAlign: 'left',
    background: 'none',
    border: 'none',
    padding: '9px 12px',
    fontSize: 13.5,
    borderRadius: 6,
    cursor: 'pointer',
    fontFamily: 'inherit',
    color: C.text,
    textDecoration: 'none',
    boxSizing: 'border-box',
  }

  const RowMenu = ({ c }) => (
    <div role="menu" style={menuBox} onClick={(e) => e.stopPropagation()}>
      <button
        role="menuitem"
        style={menuItem}
        onClick={() => {
          setMenu(null)
          setEditing(c)
        }}
      >
        Edit
      </button>
      {c.email && (
        <a role="menuitem" style={menuItem} href={`mailto:${c.email}`}>
          Email
        </a>
      )}
      {c.phone && (
        <a role="menuitem" style={menuItem} href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>
          Call
        </a>
      )}
      <button
        role="menuitem"
        style={menuItem}
        onClick={() => {
          setMenu(null)
          createProject(c)
        }}
      >
        Create project
      </button>
      <button
        role="menuitem"
        style={{ ...menuItem, color: C.red }}
        onClick={() => {
          setMenu(null)
          remove(c)
        }}
      >
        Delete
      </button>
    </div>
  )

  return (
    <div className="contacts-page">
      <div style={{ ...T.pageHeader, alignItems: 'center', gap: 12, flexWrap: 'wrap' }} className="page-header-wrap">
        <div>
          <div style={T.pageTitle} className="page-title-text">
            Contacts
          </div>
          <div style={T.pageSub}>Clients, leads and everyone else · {list.length} total</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', position: 'relative' }}>
          <button style={T.btn} onClick={() => setActionsOpen((v) => !v)} aria-expanded={actionsOpen}>
            Actions ▾
          </button>
          {actionsOpen && (
            <div role="menu" style={{ ...menuBox, right: 'auto', left: 0 }}>
              <button
                role="menuitem"
                style={menuItem}
                onClick={() => {
                  setActionsOpen(false)
                  fileRef.current.click()
                }}
              >
                Import CSV…
              </button>
              <button
                role="menuitem"
                style={menuItem}
                onClick={() => {
                  setActionsOpen(false)
                  exportCsv()
                }}
              >
                Export CSV{tab !== 'all' ? ` (${tabs.find((t) => t[0] === tab)[1]})` : ''}
              </button>
            </div>
          )}
          <button style={T.btnPrimary} onClick={() => setEditing({ ...BLANK })}>
            New Contact
          </button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={pickFile} />
        </div>
      </div>

      <div style={{ marginBottom: 14, maxWidth: 520 }}>
        <SearchBar value={search} onChange={setSearch} placeholder="Search name, email, phone or notes" />
      </div>
      <div className="chip-tabs" style={{ marginBottom: 16 }}>
        {tabs.map(([id, label, n]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {label} <span style={{ opacity: 0.6 }}>{n}</span>
          </button>
        ))}
      </div>

      {contacts === null && <div style={{ color: C.muted, fontSize: 13 }}>Loading…</div>}
      {contacts === 'error' && (
        <div className="fin-note">
          Contacts need a one-time database update (<code>pibase-migration-018-contacts.sql</code>).
        </div>
      )}
      {Array.isArray(contacts) && !visible.length && (
        <div style={{ color: C.muted, fontSize: 13, padding: '24px 0' }}>
          {list.length ? 'No contacts match.' : 'No contacts yet. Add one, or import a CSV (Actions → Import CSV).'}
        </div>
      )}

      {visible.length > 0 && (
        <>
          {/* Desktop table */}
          <div
            className="contacts-table"
            style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'visible' }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
              <thead>
                <tr>
                  <th style={{ ...th, cursor: 'pointer' }} onClick={() => sortBy('name')}>
                    Name{arrow('name')}
                  </th>
                  <th style={th}>Type</th>
                  <th style={th}>Email</th>
                  <th style={th}>Phone</th>
                  <th style={{ ...th, cursor: 'pointer' }} onClick={() => sortBy('created')}>
                    Created{arrow('created')}
                  </th>
                  <th style={{ ...th, width: 40 }} aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {visible.slice(0, shown).map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setEditing(c)}
                    style={{ cursor: 'pointer', borderBottom: `1px solid ${C.border}` }}
                  >
                    <td style={{ padding: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Initials contact={c} />
                        <span style={{ fontWeight: 500 }}>{displayName(c)}</span>
                      </div>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <TypePill type={c.type} />
                    </td>
                    <td style={{ padding: '10px', wordBreak: 'break-all' }}>{c.email}</td>
                    <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>{formatPhone(c.phone)}</td>
                    <td style={{ padding: '10px', whiteSpace: 'nowrap', color: C.muted }}>{day(c.created_at)}</td>
                    <td style={{ padding: '6px 10px', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                      <button
                        aria-label={`More for ${displayName(c)}`}
                        style={{ ...T.btnGhost, fontSize: 18, padding: '2px 8px' }}
                        onClick={() => setMenu(menu === c.id ? null : c.id)}
                      >
                        ⋯
                      </button>
                      {menu === c.id && <RowMenu c={c} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Phone list */}
          <div className="contacts-cards">
            {visible.slice(0, shown).map((c) => (
              <button
                key={c.id}
                onClick={() => setEditing(c)}
                style={{
                  display: 'flex',
                  width: '100%',
                  textAlign: 'left',
                  gap: 12,
                  alignItems: 'center',
                  padding: '12px 4px',
                  background: 'none',
                  border: 'none',
                  borderBottom: `1px solid ${C.border}`,
                  fontFamily: 'inherit',
                  color: C.text,
                  cursor: 'pointer',
                }}
              >
                <Initials contact={c} size={38} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 500, fontSize: 14.5 }}>{displayName(c)}</span>
                  <span
                    style={{
                      display: 'block',
                      fontSize: 12.5,
                      color: C.muted,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {[c.email, formatPhone(c.phone)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <TypePill type={c.type} />
              </button>
            ))}
          </div>
          {visible.length > shown && (
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <button style={T.btn} onClick={() => setShown((n) => n + PAGE)}>
                Show more ({visible.length - shown} left)
              </button>
            </div>
          )}
        </>
      )}

      {editing && (
        <ContactModal
          contact={editing}
          projects={projectsOf(editing)}
          busy={busy}
          onSave={save}
          onDelete={remove}
          onCreateProject={createProject}
          onClose={() => setEditing(null)}
        />
      )}

      {importPlan && (
        <Modal
          title="Import contacts"
          onClose={() => !busy && setImportPlan(null)}
          footer={
            <>
              <button style={T.btn} disabled={busy} onClick={() => setImportPlan(null)}>
                Cancel
              </button>
              <button
                style={T.btnPrimary}
                disabled={busy || (!importPlan.inserts.length && !importPlan.updates.length)}
                onClick={runImport}
              >
                {busy ? 'Importing…' : `Import ${importPlan.inserts.length + importPlan.updates.length}`}
              </button>
            </>
          }
        >
          <div style={{ fontSize: 14, lineHeight: 1.6 }}>
            <div style={{ color: C.muted, marginBottom: 10 }}>{importPlan.fileName}</div>
            <div>
              <strong>{importPlan.inserts.length}</strong> new contact{importPlan.inserts.length === 1 ? '' : 's'}
            </div>
            <div>
              <strong>{importPlan.updates.length}</strong> existing contact{importPlan.updates.length === 1 ? '' : 's'}{' '}
              (same email) get their empty fields filled in
            </div>
            {importPlan.unchanged > 0 && (
              <div style={{ color: C.muted }}>{importPlan.unchanged} already up to date</div>
            )}
            {(importPlan.duplicates > 0 || importPlan.skipped > 0) && (
              <div style={{ color: C.muted }}>
                {importPlan.duplicates + importPlan.skipped} skipped (repeated email or empty row)
              </div>
            )}
            <div style={{ fontSize: 12.5, color: C.faint, marginTop: 12 }}>
              Nothing already saved is overwritten. Works with Pixieset exports and most CSVs with a header row.
            </div>
          </div>
        </Modal>
      )}
      <style jsx>{`
        .contacts-cards { display: none; }
        @media (max-width: 768px) { .contacts-table { display: none; } .contacts-cards { display: block; } }
      `}</style>
    </div>
  )
}

function ContactModal({ contact, projects, busy, onSave, onDelete, onCreateProject, onClose }) {
  const [form, setForm] = useState(contact)
  const isNew = !contact.id
  const field = (key, label, props = {}) => (
    <div style={{ flex: props.flex || '1 1 180px', minWidth: 0 }}>
      <label style={T.formLabel}>{label}</label>
      <input
        style={{ ...T.formInput, fontSize: 16 }}
        value={form[key] || ''}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        {...props.input}
      />
    </div>
  )
  const row = (children) => (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>{children}</div>
  )
  return (
    <Modal
      wide
      title={isNew ? 'New contact' : displayName(contact)}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button
              style={{ ...T.btn, color: C.red, borderColor: C.red, marginRight: 'auto' }}
              onClick={() => onDelete(contact)}
            >
              Delete
            </button>
          )}
          <button style={T.btn} onClick={onClose}>
            Cancel
          </button>
          <button style={T.btnPrimary} disabled={busy} onClick={() => onSave(form)}>
            {busy ? 'Saving…' : isNew ? 'Add contact' : 'Save'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
        {CONTACT_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setForm({ ...form, type: t.id })}
            style={{
              ...T.btnSm,
              ...(form.type === t.id ? { background: C.brand, color: '#fff', borderColor: C.brand } : {}),
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {row(
        <>
          {field('first_name', 'First name', { input: { autoFocus: isNew } })}
          {field('last_name', 'Last name')}
        </>,
      )}
      {row(
        <>
          {field('email', 'Email', { input: { type: 'email', autoCapitalize: 'off' } })}
          {field('phone', 'Phone', { input: { type: 'tel' } })}
        </>,
      )}
      {row(field('company', 'Company', { flex: '1 1 100%' }))}
      {row(
        <>
          {field('address1', 'Address line 1', { flex: '2 1 240px' })}
          {field('address2', 'Address line 2', { flex: '1 1 140px' })}
        </>,
      )}
      {row(
        <>
          {field('city', 'City', { flex: '2 1 160px' })}
          {field('state', 'State', { flex: '1 1 90px' })}
          {field('zip', 'Zip', { flex: '1 1 90px' })}
          {field('country', 'Country', { flex: '1 1 120px' })}
        </>,
      )}
      <label style={T.formLabel}>Notes</label>
      <textarea
        style={{ ...T.formInput, fontSize: 16, minHeight: 90, resize: 'vertical', lineHeight: 1.5 }}
        value={form.notes || ''}
        onChange={(e) => setForm({ ...form, notes: e.target.value })}
      />
      {!isNew && (
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${C.border}` }}>
          <div style={{ ...T.formLabel, marginBottom: 8 }}>Projects</div>
          {projects.length ? (
            projects.map((p) => (
              <div key={p.id} style={{ fontSize: 13.5, padding: '4px 0' }}>
                {p.name}
                {p.type ? ` · ${p.type}` : ''}
                {p.archived ? ' · archived' : ''}
              </div>
            ))
          ) : (
            <div style={{ fontSize: 13, color: C.muted }}>No projects with this email yet.</div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button style={T.btnSm} onClick={() => onCreateProject(contact)}>
              Create project
            </button>
            {contact.email && (
              <a style={{ ...T.btnSm, textDecoration: 'none' }} href={`mailto:${contact.email}`}>
                Email
              </a>
            )}
            {contact.phone && (
              <a style={{ ...T.btnSm, textDecoration: 'none' }} href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}>
                Call
              </a>
            )}
          </div>
          <div style={{ fontSize: 11.5, color: C.faint, marginTop: 10 }}>
            Added {day(contact.created_at)}
            {contact.source === 'import' ? ' · imported' : contact.source === 'project' ? ' · from a project' : ''}
          </div>
        </div>
      )}
    </Modal>
  )
}
