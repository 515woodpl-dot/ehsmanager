import { useState } from 'react'
import { T, C } from '../lib/tokens'
import { Modal, askConfirm } from './UI'
import { FinanceTable } from './FinanceTable'
import { EXPENSE_CATEGORIES, isoDay, madeAndSpent, money, toDate } from '../lib/accounting'

const today = () => isoDay(new Date())
const blankExpense = () => ({ date: today(), amount: '', notes: '', vendor: '', category: 'Other', method: '' })
const shortDay = (iso) =>
  toDate(iso)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) || '—'

/** Adds or changes one expense. The reason is kept in the expense's notes. */
function ExpenseForm({ expense, setData, toast, onClose }) {
  const [form, setForm] = useState(expense ? { ...expense, amount: String(expense.amount) } : blankExpense())
  const [problem, setProblem] = useState('')
  const change = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  const save = (event) => {
    event.preventDefault()
    const amount = Math.round(Number(form.amount) * 100) / 100
    if (!(amount > 0)) return setProblem('Enter how much you spent.')
    if (!form.notes?.trim()) return setProblem('Write what it was for.')
    if (!form.date) return setProblem('Choose the date.')
    const saved = {
      ...form,
      id: form.id || crypto.randomUUID(),
      amount,
      notes: form.notes.trim(),
      vendor: (form.vendor || '').trim(),
    }
    setData((d) => ({
      ...d,
      expenses: expense ? d.expenses.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...(d.expenses || [])],
    }))
    toast(expense ? 'Expense updated' : `${money(amount)} expense added`)
    onClose()
  }

  return (
    <Modal title={expense ? 'Edit expense' : 'Add an expense'} onClose={onClose}>
      <form onSubmit={save}>
        <div style={{ ...T.formRow, gap: '0 12px' }} className="form-row-2">
          <label style={T.formGroup}>
            <span style={T.formLabel}>How much? ($)</span>
            <input
              style={T.formInput}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              autoFocus
              value={form.amount}
              onChange={change('amount')}
            />
          </label>
          <label style={T.formGroup}>
            <span style={T.formLabel}>When?</span>
            <input style={T.formInput} type="date" value={form.date} onChange={change('date')} />
          </label>
        </div>
        <label style={{ ...T.formGroup, display: 'block' }}>
          <span style={T.formLabel}>Reason: what was it for?</span>
          <input
            style={T.formInput}
            maxLength={500}
            placeholder="e.g. New backdrop, website hosting, gas"
            value={form.notes || ''}
            onChange={change('notes')}
          />
        </label>
        <div style={{ ...T.formRow, gap: '0 12px' }} className="form-row-2">
          <label style={T.formGroup}>
            <span style={T.formLabel}>Type of expense</span>
            <select style={T.formInput} value={form.category} onChange={change('category')}>
              {EXPENSE_CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <label style={T.formGroup}>
            <span style={T.formLabel}>Where? (optional)</span>
            <input
              style={T.formInput}
              placeholder="Store or company"
              value={form.vendor || ''}
              onChange={change('vendor')}
            />
          </label>
        </div>
        <label style={{ ...T.formGroup, display: 'block' }}>
          <span style={T.formLabel}>Paid with (optional)</span>
          <input
            style={T.formInput}
            placeholder="Business card, cash…"
            value={form.method || ''}
            onChange={change('method')}
          />
        </label>
        {problem && (
          <p role="alert" style={{ color: C.red, fontSize: 13.5, fontWeight: 500 }}>
            {problem}
          </p>
        )}
        <div style={T.modalFooter}>
          <button type="button" style={T.btn} onClick={onClose}>
            Cancel
          </button>
          <button style={T.btnPrimary}>{expense ? 'Save changes' : 'Add expense'}</button>
        </div>
      </form>
    </Modal>
  )
}

const PERIODS = ['This month', 'Last month', 'This year']

/** Which year and month each period means today. A year has no month. */
function periodDates(period) {
  const now = new Date()
  if (period === 'This year') return { year: now.getFullYear(), month: null }
  const month = new Date(now.getFullYear(), now.getMonth() - (period === 'Last month' ? 1 : 0), 1)
  return { year: month.getFullYear(), month: month.getMonth() }
}

