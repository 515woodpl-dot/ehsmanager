import s from '../styles/BookingAdmin.module.css'

export const field = (label, node) => (
  <label className={s.field}>
    <span>{label}</span>
    {node}
  </label>
)
export const input = (value, onChange, props = {}) => (
  <input className={s.input} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props} />
)
