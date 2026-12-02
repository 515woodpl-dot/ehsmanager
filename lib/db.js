/**
 * lib/db.js — PIBASE data layer
 *
 * All CRUD for the app goes through these functions.
 * Uses the authenticated PIBASE project for studio data.
 */
import { pibase } from './pibase'
import { DEFAULT_STAGES, DEFAULT_SESSION_TYPES, DEFAULT_FORM_SETTINGS, DEFAULT_AVAILABILITY } from './data'
import { DEFAULT_ACCOUNTING } from './accounting'
import { invoiceStatus } from './invoices'
import { normaliseProjectEmails } from './emails'

const USE_DB = !!pibase

// ── Helpers ───────────────────────────────────────────────────────

function mapClient(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email || '',
    ccEmails: row.cc_emails || '',
    phone: row.phone || '',
    type: row.type || '',
    status: row.status || 'inquiry',
    date: row.date || '',
    notes: row.notes || '',
    archived: row.archived || false,
    checklist: Array.isArray(row.checklist) ? row.checklist : null,
  }
}

// Proposals: viewed/accepted details are written by the public page, so the
// app treats them as read-only (see syncCollections).
function mapProposal(row) {
  return {
    id: row.id, clientId: row.client_id || null, number: row.number || '', title: row.title || 'Proposal',
    prospect: row.prospect || '', contactName: row.contact_name || '', contactEmail: row.contact_email || '', contactPhone: row.contact_phone || '',
    language: row.language || 'es', body: row.body || '', status: row.status || 'draft',
    sentAt: row.sent_at || null, viewedAt: row.viewed_at || null, viewCount: row.view_count || 0,
    acceptedAt: row.accepted_at || null, acceptance: row.acceptance || {}, createdAt: row.created_at || '',
    validUntil: row.valid_until || '', declinedAt: row.declined_at || null, declineReason: row.decline_reason || '',
  }
}

function mapExpense(row) {
  return { id: row.id, date: row.date || '', vendor: row.vendor || '', category: row.category || 'Other', amount: Number(row.amount) || 0, method: row.method || '', notes: row.notes || '' }
}

function mapInvoice(row) {
  return {
    id: row.id,
    number: row.number || null,
    client: row.client_name || '',
    clientId: row.client_id || null,
    amount: Number(row.amount) || 0,
    paid: Number(row.paid) || 0,
    due: row.due || '',
    status: row.status || 'unpaid',
    note: row.note || '',
    lineItems: Array.isArray(row.line_items) ? row.line_items : row.line_items?.items || [],
    lineData: Array.isArray(row.line_items) ? { items: row.line_items } : row.line_items || null,
    paymentMethod: row.payment_method || null,
    paidAt: row.paid_at || null,
    paymentIntentId: row.payment_intent_id || null,
    createdAt: row.created_at || '',
  }
}

function mapBooking(row) {
  return {
    id: row.id,
    client: row.client_name || '',
    clientId: row.client_id || null,
    type: row.type || '',
    date: row.date || '',
    time: row.time || '',
    location: row.location || '',
    status: row.status || 'pending',
    notes: row.notes || '',
    sessionTypeId: row.session_type_id || null,
    durationMinutes: row.duration_minutes || 60,
    price: row.price == null ? null : Number(row.price),
    discountCode: row.discount_code || '',
    discountAmount: Number(row.discount_amount) || 0,
    finalPrice: row.final_price == null ? null : Number(row.final_price),
    source: row.source || 'manual',
    discountReversed: !!row.discount_reversed,
  }
}

function mapSessionType(row) {
  return { id: row.id, name: row.name, slug: row.slug, category: row.category,
    description: row.description || '', imageUrl: row.image_url || '',
    durationMinutes: row.duration_minutes, price: Number(row.price),
    location: row.location || '', color: row.color || '#17bda5',
    public: !!row.public, sortOrder: row.sort_order || 0 }
}

function mapDiscount(row) {
  return { id: row.id, name: row.name, code: row.code, kind: row.kind,
    mode: row.mode, amount: Number(row.amount), balance: row.balance == null ? null : Number(row.balance),
    uses: row.uses || 0, maxUses: row.max_uses, startsOn: row.starts_on || '',
    endsOn: row.ends_on || '', active: !!row.active }
}

