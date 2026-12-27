// Server only: puts a studio's meetings (bookings) into its Google Calendar.
// Run every minute by /api/cron/google-sync. Compares each meeting with what was
// last sent (google_event_links.hash) and only talks to Google about changes:
// new meeting → new event, changed → event updated, cancelled or deleted → event removed.
import crypto from 'crypto'
import { addMinutes, googleApi, googleReady, googleSettings, saveGoogleSettings } from './google'
import { appUrl } from './studioConfig'

const MAX_CHANGES = 40 // per studio per run; the rest follow a minute later

function eventFor(booking, client, config) {
  const tz = config.timezone || 'America/New_York'
  const minutes = Number(booking.duration_minutes) || 60
  const pending = booking.status === 'pending'
  const who = booking.client_name || client?.name || 'Client'
  const lines = [
    pending ? 'Booking request (not confirmed yet)' : '',
    who,
    client?.email || '',
    client?.phone || '',
    booking.notes ? `\n${booking.notes}` : '',
    `\nOpen in ${config.branding.businessName}: ${appUrl('/?view=sessions')}`,
  ].filter(Boolean)
  return {
    summary: `${pending ? 'Request · ' : ''}${booking.type || 'Meeting'} · ${who}`,
    location: booking.location || undefined,
    description: lines.join('\n'),
    start: { dateTime: `${booking.date}T${booking.time}:00`, timeZone: tz },
    end: { dateTime: addMinutes(booking.date, booking.time, minutes), timeZone: tz },
    extendedProperties: { private: { studioBookingId: booking.id } },
    reminders: { useDefault: true },
  }
}
const hashOf = (event) => crypto.createHash('sha1').update(JSON.stringify(event)).digest('hex')
const today = (tz) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  )

export async function syncStudio(db, config) {
  if (!googleReady(config)) return { skipped: 'not connected' }
  const g = googleSettings(config)
  const calendar = encodeURIComponent(g.calendarId || 'primary')
  const userId = config.userId
  const from = new Date(Date.parse(today(config.timezone || 'America/New_York')) - 30 * 86400000)
    .toISOString()
    .slice(0, 10)

  const [{ data: bookings, error: bErr }, { data: links, error: lErr }] = await Promise.all([
    db
      .from('bookings')
      .select('id, client_id, client_name, type, date, time, location, status, notes, duration_minutes')
      .eq('user_id', userId)
      .gte('date', from)
      .limit(1000),
    db.from('google_event_links').select('booking_id, event_id, calendar_id, hash').eq('user_id', userId).limit(1000),
  ])
  if (bErr || lErr) throw new Error((bErr || lErr).message)
  const linkOf = new Map((links || []).map((l) => [l.booking_id, l]))
  const clientIds = [...new Set((bookings || []).map((b) => b.client_id).filter(Boolean))]
  const { data: clients } = clientIds.length
    ? await db.from('clients').select('id, name, email, phone').in('id', clientIds)
    : { data: [] }
  const clientOf = new Map((clients || []).map((c) => [c.id, c]))

  let changes = 0,
    created = 0,
    updated = 0,
    removed = 0
  const live = new Set()
  for (const b of bookings || []) {
    if (changes >= MAX_CHANGES) break
    const wanted = g.sync !== false && b.status !== 'canceled' && b.date && /^\d{2}:\d{2}$/.test(b.time || '')
    const link = linkOf.get(b.id)
    if (wanted) live.add(b.id)
    if (!wanted) {
      if (link) {
        await removeEvent(config, link)
        await db.from('google_event_links').delete().eq('booking_id', b.id)
        removed++
        changes++
      }
      continue
    }
    const event = eventFor(b, clientOf.get(b.client_id), config)
    const hash = hashOf(event)
    if (link && link.hash === hash && link.calendar_id === (g.calendarId || 'primary')) continue
    changes++
    if (link && link.calendar_id === (g.calendarId || 'primary')) {
      try {
        await googleApi(config, `/calendars/${calendar}/events/${encodeURIComponent(link.event_id)}`, {
          method: 'PUT',
          body: event,
        })
        await db
          .from('google_event_links')
          .update({ hash, updated_at: new Date().toISOString() })
          .eq('booking_id', b.id)
        updated++
        continue
      } catch (e) {
        if (![404, 410].includes(e.status)) throw e
      } // deleted in Google: make it again
    } else if (link) {
      await removeEvent(config, link) // calendar changed in Settings: move it
    }
    const made = await googleApi(config, `/calendars/${calendar}/events`, { method: 'POST', body: event })
    await db.from('google_event_links').upsert(
      {
        booking_id: b.id,
        user_id: userId,
        calendar_id: g.calendarId || 'primary',
        event_id: made.id,
        hash,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'booking_id' },
    )
    created++
  }
  // Meetings deleted from the app (only links for meetings in the window are checked;
  // older ones stay as they were).
  const inWindow = new Set((bookings || []).map((b) => b.id))
  const { data: stale } = await db
    .from('google_event_links')
    .select('booking_id, event_id, calendar_id')
    .eq('user_id', userId)
    .limit(1000)
  const ids = (stale || []).map((l) => l.booking_id).filter((id) => !inWindow.has(id))
  if (ids.length) {
    const { data: stillThere } = await db.from('bookings').select('id').in('id', ids.slice(0, 200))
    const exists = new Set((stillThere || []).map((b) => b.id))
    for (const link of (stale || [])
      .filter((l) => ids.includes(l.booking_id) && !exists.has(l.booking_id))
      .slice(0, MAX_CHANGES)) {
      await removeEvent(config, link)
      await db.from('google_event_links').delete().eq('booking_id', link.booking_id)
      removed++
    }
  }
  if (g.lastError || created || updated || removed)
    await saveGoogleSettings(db, userId, config, { lastError: '', lastSyncAt: new Date().toISOString() })
  return { created, updated, removed }
}

async function removeEvent(config, link) {
  try {
    await googleApi(
      config,
      `/calendars/${encodeURIComponent(link.calendar_id || 'primary')}/events/${encodeURIComponent(link.event_id)}`,
      { method: 'DELETE' },
    )
  } catch (e) {
    if (![404, 410].includes(e.status)) throw e
  }
}
