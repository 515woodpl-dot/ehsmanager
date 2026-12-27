// Dates, money and ids, written one way for the whole app.
export const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

const dayText = (iso, month, missing) => {
  if (!iso) return missing
  const d = new Date(iso + 'T00:00:00')
  return isNaN(d) ? iso : d.toLocaleDateString('en-US', { month, day: 'numeric', year: 'numeric' })
}
/** Jul 4, 2026 */
export const fmtDate = (iso) => dayText(iso, 'short', 'TBD')
/** July 4, 2026 */
export const fmtLongDate = (iso, missing = '') => dayText(iso, 'long', missing)
/** 7:00 PM */
export const fmtTime = (time) => {
  if (!time) return ''
  const [h, m] = time.split(':')
  const hour = parseInt(h)
  return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`
}
/** $1,250.00 */
export const fmtMoney = (n) =>
  '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** $1,250: for summaries, where whole dollars read better */
export const fmtDollars = (n) => '$' + Number(n || 0).toLocaleString()
