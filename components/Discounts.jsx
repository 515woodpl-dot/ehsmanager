import { useState } from 'react'
import { T } from '../lib/tokens'
import { uid } from '../lib/format'
import { money } from '../lib/booking'
import { Modal, Badge, askConfirm } from './UI'
import { field, input } from './BookingFields'
import s from '../styles/BookingAdmin.module.css'

const blankDiscount = {
  name: '',
  code: '',
  kind: 'coupon',
  mode: 'percent',
  amount: 10,
  balance: null,
  uses: 0,
  maxUses: null,
  startsOn: '',
  endsOn: '',
  active: true,
}

export function Discounts({ data, setData, toast }) {
  const [tab, setTab] = useState('coupon')
  const [editing, setEditing] = useState(null)
  const [filter, setFilter] = useState('All')
  const rows = (data.discounts || []).filter(
    (d) => d.kind === tab && (filter === 'All' || (filter === 'Active') === d.active),
  )
  const save = () => {
    const code = editing.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
    if (!editing.name.trim() || !code || !(Number(editing.amount) > 0))
      return toast('Enter a name, code and positive value')
    if (editing.mode === 'percent' && editing.amount > 100) return toast('Percent discount cannot exceed 100')
    if (data.discounts.some((d) => d.id !== editing.id && d.code === code)) return toast('That code already exists')
    if (editing.startsOn && editing.endsOn && editing.startsOn > editing.endsOn)
      return toast('End date must follow start date')
    const row = {
      ...editing,
      id: editing.id || uid(),
      code,
      amount: Number(editing.amount),
      balance: editing.kind === 'gift_card' ? (editing.id ? Number(editing.balance) : Number(editing.amount)) : null,
      maxUses: editing.maxUses ? Number(editing.maxUses) : null,
      mode: editing.kind === 'gift_card' ? 'fixed' : editing.mode,
    }
    setData((v) => ({
      ...v,
      discounts: editing.id ? v.discounts.map((d) => (d.id === editing.id ? row : d)) : [...v.discounts, row],
    }))
    setEditing(null)
    toast('Discount saved')
  }
  return (
    <div>
      <div className={s.heading}>
        <div>
          <h1>Discounts</h1>
          <p>Coupon codes and gift card balances for online booking requests.</p>
        </div>
        <button className={s.primaryButton} onClick={() => setEditing({ ...blankDiscount, kind: tab })}>
          + New {tab === 'coupon' ? 'coupon' : 'gift card'}
        </button>
      </div>
      <div className={s.tabLine}>
        <div className={s.tabs}>
          {[
            ['coupon', 'Coupons'],
            ['gift_card', 'Gift Cards'],
          ].map(([value, label]) => (
            <button key={value} className={tab === value ? s.activeTab : ''} onClick={() => setTab(value)}>
              {label}
            </button>
          ))}
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option>All</option>
          <option>Active</option>
          <option>Inactive</option>
        </select>
      </div>
      <div className={s.list}>
        <div className={s.discountHead}>
          <span>Name</span>
          <span>Code</span>
          <span>Uses</span>
          <span>Active</span>
          <span></span>
        </div>
        {rows.map((d) => (
          <div className={s.discountRow} key={d.id}>
            <div className={s.dName}>
              <strong>{d.name}</strong>
              <small>
                {d.kind === 'gift_card'
                  ? `${money(d.balance)} balance`
                  : d.mode === 'percent'
                    ? `${d.amount}% off`
                    : `${money(d.amount)} off`}
              </small>
            </div>
            <span className={s.dCode}>{d.code}</span>
            <span className={s.dUses}>
              <em>Used </em>
              {d.uses} / {d.maxUses ?? '∞'}
            </span>
            <span className={s.dActive}>
              <Badge type={d.active ? 'confirmed' : 'canceled'} label={d.active ? 'Active' : 'Inactive'} />
            </span>
            <div className={`${s.rowActions} ${s.dActions}`}>
              <button className={s.textButton} onClick={() => setEditing({ ...d })}>
                Edit
              </button>
              <button
                className={s.dangerText}
                onClick={async () => {
                  if (d.kind === 'gift_card' && d.uses > 0) {
                    toast('Used gift cards cannot be deleted')
                    return
                  }
                  if (await askConfirm(`Delete ${d.code}?`)) {
                    setData((v) => ({ ...v, discounts: v.discounts.filter((item) => item.id !== d.id) }))
                    toast('Discount deleted')
                  }
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        {!rows.length && <div className={s.empty}>No {tab === 'coupon' ? 'coupons' : 'gift cards'} yet.</div>}
      </div>
      {editing && (
        <Modal
          title={editing.id ? 'Edit Discount' : `New ${editing.kind === 'coupon' ? 'Coupon' : 'Gift Card'}`}
          onClose={() => setEditing(null)}
          footer={
            <>
              <button style={T.btn} onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button style={T.btnPrimary} onClick={save}>
                Save Discount
              </button>
            </>
          }
        >
          <div className={s.formGrid}>
            {field(
              'Name',
              input(editing.name, (name) => setEditing((v) => ({ ...v, name }))),
            )}
            {field(
              'Code',
              input(editing.code, (code) => setEditing((v) => ({ ...v, code: code.toUpperCase() }))),
            )}
          </div>
          {editing.kind === 'coupon' &&
            field(
              'Type',
              <select
                className={s.input}
                value={editing.mode}
                onChange={(e) => setEditing((v) => ({ ...v, mode: e.target.value }))}
              >
                <option value="percent">Percent off</option>
                <option value="fixed">Fixed amount off</option>
              </select>,
            )}
          <div className={s.formGrid}>
            {field(
              editing.kind === 'gift_card'
                ? 'Initial value (USD)'
                : editing.mode === 'percent'
                  ? 'Percent off'
                  : 'Amount off (USD)',
              input(editing.amount, (amount) => setEditing((v) => ({ ...v, amount: Number(amount) })), {
                type: 'number',
                min: 0.01,
                max: editing.mode === 'percent' && editing.kind === 'coupon' ? 100 : undefined,
                step: '.01',
              }),
            )}
            {field(
              'Maximum uses (optional)',
              input(editing.maxUses, (maxUses) => setEditing((v) => ({ ...v, maxUses })), { type: 'number', min: 1 }),
            )}
          </div>
          <div className={s.formGrid}>
            {field(
              'Start date (optional)',
              input(editing.startsOn, (startsOn) => setEditing((v) => ({ ...v, startsOn })), { type: 'date' }),
            )}
            {field(
              'End date (optional)',
              input(editing.endsOn, (endsOn) => setEditing((v) => ({ ...v, endsOn })), { type: 'date' }),
            )}
          </div>
          <label className={s.checkbox}>
            <input
              type="checkbox"
              checked={editing.active}
              onChange={(e) => setEditing((v) => ({ ...v, active: e.target.checked }))}
            />{' '}
            Active
          </label>
          {editing.kind === 'gift_card' && (
            <p className={s.hint}>
              Gift cards apply to bookings as credits. This page does not sell or take payment for gift cards.
            </p>
          )}
        </Modal>
      )}
    </div>
  )
}
