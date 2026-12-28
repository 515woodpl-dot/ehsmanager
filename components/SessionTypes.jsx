import { useState } from 'react'
import { T } from '../lib/tokens'
import { uid } from '../lib/format'
import {
  DEFAULT_STUDIO_ADDRESS,
  addInCategory,
  availabilitySettings,
  durationLabel,
  inOrder,
  money,
  moveType,
  photoPosition,
  publicBookingBase,
  safeImageUrl,
  slugify,
} from '../lib/booking'
import { DEMO_SESSION_CATALOG } from '../lib/data'
import { Modal, askConfirm } from './UI'
import { LocationField } from './LocationField'
import { PhotoField } from './PhotoField'
import { field, input } from './BookingFields'
import s from '../styles/BookingAdmin.module.css'

const blankType = {
  name: '',
  slug: '',
  category: 'Portrait',
  description: '',
  imageUrl: '',
  durationMinutes: 60,
  price: 0,
  location: DEFAULT_STUDIO_ADDRESS,
  color: '#E8D7CF',
  public: false,
}
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function SessionTypes({ data, setData, toast, setView }) {
  const [editing, setEditing] = useState(null)
  const [availabilityOpen, setAvailabilityOpen] = useState(false)
  const [draftAvailability, setDraftAvailability] = useState(null)
  const base = publicBookingBase()
  const types = inOrder(data.sessionCatalog)
  const saveType = () => {
    const name = editing.name.trim(),
      slug = slugify(editing.slug || name)
    if (!name || !slug) return toast('Enter a session name')
    if (types.some((item) => item.id !== editing.id && item.slug === slug))
      return toast('That page URL is already in use')
    if (
      editing.durationMinutes < 30 ||
      editing.durationMinutes > 480 ||
      editing.durationMinutes % 30 ||
      Number(editing.price) < 0
    )
      return toast('Use a duration in 30-minute steps and a valid price')
    if (editing.imageUrl && !safeImageUrl(editing.imageUrl)) return toast('Upload the photo again')
    const row = {
      ...editing,
      id: editing.id || uid(),
      name,
      slug,
      durationMinutes: Number(editing.durationMinutes),
      price: Number(editing.price),
    }
    setData((current) => ({
      ...current,
      sessionCatalog: editing.id
        ? current.sessionCatalog.map((item) => (item.id === editing.id ? row : item))
        : addInCategory(current.sessionCatalog, row),
      sessionTypes: current.sessionTypes.includes(name) ? current.sessionTypes : [...current.sessionTypes, name],
    }))
    setEditing(null)
    toast('Session type saved')
  }
  const remove = async (item) => {
    if (!(await askConfirm(`Delete “${item.name}”? Existing bookings will keep their session name.`))) return
    setData((current) => ({ ...current, sessionCatalog: current.sessionCatalog.filter((row) => row.id !== item.id) }))
    toast('Session type deleted')
  }
  const move = (item, step) =>
    setData((current) => ({ ...current, sessionCatalog: moveType(current.sessionCatalog, item.id, step) }))
  const importSamples = () => {
    const existing = new Set(types.map((item) => item.slug))
    const additions = DEMO_SESSION_CATALOG.filter((item) => !existing.has(item.slug)).map((item) => ({
      ...item,
      id: uid(),
      public: false,
    }))
    setData((current) => ({ ...current, sessionCatalog: additions.reduce(addInCategory, current.sessionCatalog) }))
    toast(`${additions.length} sample packages added as drafts`)
  }
  const openAvailability = () => {
    setDraftAvailability(availabilitySettings(data.availability))
    setAvailabilityOpen(true)
  }
  const saveAvailability = () => {
    const a = draftAvailability
    if (a.horizonDays < 1 || a.horizonDays > 365 || a.noticeDays < 0 || a.bufferMinutes < 0 || a.bufferMinutes > 120)
      return toast('Review the booking window and buffer')
    for (const ranges of Object.values(a.weekdays))
      for (const range of ranges) if (range.start >= range.end) return toast('Working hours must end after they start')
    setData((current) => ({ ...current, availability: a }))
    setAvailabilityOpen(false)
    toast('Availability saved')
  }
  return (
    <div>
      <div className={s.heading}>
        <div>
          <h1>Session Types</h1>
          <p>
            Manage the packages shown on your public booking page. Drafts stay private until published. Clients see them
            in this order; use the arrows to change it.
          </p>
        </div>
        <div className={s.actions}>
          <button className={s.softButton} onClick={openAvailability}>
            Availability settings
          </button>
          <button className={s.primaryButton} onClick={() => setEditing({ ...blankType })}>
            + New session type
          </button>
        </div>
      </div>
      <div className={s.publicIntro}>
        <h2>Public</h2>
        <span>
          Available to book at{' '}
          <a href={base} target="_blank" rel="noreferrer">
            {base.replace(/^https?:\/\//, '')}
          </a>
        </span>
      </div>
      {!types.length && (
        <div className={s.empty}>
          <h2>Your collections start here</h2>
          <p>
            Create a package from scratch or load the reference packages as private drafts to review before publishing.
          </p>
          <button className={s.softButton} onClick={importSamples}>
            Load sample packages
          </button>
        </div>
      )}
      <div className={s.typeGrid}>
        {types.map((item, index) => (
          <article className={s.typeCard} key={item.id}>
            {safeImageUrl(item.imageUrl) ? (
              <img className={s.typeCover} src={item.imageUrl} alt="" style={photoPosition(item.imageUrl)} />
            ) : (
              <button type="button" className={s.typeCoverEmpty} onClick={() => setEditing({ ...item })}>
                + Add a photo
              </button>
            )}
            <div className={s.typeName}>
              <span className={s.dot} style={{ background: item.color }} />
              <strong>{item.name}</strong>
              <div className={s.moveButtons}>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => move(item, -1)}
                  aria-label={`Move ${item.name} earlier`}
                >
                  ←
                </button>
                <button
                  type="button"
                  disabled={index === types.length - 1}
                  onClick={() => move(item, 1)}
                  aria-label={`Move ${item.name} later`}
                >
                  →
                </button>
              </div>
            </div>
            <div className={s.meta}>
              {item.public ? 'Public' : 'Draft'} &nbsp;|&nbsp; {durationLabel(item.durationMinutes)} &nbsp;|&nbsp;{' '}
              {money(item.price)}
            </div>
            <div className={s.cardActions}>
              {item.public ? (
                <>
                  <a className={s.softButton} href={`${base}/${item.slug}`} target="_blank" rel="noreferrer">
                    View Page
                  </a>
                  <button
                    className={s.textButton}
                    onClick={() => {
                      navigator.clipboard?.writeText(`${base}/${item.slug}`)
                      toast('Page link copied')
                    }}
                    aria-label={`Copy link for ${item.name}`}
                  >
                    ↗ Copy link
                  </button>
                </>
              ) : (
                <span className={s.meta}>Publish to view page</span>
              )}
              <button className={s.textButton} onClick={() => setEditing({ ...item })}>
                Edit
              </button>
              <button className={s.dangerText} onClick={() => remove(item)}>
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      {types.length > 0 && (
        <button className={s.textButton} onClick={importSamples}>
          Load missing sample packages as drafts
        </button>
      )}
      <div className={s.related}>
        <button onClick={() => setView('sessions')}>View sessions →</button>
        <button onClick={() => setView('discounts')}>Manage discounts →</button>
      </div>
      {editing && (
        <Modal
          wide
          title={editing.id ? 'Edit Session Type' : 'New Session Type'}
          onClose={() => setEditing(null)}
          footer={
            <>
              <button style={T.btn} onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button style={T.btnPrimary} onClick={saveType}>
                Save Session Type
              </button>
            </>
          }
        >
          <div className={s.field}>
            <span>Photo</span>
            <PhotoField
              value={editing.imageUrl}
              onChange={(imageUrl) => setEditing((v) => ({ ...v, imageUrl }))}
              toast={toast}
            />
          </div>
          <div className={s.formGrid}>
            {field(
              'Name',
              input(editing.name, (name) => setEditing((v) => ({ ...v, name, slug: v.id ? v.slug : slugify(name) })), {
                required: true,
              }),
            )}
            {field(
              'Page URL',
              input(editing.slug, (slug) => setEditing((v) => ({ ...v, slug: slugify(slug) })), {
                placeholder: 'maternity-classic',
              }),
            )}
            {field(
              'Category',
              input(editing.category, (category) => setEditing((v) => ({ ...v, category }))),
            )}
            {field(
              'Duration (minutes)',
              input(
                editing.durationMinutes,
                (durationMinutes) => setEditing((v) => ({ ...v, durationMinutes: Number(durationMinutes) })),
                { type: 'number', min: 30, max: 480, step: 30 },
              ),
            )}
            {field(
              'Price (USD)',
              input(editing.price, (price) => setEditing((v) => ({ ...v, price: Number(price) })), {
                type: 'number',
                min: 0,
                step: '.01',
              }),
            )}
            {field(
              'Location',
              <LocationField
                value={editing.location}
                onChange={(location) => setEditing((v) => ({ ...v, location }))}
              />,
            )}
            {field(
              'Category color',
              input(editing.color, (color) => setEditing((v) => ({ ...v, color })), { type: 'color' }),
            )}
          </div>
          {field(
            'Description',
            <textarea
              className={s.input}
              rows={4}
              value={editing.description}
              onChange={(e) => setEditing((v) => ({ ...v, description: e.target.value }))}
            />,
          )}
          <label className={s.checkbox}>
            <input
              type="checkbox"
              checked={editing.public}
              onChange={(e) => setEditing((v) => ({ ...v, public: e.target.checked }))}
            />{' '}
            Publish on booking page
          </label>
        </Modal>
      )}
      {availabilityOpen && draftAvailability && (
        <Modal
          wide
          title="Availability Settings"
          onClose={() => setAvailabilityOpen(false)}
          footer={
            <>
              <button style={T.btn} onClick={() => setAvailabilityOpen(false)}>
                Cancel
              </button>
              <button style={T.btnPrimary} onClick={saveAvailability}>
                Save Availability
              </button>
            </>
          }
        >
          <p className={s.hint}>
            All times use the studio timezone. Sessions are offered every 30 minutes within working hours.
          </p>
          <div className={s.formGrid}>
            {field(
              'Timezone',
              <select
                className={s.input}
                value={draftAvailability.timezone}
                onChange={(e) => setDraftAvailability((v) => ({ ...v, timezone: e.target.value }))}
              >
                {['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'UTC'].map((zone) => (
                  <option key={zone}>{zone}</option>
                ))}
              </select>,
            )}
            {field(
              'Minimum notice (days)',
              input(
                draftAvailability.noticeDays,
                (noticeDays) => setDraftAvailability((v) => ({ ...v, noticeDays: Number(noticeDays) })),
                { type: 'number', min: 0, max: 30 },
              ),
            )}
            {field(
              'Book up to (days)',
              input(
                draftAvailability.horizonDays,
                (horizonDays) => setDraftAvailability((v) => ({ ...v, horizonDays: Number(horizonDays) })),
                { type: 'number', min: 1, max: 365 },
              ),
            )}
            {field(
              'Buffer after sessions (minutes)',
              input(
                draftAvailability.bufferMinutes,
                (bufferMinutes) => setDraftAvailability((v) => ({ ...v, bufferMinutes: Number(bufferMinutes) })),
                { type: 'number', min: 0, max: 120, step: 30 },
              ),
            )}
          </div>
          {field(
            'Note under the booking calendar',
            input(draftAvailability.note, (note) => setDraftAvailability((v) => ({ ...v, note })), {
              maxLength: 200,
              placeholder: 'Sunday sessions are by appointment only.',
            }),
          )}
          <h3>Weekly hours</h3>
          {days.map((day, index) => {
            const range = draftAvailability.weekdays[index]?.[0]
            return (
              <div className={s.hours} key={day}>
                <span>{day}</span>
                <label>
                  <input
                    type="checkbox"
                    checked={!!range}
                    onChange={(e) =>
                      setDraftAvailability((v) => ({
                        ...v,
                        weekdays: {
                          ...v.weekdays,
                          [index]: e.target.checked ? [{ start: '09:00', end: '17:00' }] : [],
                        },
                      }))
                    }
                  />{' '}
                  Available
                </label>
                {range && (
                  <>
                    <input
                      type="time"
                      step="1800"
                      value={range.start}
                      onChange={(e) =>
                        setDraftAvailability((v) => ({
                          ...v,
                          weekdays: { ...v.weekdays, [index]: [{ ...range, start: e.target.value }] },
                        }))
                      }
                    />
                    <span>to</span>
                    <input
                      type="time"
                      step="1800"
                      value={range.end}
                      onChange={(e) =>
                        setDraftAvailability((v) => ({
                          ...v,
                          weekdays: { ...v.weekdays, [index]: [{ ...range, end: e.target.value }] },
                        }))
                      }
                    />
                  </>
                )}
              </div>
            )
          })}
          <h3>Block off dates</h3>
          <p className={s.hint}>Blocked dates disappear from public availability and show on the calendar.</p>
          <div className={s.inline}>
            <input
              type="date"
              className={s.input}
              onChange={(e) => {
                const date = e.target.value
                if (date && !draftAvailability.blockedDates.includes(date))
                  setDraftAvailability((v) => ({ ...v, blockedDates: [...v.blockedDates, date].sort() }))
                e.target.value = ''
              }}
            />
          </div>
          <div className={s.pills}>
            {draftAvailability.blockedDates.map((date) => (
              <button
                key={date}
                onClick={() =>
                  setDraftAvailability((v) => ({ ...v, blockedDates: v.blockedDates.filter((d) => d !== date) }))
                }
              >
                {date} ×
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
