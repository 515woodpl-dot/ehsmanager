// Contacts: people the studio deals with (clients, leads, others), kept in the
// `contacts` table (pibase-migration-018-contacts.sql). CSV import/export uses
// the same columns as a Pixieset contact export, so a Pixieset file imports as is.
import Papa from 'papaparse'

export const CONTACT_TYPES = [
  { id: 'client', label: 'Client', plural: 'Clients' },
  { id: 'lead', label: 'Lead', plural: 'Leads' },
  { id: 'other', label: 'Other', plural: 'Other' },
]
export const CONTACT_FIELDS = [
  'first_name',
  'last_name',
  'company',
  'email',
  'phone',
  'type',
  'address1',
  'address2',
  'city',
  'state',
  'zip',
  'country',
  'notes',
]

// Pixieset's export columns, in order.
const CSV_COLUMNS = [
  ['First Name', 'first_name'],
  ['Last Name', 'last_name'],
  ['Company', 'company'],
  ['Email', 'email'],
  ['Type', 'type'],
  ['Phone', 'phone'],
  ['Address Line 1', 'address1'],
  ['Address Line 2', 'address2'],
  ['City', 'city'],
  ['State/Province', 'state'],
  ['Zip/Postal Code', 'zip'],
  ['Country', 'country'],
  ['Notes', 'notes'],
]
// Other spellings accepted on import (lower case, spaces/punctuation removed).
const ALIASES = {
  first_name: ['firstname', 'first', 'givenname'],
  last_name: ['lastname', 'last', 'surname', 'familyname'],
  name: ['name', 'fullname', 'contact', 'contactname', 'client'],
  company: ['company', 'business', 'organization', 'organisation'],
  email: ['email', 'emailaddress', 'mail'],
  phone: ['phone', 'phonenumber', 'mobile', 'cell', 'tel', 'telephone'],
  type: ['type', 'contacttype', 'category'],
  address1: ['addressline1', 'address', 'address1', 'street'],
  address2: ['addressline2', 'address2', 'apt', 'suite'],
  city: ['city', 'town'],
  state: ['stateprovince', 'state', 'province', 'region'],
  zip: ['zippostalcode', 'zip', 'zipcode', 'postalcode', 'postcode'],
  country: ['country'],
  notes: ['notes', 'note', 'comments'],
}
const squash = (h) =>
  String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

// Phones from exports often carry invisible direction marks (U+200E, U+202A-202E...).
export const cleanPhone = (value) =>
  String(value || '')
    .replace(/[​-‏‪-‮⁦-⁩﻿]/g, '')
    .trim()
    .slice(0, 40)
export const cleanEmail = (value) =>
  String(value || '')
    .trim()
    .slice(0, 254)
export const emailKey = (value) => cleanEmail(value).toLowerCase()
export const normaliseType = (value) => {
  const v = String(value || '')
    .trim()
    .toLowerCase()
  return v.startsWith('lead')
    ? 'lead'
    : v.startsWith('client') || v.startsWith('customer')
      ? 'client'
      : v
        ? 'other'
        : 'client'
}

export const fullName = (c) =>
  [c.first_name, c.last_name]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' ')
export const displayName = (c) => fullName(c) || c.company || c.email || 'No name'
export const initials = (c) => {
  const parts = (fullName(c) || c.company || c.email || '?').split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

// US numbers as (347) 986-4820; anything else as typed.
export function formatPhone(value) {
  const raw = cleanPhone(value)
  const digits = raw.replace(/\D/g, '')
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  if ((ten.length === 10 && !raw.startsWith('+')) || (raw.startsWith('+1') && ten.length === 10))
    return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`
  return raw
}

// A clean row for the database from any partial input.
export function contactRow(input) {
  const pick = (field, max = 200) =>
    String(input?.[field] ?? '')
      .trim()
      .slice(0, max)
  return {
    first_name: pick('first_name', 120),
    last_name: pick('last_name', 120),
    company: pick('company', 160),
    email: cleanEmail(input?.email) || null,
    phone: cleanPhone(input?.phone),
    type: normaliseType(input?.type),
    address1: pick('address1'),
    address2: pick('address2'),
    city: pick('city', 120),
    state: pick('state', 120),
    zip: pick('zip', 20),
    country: pick('country', 120),
    notes: String(input?.notes ?? '')
      .trim()
      .slice(0, 5000),
  }
}

// Parses a CSV file's text into contact rows. Returns { rows, skipped, columns }.
export function parseContactsCsv(text) {
  const parsed = Papa.parse(String(text || '').replace(/^﻿/, ''), { header: true, skipEmptyLines: 'greedy' })
  const headers = parsed.meta.fields || []
  const column = {}
  for (const [field, names] of Object.entries(ALIASES)) {
    const found = headers.find((h) => names.includes(squash(h)))
    if (found) column[field] = found
  }
  const rows = []
  let skipped = 0
  for (const record of parsed.data) {
    const get = (field) => (column[field] ? String(record[column[field]] ?? '') : '')
    let first = get('first_name'),
      last = get('last_name')
    if (!first && !last && get('name')) {
      const parts = get('name').trim().split(/\s+/)
      first = parts.shift() || ''
      last = parts.join(' ')
    }
    const row = contactRow({
      first_name: first,
      last_name: last,
      company: get('company'),
      email: get('email'),
      phone: get('phone'),
      type: get('type'),
      address1: get('address1'),
      address2: get('address2'),
      city: get('city'),
      state: get('state'),
      zip: get('zip'),
      country: get('country'),
      notes: get('notes'),
    })
    if (!row.email && !row.first_name && !row.last_name && !row.company) {
      skipped++
      continue
    }
    rows.push(row)
  }
  return { rows, skipped, columns: Object.keys(column) }
}

// Splits imported rows against what is saved: new contacts to insert, and for an
// existing email only the fields that are still empty (nothing is overwritten).
export function planImport(rows, existing) {
  const byEmail = new Map((existing || []).filter((c) => c.email).map((c) => [emailKey(c.email), c]))
  const seen = new Set()
  const inserts = [],
    updates = []
  let unchanged = 0,
    duplicates = 0
  for (const row of rows) {
    const key = row.email ? emailKey(row.email) : ''
    if (key && seen.has(key)) {
      duplicates++
      continue
    }
    if (key) seen.add(key)
    const saved = key ? byEmail.get(key) : null
    if (!saved) {
      inserts.push(row)
      continue
    }
    const fill = {}
    for (const field of CONTACT_FIELDS) {
      if (field === 'email' || field === 'type') continue
      if (!String(saved[field] || '').trim() && String(row[field] || '').trim()) fill[field] = row[field]
    }
    if (Object.keys(fill).length) updates.push({ id: saved.id, changes: fill })
    else unchanged++
  }
  return { inserts, updates, unchanged, duplicates }
}

export function contactsToCsv(contacts) {
  const label = (type) => CONTACT_TYPES.find((t) => t.id === type)?.label || 'Other'
  return Papa.unparse({
    fields: CSV_COLUMNS.map(([header]) => header),
    data: (contacts || []).map((c) =>
      CSV_COLUMNS.map(([, field]) => (field === 'type' ? label(c.type) : (c[field] ?? ''))),
    ),
  })
}
