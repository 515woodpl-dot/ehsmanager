import { appUrl, loadStudioConfig } from '../../lib/studioConfig'
import { busyBlocks, googleReady, googleSettings } from '../../lib/google'
import { themeOf } from '../../lib/theme'
import { clientIp, overLimit } from '../../lib/rateLimit'
import { createServiceClient } from '../../lib/pibase'
import { notifyStudio } from '../../lib/push'
import { emailWrap, escapeHtml, sendStudioEmail } from '../../lib/email'
import { availableSlots, discountAmount, publicLocation, safeImageUrl, validDate } from '../../lib/booking'

const publicType = (row, studioAddress) => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  category: row.category,
  description: row.description || '',
  imageUrl: safeImageUrl(row.image_url),
  durationMinutes: row.duration_minutes,
  price: Number(row.price),
  location: publicLocation(row.location, studioAddress),
  color: row.color || '#17bda5',
  sortOrder: row.sort_order || 0,
})
// Public header for the booking page (Settings → Business details).
const publicStudio = (branding, ownerId) => {
  const b = branding || {}
  const social = (url) => (/^https:\/\/([a-z0-9-]+\.)*(instagram|facebook)\.com\//i.test(url || '') ? url : '')
  return {
    name: b.businessName || "Ellie's Heartstrings",
    welcome:
      b.bookingWelcome ||
      "Welcome! We're so glad you're here. Booking your session is simple—just pick a date and time that works best for you. We can't wait to capture your story and create memories you'll cherish forever.",
    email: b.studioEmail || 'hello@elliesheartstrings.com',
    instagram: social(b.instagramUrl),
    facebook: social(b.facebookUrl),
    logoUrl: /^data:image\//.test(b.logo || '') ? `/api/logo/${ownerId}` : '',
    coverLogoUrl: /^data:image\//.test(b.coverLogo || '') ? `/api/logo/${ownerId}?kind=cover` : '',
    theme: themeOf(b), // colours, font and cover photo (Settings → Branding)
  }
}
// Times the studio is busy in Google Calendar count as blocked (Settings → Google Calendar →
// "Hide booking times when I'm busy"). If Google can't be reached, booking still works.
async function withGoogleBusy(db, ownerId, availability, date) {
  try {
    const config = await loadStudioConfig(db, ownerId)
    if (!googleReady(config) || googleSettings(config).blockBusy === false) return availability
    const blocks = await busyBlocks(config, date, availability?.timezone || config.timezone || 'America/New_York')
    return blocks.length
      ? { ...availability, blockedTimes: [...(availability?.blockedTimes || []), ...blocks] }
      : availability
  } catch (error) {
    console.error('[public-booking] google busy', error.message)
    return availability
  }
}
// Emails the studio about a new booking request. The booking is already saved, so a failed
// email is only logged.
async function emailStudio(db, ownerId, { type, date, time, name, email, phone, code }) {
  try {
    const config = await loadStudioConfig(db, ownerId)
    const when = new Date(`${date}T${time}:00Z`).toLocaleString('en-US', {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: 'UTC', // the time is already the studio's local time
    })
    const rows = [
      ['Session', type.name],
      ['When', when],
      ['Price', `$${type.price.toFixed(2)}`],
      ['Discount code', code],
      ['Name', name],
      ['Email', email],
      ['Phone', phone],
    ]
      .filter(([, value]) => value)
      .map(
        ([label, value]) =>
          `<div class="box-row"><span class="label">${label}</span><span class="value">${escapeHtml(value)}</span></div>`,
      )
      .join('')
    const { error } = await sendStudioEmail(config, {
      to: config.branding.studioEmail,
      replyTo: email,
      subject: `New booking request: ${type.name} for ${name}`,
      html: emailWrap(
        `<h1>New booking request</h1>
        <p>No payment was collected. Reply to this email to confirm the details with your client.</p>
        <div class="box">${rows}</div>
        <a href="${escapeHtml(appUrl('/?view=sessions'))}" class="btn">Open Sessions</a>`,
        config,
      ),
    })
    if (error) console.error('[public-booking] email failed', error)
  } catch (error) {
    console.error('[public-booking] email failed', error)
  }
}
const clean = (value, length) => (typeof value === 'string' ? value.trim().slice(0, length) : '')

export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed' })
  const ownerId = process.env.STUDIO_OWNER_USER_ID
  const db = createServiceClient()
  if (!ownerId || !db) return res.status(503).json({ error: 'Booking is not configured yet' })
  try {
    const readSettings = () =>
      db.from('studio_settings').select('availability, branding').eq('user_id', ownerId).single()
    let { data: settings, error: settingsError } = await readSettings()
    if (settingsError) {
      // A short database hiccup (seen right after a restart): wait a moment and try once more.
      console.error('[public-booking] settings read failed, retrying', settingsError)
      await new Promise((resolve) => setTimeout(resolve, 400))
      ;({ data: settings, error: settingsError } = await readSettings())
    }
    if (settingsError || !settings) return res.status(503).json({ error: 'Booking settings are unavailable' })
    const availability = settings.availability
    const studio = publicStudio(settings.branding, ownerId)
    if (req.method === 'POST' && req.body?.action === 'quote') {
      const slug = clean(req.body.slug, 120),
        date = clean(req.body.date, 10)
      const code = clean(req.body.code, 40).toUpperCase()
      if (!slug || !validDate(date) || !code) return res.status(400).json({ error: 'Choose a session, date and code' })
      const [{ data: type }, { data: discount }] = await Promise.all([
        db.from('session_catalog').select('price').eq('user_id', ownerId).eq('slug', slug).eq('public', true).single(),
        db.from('discount_codes').select('*').eq('user_id', ownerId).eq('code', code).single(),
      ])
      if (!type) return res.status(404).json({ error: 'Session type not found' })
      const amount = discountAmount(
        { ...discount, startsOn: discount?.starts_on, endsOn: discount?.ends_on, maxUses: discount?.max_uses },
        Number(type.price),
        date,
      )
      if (amount == null) return res.status(400).json({ error: 'Discount code is invalid or expired' })
      return res.status(200).json({ discountAmount: amount, total: Math.max(0, Number(type.price) - amount) })
    }
    if (req.method === 'GET') {
      const slug = clean(req.query.slug, 120)
      const date = clean(req.query.date, 10)
      const query = db
        .from('session_catalog')
        .select('*')
        .eq('user_id', ownerId)
        .eq('public', true)
        .order('sort_order', { ascending: true })
      const { data: rows, error } = slug ? await query.eq('slug', slug) : await query
      if (error) throw error
      const sessionTypes = (rows || []).map((row) => publicType(row, settings.branding?.address))
      // Enough for the calendar to grey out closed days; exact times come per date.
      const openWeekdays = [0, 1, 2, 3, 4, 5, 6].filter((day) => (availability?.weekdays?.[day] || []).length > 0)
      const blockedDates = (availability?.blockedDates || [])
        .map((item) => (typeof item === 'string' ? item : item?.date))
        .filter(Boolean)
      const bookingWindow = {
        noticeDays: availability?.noticeDays ?? 1,
        horizonDays: availability?.horizonDays ?? 90,
        openWeekdays,
        blockedDates,
        note: availability?.note || '',
      }
      if (!slug)
        return res
          .status(200)
          .json({ studio, sessionTypes, timezone: availability?.timezone || 'America/New_York', bookingWindow })
      if (!sessionTypes.length) return res.status(404).json({ error: 'Session type not found' })
      if (!date)
        return res.status(200).json({
          studio,
          sessionType: sessionTypes[0],
          timezone: availability?.timezone || 'America/New_York',
          bookingWindow,
        })
      if (!validDate(date)) return res.status(400).json({ error: 'Invalid date' })
      const { data: bookings, error: bookingsError } = await db
        .from('bookings')
        .select('date,time,duration_minutes,status')
        .eq('user_id', ownerId)
        .eq('date', date)
      if (bookingsError) throw bookingsError
      return res.status(200).json({
        sessionType: sessionTypes[0],
        slots: availableSlots(
          date,
          sessionTypes[0],
          await withGoogleBusy(db, ownerId, availability, date),
          (bookings || []).map((row) => ({ ...row, durationMinutes: row.duration_minutes })),
        ),
        timezone: availability?.timezone || 'America/New_York',
        bookingWindow,
      })
    }

    // Anti-spam: 6 booking requests per visitor per hour.
    if (overLimit('booking-ip', clientIp(req), { limit: 6, windowMs: 3600000 }))
      return res.status(429).json({ error: 'Too many booking requests. Please try again later.' })
    const { slug, date, time, name, email, phone, code } = req.body || {}
    const safeSlug = clean(slug, 120),
      safeDate = clean(date, 10),
      safeTime = clean(time, 5)
    const safeName = clean(name, 120),
      safeEmail = clean(email, 254).toLowerCase(),
      safePhone = clean(phone, 40)
    const safeCode = clean(code, 40).toUpperCase()
    if (
      !safeSlug ||
      !validDate(safeDate) ||
      !safeTime ||
      !safeName ||
      !/^\S+@\S+\.\S+$/.test(safeEmail) ||
      safePhone.replace(/\D/g, '').length < 7
    )
      return res.status(400).json({ error: 'Complete the session, date, time, name, email and phone fields' })
    const { data: row, error: typeError } = await db
      .from('session_catalog')
      .select('*')
      .eq('user_id', ownerId)
      .eq('slug', safeSlug)
      .eq('public', true)
      .single()
    if (typeError || !row) return res.status(404).json({ error: 'Session type not found' })
    const type = publicType(row, settings.branding?.address)
    const { data: bookings, error: bookingsError } = await db
      .from('bookings')
      .select('date,time,duration_minutes,status')
      .eq('user_id', ownerId)
      .eq('date', safeDate)
    if (bookingsError) throw bookingsError
    const slots = availableSlots(
      safeDate,
      type,
      await withGoogleBusy(db, ownerId, availability, safeDate),
      (bookings || []).map((item) => ({ ...item, durationMinutes: item.duration_minutes })),
    )
    if (!slots.includes(safeTime)) return res.status(409).json({ error: 'That time is no longer available' })
    if (safeCode) {
      const { data: discount, error: discountError } = await db
        .from('discount_codes')
        .select('*')
        .eq('user_id', ownerId)
        .eq('code', safeCode)
        .single()
      if (
        discountError ||
        discountAmount(
          {
            ...discount,
            startsOn: discount?.starts_on,
            endsOn: discount?.ends_on,
            maxUses: discount?.max_uses,
            balance: discount?.balance,
          },
          type.price,
          safeDate,
        ) == null
      )
        return res.status(400).json({ error: 'Discount code is invalid or expired' })
    }
    const { data: bookingId, error: bookingError } = await db.rpc('create_public_booking', {
      p_user_id: ownerId,
      p_session_id: type.id,
      p_date: safeDate,
      p_time: safeTime,
      p_name: safeName,
      p_email: safeEmail,
      p_phone: safePhone,
      p_discount_code: safeCode || null,
    })
    if (bookingError) {
      if (bookingError.code === '23505')
        return res.status(409).json({ error: 'That time was just booked. Choose another.' })
      console.error('[public-booking] reservation failed', bookingError)
      if (/outside the booking hours/i.test(bookingError.message || ''))
        return res.status(409).json({ error: 'That time is no longer available' })
      if (/discount|gift card/i.test(bookingError.message || ''))
        return res.status(409).json({ error: 'That discount is no longer available. Review your total and try again.' })
      return res.status(500).json({ error: 'Unable to reserve this session right now' })
    }
    await emailStudio(db, ownerId, {
      type,
      date: safeDate,
      time: safeTime,
      name: safeName,
      email: safeEmail,
      phone: safePhone,
      code: safeCode,
    })
    await notifyStudio(db, ownerId, {
      type: 'bookings',
      title: `📅 New booking request from ${safeName}`,
      body: `${type.name} · ${safeDate} at ${safeTime}`,
      url: '/?view=sessions',
      tag: `booking-${bookingId}`,
    })
    return res.status(201).json({ ok: true, bookingId })
  } catch (error) {
    console.error('[public-booking]', error)
    return res.status(500).json({ error: 'Booking is temporarily unavailable' })
  }
}