function mapContract(row) {
  return {
    id: row.id,
    client: row.client_name || '',
    clientId: row.client_id || null,
    type: row.type || '',
    body: row.body || '',
    status: row.status || 'pending',
    sent: row.sent || '',
    signedBy: row.signed_by || null,
    signedAt: row.signed_at || null,
    fields: row.fields || {},
  }
}

function mapMessage(row) {
  return {
    id: row.id,
    from: row.from_name || '',
    clientId: row.client_id || null,
    thread: row.thread || [],
    unread: row.unread || false,
  }
}

function mapQuote(row) {
  const raw = row.line_items && !Array.isArray(row.line_items) ? row.line_items : { items: row.line_items || [] }
  // The quote number and the invoice created on acceptance live alongside
  // the line items so no schema change is needed.
  const { number = null, invoiceId = null, acceptedAt = null, ...details } = raw
  return { id: row.id, client: row.client_name || '', clientId: row.client_id || null,
    amount: Number(row.amount) || 0, status: row.status || 'draft', lineData: details,
    number, invoiceId, acceptedAt,
    validUntil: row.note || '', createdAt: row.created_at || '' }
}

function mapQuestionnaire(row) {
  const details = row.questions && !Array.isArray(row.questions) ? row.questions : { items: row.questions || [] }
  return { id: row.id, client: row.client_name || '', clientId: row.client_id || null,
    title: details.title || 'Questionnaire', questions: details.items || [],
    answers: row.answers || {}, status: row.status || 'sent', createdAt: row.created_at || '' }
}

// ── Load all data for a user ───────────────────────────────────────

export async function loadUserData(userId) {
  if (!USE_DB) throw new Error('PIBASE is not configured')

  const results = await Promise.all([
    pibase.from('studio_settings').select('*').eq('user_id', userId).single(),
    pibase.from('clients').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    pibase.from('invoices').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    pibase.from('bookings').select('*').eq('user_id', userId).order('date', { ascending: true }),
    pibase.from('contracts').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    pibase.from('quotes').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    pibase.from('questionnaires').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    pibase.from('messages').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
    pibase.from('leads').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    pibase.from('session_catalog').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
    pibase.from('discount_codes').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
  ])
  const failed = results.find(result => result.error)
  if (failed) throw new Error(`Unable to load PIBASE data: ${failed.error.message}`)
  // Proposals live in their own table (migration 005); the rest of the app
  // keeps working if it hasn't been applied.
  const proposalResult = await pibase.from('proposals').select('*').eq('user_id', userId).order('created_at', { ascending: false })
  // Expenses (accounting migration); the rest of the app works without it.
  const expenseResult = await pibase.from('expenses').select('*').eq('user_id', userId).order('date', { ascending: false })
  const [
    { data: settingsRows },
    { data: clientRows },
    { data: invoiceRows },
    { data: bookingRows },
    { data: contractRows },
    { data: quoteRows },
    { data: questionnaireRows },
    { data: messageRows },
    { data: leadRows },
    { data: sessionCatalogRows },
    { data: discountRows },
  ] = results

  const settings = settingsRows || {}

  return {
    stages:           settings.stages         || DEFAULT_STAGES,
    sessionTypes:     settings.session_types  || DEFAULT_SESSION_TYPES,
    sessionCatalog:   (sessionCatalogRows || []).map(mapSessionType),
    availability:     settings.availability || DEFAULT_AVAILABILITY,
    discounts:        (discountRows || []).map(mapDiscount),
    formSettings:     settings.form_settings  || DEFAULT_FORM_SETTINGS,
    clients:          (clientRows || []).map(mapClient),
    invoices:         (invoiceRows || []).map(mapInvoice),
    bookings:         (bookingRows || []).map(mapBooking),
    contracts:        (contractRows || []).map(mapContract),
    quotes:           (quoteRows || []).map(mapQuote),
    questionnaires:   (questionnaireRows || []).map(mapQuestionnaire),
    messages:         (messageRows || []).map(mapMessage),
    leads:            leadRows || [],
    proposals:        (proposalResult.data || []).map(mapProposal),
    proposalsReady:   !proposalResult.error,
    expenses:         (expenseResult.data || []).map(mapExpense),
    expensesReady:    !expenseResult.error,
    accounting:       settings.accounting !== undefined ? { ...DEFAULT_ACCOUNTING, ...(settings.accounting || {}) } : null,
    checklists:       Array.isArray(settings.checklists) ? settings.checklists : [],
    checklistsReady:  settings.checklists !== undefined,
  }
}