/** The dashboard's answer to "how much did we make, and how much did we spend?" */
export function MoneyCard({ data, setData, toast, setView }) {
  const [period, setPeriod] = useState(PERIODS[0])
  const [adding, setAdding] = useState(false)
  const { year, month } = periodDates(period)
  const { made, spent, fees, tax, kept } = madeAndSpent(data, year, month)
  const largest = Math.max(made, spent, 1)
  const details = [
    fees > 0 && `Spent includes ${money(fees)} in Stripe fees.`,
    tax > 0 && `${money(tax)} of what you made is sales tax you owe, so it is not counted as kept.`,
  ].filter(Boolean)

  return (
    <section className="money-card" aria-label="Money made and spent">
      <div className="money-head">
        <h3>Money</h3>
        <div className="money-periods">
          {PERIODS.map((name) => (
            <button type="button" key={name} aria-pressed={period === name} onClick={() => setPeriod(name)}>
              {name}
            </button>
          ))}
        </div>
        {data.expensesReady && (
          <button type="button" style={T.btnPrimary} onClick={() => setAdding(true)}>
            + Add expense
          </button>
        )}
      </div>
      <div className="money-rows">
        <div className="money-row money-made">
          <span>Made</span>
          <div>
            <i style={{ width: `${(Math.max(0, made) / largest) * 100}%` }} />
          </div>
          <strong>{money(made)}</strong>
        </div>
        <div className="money-row money-spent">
          <span>Spent</span>
          <div>
            <i style={{ width: `${(spent / largest) * 100}%` }} />
          </div>
          <strong>{money(spent)}</strong>
        </div>
      </div>
      <div className={`money-kept${kept < 0 ? ' money-loss' : ''}`}>
        <span>{kept < 0 ? 'You spent more than you made' : 'You kept'}</span>
        <strong>{money(Math.abs(kept))}</strong>
        <button type="button" onClick={() => setView('finances')}>
          See details
        </button>
      </div>
      {details.length > 0 && <p>{details.join(' ')}</p>}
      {adding && <ExpenseForm setData={setData} toast={toast} onClose={() => setAdding(false)} />}
    </section>
  )
}

/** The Expenses tab of Finances: everything spent in the chosen year. */
export function ExpensesTab({ s, ready, setData, toast, onExport }) {
  const [form, setForm] = useState(null) // { expense } while the form is open
  if (!ready)
    return (
      <div className="fin-note">
        To log expenses, run <code>pibase-migration-005-accounting.sql</code> once in PIBASE → SQL Editor, then reload.
      </div>
    )

  const remove = async (x) => {
    if (!(await askConfirm(`Delete the ${money(x.amount)} expense${x.notes ? ` for ${x.notes}` : ''}?`))) return
    setData((d) => ({ ...d, expenses: d.expenses.filter((e) => e.id !== x.id) }))
    toast('Expense deleted')
  }
  const newestFirst = [...s.expenses].sort((a, b) => (b.date || '').localeCompare(a.date || ''))

  return (
    <div style={T.card}>
      <div className="fin-toolbar">
        <button style={T.btnPrimary} onClick={() => setForm({})}>
          + Add expense
        </button>
        <button style={T.btn} onClick={onExport}>
          Export CSV
        </button>
      </div>
      {newestFirst.length === 0 ? (
        <div style={{ color: C.muted, padding: '24px 0', textAlign: 'center' }}>
          No expenses in {s.year} yet. Add what you spend, and Finances shows what you really keep.
        </div>
      ) : (
        <FinanceTable
          head={['Reason', 'Date', 'Type', 'Where', 'Amount', '']}
          align={['left', 'left', 'left', 'left', 'right', 'right']}
          rows={newestFirst.map((x) => [
            x.notes || x.vendor || x.category,
            shortDay(x.date),
            x.category,
            x.vendor || '—',
            money(x.amount),
            <span key="actions" style={{ whiteSpace: 'nowrap' }}>
              <button style={T.btnGhost} onClick={() => setForm({ expense: x })}>
                Edit
              </button>
              <button style={{ ...T.btnGhost, color: C.red }} onClick={() => remove(x)}>
                Delete
              </button>
            </span>,
          ])}
          foot={['Total', '', '', '', money(s.totals.expenses), '']}
        />
      )}
      {s.totals.fees > 0 && (
        <div className="fin-help">
          Stripe fees ({money(s.totals.fees)}) are counted automatically. Don&apos;t add them here.
        </div>
      )}
      {form && <ExpenseForm expense={form.expense} setData={setData} toast={toast} onClose={() => setForm(null)} />}
    </div>
  )
}