// ── Save settings ─────────────────────────────────────────────────

export async function saveSettings(userId, { stages, sessionTypes, formSettings, availability, accounting, checklists, checklistsReady }) {
  if (!USE_DB) return
  const { error } = await pibase.from('studio_settings').upsert({
    user_id: userId,
    stages,
    session_types: sessionTypes,
    form_settings: formSettings,
    availability,
    // Only present once the accounting migration has been applied.
    ...(accounting ? { accounting } : {}),
    // Only present once the app-checklists migration has been applied.
    ...(checklistsReady ? { checklists: checklists || [] } : {}),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' })
  if (error) throw new Error(`Unable to save settings: ${error.message}`)
}

// ── Clients ───────────────────────────────────────────────────────

export async function upsertClient(userId, client) {
  if (!USE_DB) return client
  const { data, error } = await pibase.from('clients').upsert({
    id: client.id,
    user_id: userId,
    name: client.name,
    email: client.email || null,
    phone: client.phone || null,
    type: client.type || null,
    status: client.status || 'inquiry',
    date: client.date || null,
    notes: client.notes || null,
    archived: client.archived || false,
    checklist: Array.isArray(client.checklist) ? client.checklist : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' }).select().single()
  if (error) console.error('[db] upsertClient', error)
  return data ? mapClient(data) : client
}

export async function deleteClient(userId, clientId) {
  if (!USE_DB) return
  await pibase.from('clients').delete().eq('id', clientId).eq('user_id', userId)
}

// ── Invoices ──────────────────────────────────────────────────────

export async function upsertInvoice(userId, inv) {
  if (!USE_DB) return inv
  const { data, error } = await pibase.from('invoices').upsert({
    id: inv.id,
    user_id: userId,
    client_id: inv.clientId || null,
    client_name: inv.client,
    amount: inv.amount,
    paid: inv.paid || 0,
    due: inv.due || null,
    status: inv.status || 'unpaid',
    note: inv.note || null,
    line_items: inv.lineData || inv.lineItems || [],
    payment_method: inv.paymentMethod || null,
    paid_at: inv.paidAt || null,
    payment_intent_id: inv.paymentIntentId || null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' }).select().single()
  if (error) console.error('[db] upsertInvoice', error)
  return data ? mapInvoice(data) : inv
}

export async function deleteInvoice(userId, invoiceId) {
  if (!USE_DB) return
  await pibase.from('invoices').delete().eq('id', invoiceId).eq('user_id', userId)
}

// ── Bookings ──────────────────────────────────────────────────────

export async function upsertBooking(userId, booking) {
  if (!USE_DB) return booking
  const { data, error } = await pibase.from('bookings').upsert({
    id: booking.id,
    user_id: userId,
    client_id: booking.clientId || null,
    client_name: booking.client,
    type: booking.type || null,
    date: booking.date || null,
    time: booking.time || null,
    location: booking.location || null,
    status: booking.status || 'pending',
    notes: booking.notes || null,
    session_type_id: booking.sessionTypeId || null,
    duration_minutes: booking.durationMinutes || 60,
    price: booking.price ?? null,
    discount_code: booking.discountCode || null,
    discount_amount: booking.discountAmount || 0,
    final_price: booking.finalPrice ?? null,
    source: booking.source || 'manual',
  }, { onConflict: 'id' }).select().single()
  if (error) console.error('[db] upsertBooking', error)
  return data ? mapBooking(data) : booking
}

export async function deleteBooking(userId, bookingId) {
  if (!USE_DB) return
  await pibase.from('bookings').delete().eq('id', bookingId).eq('user_id', userId)
}

// ── Contracts ─────────────────────────────────────────────────────

export async function upsertContract(userId, contract) {
  if (!USE_DB) return contract
  const { data, error } = await pibase.from('contracts').upsert({
    id: contract.id,
    user_id: userId,
    client_id: contract.clientId || null,
    client_name: contract.client,
    type: contract.type || null,
    body: contract.body || null,
    status: contract.status || 'pending',
    sent: contract.sent || null,
    signed_by: contract.signedBy || null,
    signed_at: contract.signedAt || null,
    fields: contract.fields || {},
  }, { onConflict: 'id' }).select().single()
  if (error) console.error('[db] upsertContract', error)
  return data ? mapContract(data) : contract
}

export async function deleteContract(userId, contractId) {
  if (!USE_DB) return
  await pibase.from('contracts').delete().eq('id', contractId).eq('user_id', userId)
}

// ── Messages ──────────────────────────────────────────────────────

export async function upsertMessage(userId, message) {
  if (!USE_DB) return message
  const { data, error } = await pibase.from('messages').upsert({
    id: message.id,
    user_id: userId,
    client_id: message.clientId || null,
    from_name: message.from,
    thread: message.thread || [],
    unread: message.unread || false,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' }).select().single()
  if (error) console.error('[db] upsertMessage', error)
  return data ? mapMessage(data) : message
}

// ── Leads ─────────────────────────────────────────────────────────

export async function insertLead(userId, lead) {
  if (!USE_DB) return lead
  const { error } = await pibase.from('leads').insert({
    user_id: userId,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    interest: lead.interest,
    message: lead.message,
    source: 'contact_form',
  })
  if (error) console.error('[db] insertLead', error)
}

// ── Sync engine ───────────────────────────────────────────────────
// Diffs previous vs next state for each collection and persists
// the changes. Called (debounced) from pages/index.js.

function diff(prevArr = [], nextArr = []) {
  const prevMap = new Map(prevArr.map(x => [x.id, x]))
  const nextMap = new Map(nextArr.map(x => [x.id, x]))
  const upserts = nextArr.filter(x => {
    const p = prevMap.get(x.id)
    return !p || JSON.stringify(p) !== JSON.stringify(x)
  })
  const deletes = prevArr.filter(x => !nextMap.has(x.id)).map(x => x.id)
  return { upserts, deletes }
}

// ── Rows the server also writes ───────────────────────────────────
// merge(localRow, serverRow) keeps what the server added that this tab has
// not seen yet. Needs the `rev` column (pibase-migration-017-safe-saves.sql).
const PAYMENT_FROM_SERVER = p => !!(p && (p.intentId || p.refundOf))
const GUARDED = {
  messages: {
    select: 'id, thread',
    merge: (row, saved) => {
      const server = Array.isArray(saved.thread) ? saved.thread : []
      const local = new Set((row.thread || []).map(entry => entry.id))
      const missing = server.filter(entry => !local.has(entry.id))
      if (!missing.length) return row
      return { ...row, thread: [...(row.thread || []), ...missing].sort((a, b) => (a.at || '').localeCompare(b.at || '') || 0), unread: true }
    },
  },
  proposals: {
    select: 'id, status, client_id',
    merge: (row, saved) => {
      // Never undo what the client did on the public page (viewed / accepted,
      // and the client record created on acceptance).
      const RANK = { draft: 0, sent: 1, viewed: 2, declined: 3, accepted: 4 }
      const next = { ...row }
      if ((RANK[saved.status] ?? 0) > (RANK[next.status] ?? 0)) next.status = saved.status
      if (!next.client_id && saved.client_id) next.client_id = saved.client_id
      return next
    },
  },
  contracts: {
    select: 'id, status, signed_by, signed_at, fields',
    merge: (row, saved) => {
      // Signatures and the emailed-copy marker are written on the server.
      const SERVER_FIELDS = ['studioSignature', 'copySentAt', 'copySentTo', 'signerEmail', 'signedVia', 'signatureMethod', 'signatureData']
      const fields = { ...(row.fields || {}) }
      for (const name of SERVER_FIELDS) if (saved.fields?.[name] && !fields[name]) fields[name] = saved.fields[name]
      if (saved.status === 'signed' && row.status !== 'signed') return { ...row, status: 'signed', signed_by: saved.signed_by, signed_at: saved.signed_at, fields }
      return { ...row, fields }
    },
  },
  invoices: {
    select: 'id, paid, line_items',
    merge: (row, saved) => {
      // Online payments and Stripe refunds are recorded on the server.
      const serverPayments = (saved.line_items && !Array.isArray(saved.line_items) ? saved.line_items.payments : null) || []
      const lineData = { ...(row.line_items && !Array.isArray(row.line_items) ? row.line_items : { items: row.line_items || [] }) }
      const local = new Set((lineData.payments || []).map(p => p.id))
      const missing = serverPayments.filter(p => PAYMENT_FROM_SERVER(p) && !local.has(p.id))
      if (!missing.length) return row
      lineData.payments = [...(lineData.payments || []), ...missing]
      const paid = Math.max(0, Math.min(Number(row.amount) || 0, Math.round(((Number(row.paid) || 0) + missing.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)) * 100) / 100))
      return { ...row, line_items: lineData, paid, status: invoiceStatus(row.amount, paid), ...(missing.some(p => p.intentId) ? { payment_method: 'Stripe' } : {}) }
    },
  },
}

async function saveGuarded(userId, table, rows, { select, merge }) {
  let pending = rows
  for (let attempt = 0; attempt < 4 && pending.length; attempt++) {
    const { data: current, error: readError } = await pibase.from(table).select(`${select}, rev`).in('id', pending.map(row => row.id)).eq('user_id', userId)
    if (readError) throw new Error(`Unable to save ${table}: ${readError.message}`)
    const server = new Map((current || []).map(row => [row.id, row]))
    const again = []
    for (const row of pending) {
      const saved = server.get(row.id)
      if (!saved) {
        const { error } = await pibase.from(table).insert(row)
        if (error?.code === '23505') { again.push(row); continue } // created meanwhile: merge next round
        if (error) throw new Error(`Unable to save ${table}: ${error.message}`)
        continue
      }
      const { data: written, error } = await pibase.from(table).update(merge(row, saved)).eq('id', row.id).eq('user_id', userId).eq('rev', saved.rev).select('id')
      if (error) throw new Error(`Unable to save ${table}: ${error.message}`)
      if (!written?.length) again.push(row) // changed meanwhile: read, merge and try again
    }
    pending = again
  }
  // The save loop in pages/index.js retries a little later.
  if (pending.length) throw new Error(`${table} kept changing while saving; will retry`)
}

export async function syncCollections(userId, prev, next) {
  if (!USE_DB) return

  if (['stages', 'sessionTypes', 'formSettings', 'availability', 'accounting', 'checklists'].some(key => JSON.stringify(prev[key]) !== JSON.stringify(next[key]))) {
    await saveSettings(userId, next)
  }

  const collections = [
    { key: 'clients',        table: 'clients',        toRow: c => ({ id: c.id, user_id: userId, name: c.name, ...(e => ({ email: e.email || null, cc_emails: e.ccEmails }))(normaliseProjectEmails(c.email, c.ccEmails)), phone: c.phone || null, type: c.type || null, status: c.status || 'inquiry', date: c.date || null, notes: c.notes || null, archived: !!c.archived, checklist: Array.isArray(c.checklist) ? c.checklist : null, updated_at: new Date().toISOString() }) },
    { key: 'sessionCatalog', table: 'session_catalog', toRow: s => ({ id: s.id, user_id: userId, name: s.name, slug: s.slug, category: s.category || 'Web Development', description: s.description || '', image_url: s.imageUrl || null, duration_minutes: s.durationMinutes || 60, price: s.price || 0, location: s.location || '', color: s.color || '#17bda5', public: !!s.public, sort_order: s.sortOrder || 0 }) },
    { key: 'invoices',       table: 'invoices',       toRow: i => ({ id: i.id, user_id: userId, client_id: i.clientId || null, client_name: i.client, number: i.number || null, amount: i.amount || 0, paid: i.paid || 0, due: i.due || null, status: i.status || 'unpaid', note: i.note || null, line_items: i.lineData || i.lineItems || [], payment_method: i.paymentMethod || null, paid_at: i.paidAt || null, payment_intent_id: i.paymentIntentId || null, updated_at: new Date().toISOString() }) },
    { key: 'bookings',       table: 'bookings',       toRow: b => ({ id: b.id, user_id: userId, client_id: b.clientId || null, client_name: b.client, type: b.type || null, date: b.date || null, time: b.time || null, location: b.location || null, status: b.status || 'pending', notes: b.notes || null, session_type_id: b.sessionTypeId || null, duration_minutes: b.durationMinutes || 60, price: b.price ?? null, discount_code: b.discountCode || null, discount_amount: b.discountAmount || 0, final_price: b.finalPrice ?? null, source: b.source || 'manual' }) },
    { key: 'discounts', table: 'discount_codes', toRow: c => ({ id: c.id, user_id: userId, name: c.name, code: c.code, kind: c.kind, mode: c.mode || 'fixed', amount: c.amount, balance: c.balance ?? null, uses: c.uses || 0, max_uses: c.maxUses ?? null, starts_on: c.startsOn || null, ends_on: c.endsOn || null, active: !!c.active }) },
    { key: 'contracts',      table: 'contracts',      toRow: k => ({ id: k.id, user_id: userId, client_id: k.clientId || null, client_name: k.client, type: k.type || null, body: k.body || null, status: k.status || 'pending', sent: k.sent || null, signed_by: k.signedBy || null, signed_at: k.signedAt || null, fields: k.fields || {} }) },
    { key: 'quotes',         table: 'quotes',         toRow: q => ({ id: q.id, user_id: userId, client_id: q.clientId || null, client_name: q.client, amount: q.amount || 0, status: q.status || 'draft', line_items: { ...(q.lineData || { items: q.lineItems || [] }), number: q.number || null, invoiceId: q.invoiceId || null, acceptedAt: q.acceptedAt || null }, note: q.validUntil || null }) },
    { key: 'questionnaires', table: 'questionnaires', toRow: q => ({ id: q.id, user_id: userId, client_id: q.clientId || null, client_name: q.client, questions: { title: q.title || '', items: q.questions || [] }, answers: q.answers || {}, status: q.status || 'sent' }) },
    ...(next.proposalsReady ? [{ key: 'proposals', table: 'proposals', toRow: p => ({ id: p.id, user_id: userId, client_id: p.clientId || null, number: p.number || null, title: p.title || 'Proposal', prospect: p.prospect || null, contact_name: p.contactName || null, contact_email: p.contactEmail || null, contact_phone: p.contactPhone || null, language: p.language === 'en' ? 'en' : 'es', body: p.body || '', status: p.status || 'draft', sent_at: p.sentAt || null, valid_until: p.validUntil || null, updated_at: new Date().toISOString() }) }] : []),
    ...(next.expensesReady ? [{ key: 'expenses', table: 'expenses', toRow: x => ({ id: x.id, user_id: userId, date: x.date, vendor: x.vendor || null, category: x.category || 'Other', amount: Number(x.amount) || 0, method: x.method || null, notes: x.notes || null, updated_at: new Date().toISOString() }) }] : []),
    { key: 'messages',       table: 'messages',       toRow: m => ({ id: m.id, user_id: userId, client_id: m.clientId || null, from_name: m.from, thread: m.thread || [], unread: !!m.unread, updated_at: new Date().toISOString() }) },
  ]

  // Parent rows must exist before linked documents are inserted. Remove the
  // parent last so PostgreSQL can clear surviving foreign keys safely.
  for (const { key, table, toRow } of collections) {
    const { upserts, deletes } = diff(prev[key], next[key])
    if (key === 'discounts') {
      // The public booking transaction owns redemptions. Admin edits must not
      // write stale use counts or gift-card balances back over a new booking.
      const priorIds = new Set((prev.discounts || []).map(item => item.id))
      for (const item of upserts) {
        const row = toRow(item)
        if (priorIds.has(item.id)) {
          delete row.uses
          delete row.balance
          const { error } = await pibase.from(table).update(row).eq('id', item.id).eq('user_id', userId)
          if (error) throw new Error(`Unable to save ${table}: ${error.message}`)
        } else {
          const { error } = await pibase.from(table).insert(row)
          if (error) throw new Error(`Unable to save ${table}: ${error.message}`)
        }
      }
      if (deletes.length) {
        const { error } = await pibase.from(table).delete().in('id', deletes).eq('user_id', userId)
        if (error) throw new Error(`Unable to delete ${table}: ${error.message}`)
      }
      continue
    }
    if (GUARDED[key] && upserts.length) {
      // The server also changes these rows (client replies, signatures, online
      // payments and refunds, proposal acceptance). Each write only applies if
      // the row is unchanged since it was read; otherwise it is merged again.
      await saveGuarded(userId, table, upserts.map(toRow), GUARDED[key])
    } else if (upserts.length) {
      const { error } = await pibase.from(table).upsert(upserts.map(toRow), { onConflict: 'id' })
      if (error) throw new Error(`Unable to save ${table}: ${error.message}`)
    }
    if (deletes.length && key !== 'clients') {
      const { error } = await pibase.from(table).delete().in('id', deletes).eq('user_id', userId)
      if (error) throw new Error(`Unable to delete ${table}: ${error.message}`)
    }
  }
  const clientDeletes = diff(prev.clients, next.clients).deletes
  if (clientDeletes.length) {
    const { error } = await pibase.from('clients').delete().in('id', clientDeletes).eq('user_id', userId)
    if (error) throw new Error(`Unable to delete clients: ${error.message}`)
  }
}
