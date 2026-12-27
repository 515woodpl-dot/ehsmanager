import { useRef, useEffect } from 'react'
import { T, C } from '../lib/tokens'
import { fmtDate, fmtDollars } from '../lib/format'
import { invoiceLabel } from '../lib/invoices'
import { paymentLedger } from '../lib/accounting'
import { Badge } from './UI'

// Money received in each of the last six months, refunds taken off.
function buildRevenueByMonth(data) {
  const now = new Date()
  const payments = paymentLedger(data)
  return [5, 4, 3, 2, 1, 0].map((monthsAgo) => {
    const month = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1)
    const received = payments.filter(
      ({ date }) => date?.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth(),
    )
    return {
      label: month.toLocaleDateString('en-US', { month: 'short' }),
      value: received.reduce((sum, payment) => sum + payment.amount, 0),
    }
  })
}

function buildSessionTypeBreakdown(clients, sessionTypes) {
  return (sessionTypes || [])
    .map((t) => ({
      label: t,
      value: clients.filter((c) => !c.archived && c.type === t).length,
    }))
    .filter((x) => x.value > 0)
}

const sessionTypePastels = ['#C8687A', '#6F9C84', '#D3A24C', '#6E8FC4', '#9A74B5', '#E39A98', '#5F9EA0']

export function Analytics({ data }) {
  const canvasRef = useRef()
  const barRef = useRef()
  const typeRef = useRef()

  // Compute real data outside effect so we can use it in deps
  const revenueData = buildRevenueByMonth(data)
  const stageData = { stages: data.stages || [], clients: data.clients }
  const typeData = buildSessionTypeBreakdown(data.clients, data.sessionTypes)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const charts = []
    let closed = false // the page can close, or its numbers change, before the chart code arrives
    import('chart.js/auto').then(({ default: Chart }) => {
      if (closed) return
      const gridColor = C.border
      const baseOpts = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: C.text,
            titleColor: '#fff',
            bodyColor: 'rgba(255,255,255,0.7)',
            padding: 10,
            cornerRadius: 8,
          },
        },
      }

      // Revenue trend: payments by the month they came in
      if (canvasRef.current) {
        charts.push(
          new Chart(canvasRef.current, {
            type: 'line',
            data: {
              labels: revenueData.map((m) => m.label),
              datasets: [
                {
                  data: revenueData.map((m) => m.value),
                  borderColor: C.brand,
                  backgroundColor: 'rgba(173,74,92,0.12)',
                  fill: true,
                  tension: 0.4,
                  borderWidth: 1.5,
                  pointBackgroundColor: C.brand,
                  pointRadius: 3,
                },
              ],
            },
            options: {
              ...baseOpts,
              scales: {
                y: {
                  grid: { color: gridColor },
                  border: { display: false },
                  ticks: {
                    color: C.muted,
                    callback: (v) => (v >= 1000 ? '$' + (v / 1000).toFixed(1) + 'k' : '$' + v),
                    font: { size: 11 },
                  },
                  beginAtZero: true,
                },
                x: {
                  grid: { display: false },
                  border: { display: false },
                  ticks: { color: C.muted, font: { size: 11 } },
                },
              },
            },
          }),
        )
      }

      // Clients by stage — real pipeline data
      if (barRef.current) {
        const stages = stageData.stages
        const vals = stages.map((s) => stageData.clients.filter((c) => c.status === s.id && !c.archived).length)
        charts.push(
          new Chart(barRef.current, {
            type: 'bar',
            data: {
              labels: stages.map((s) => s.label),
              datasets: [{ data: vals, backgroundColor: C.blush, borderRadius: 6, barThickness: 28 }],
            },
            options: {
              ...baseOpts,
              scales: {
                y: {
                  grid: { color: gridColor },
                  border: { display: false },
                  ticks: { color: C.muted, font: { size: 11 }, stepSize: 1 },
                  beginAtZero: true,
                },
                x: {
                  grid: { display: false },
                  border: { display: false },
                  ticks: { color: C.muted, font: { size: 11 } },
                },
              },
            },
          }),
        )
      }

      // Session types breakdown — doughnut
      if (typeRef.current && typeData.length > 0) {
        charts.push(
          new Chart(typeRef.current, {
            type: 'doughnut',
            data: {
              labels: typeData.map((t) => t.label),
              datasets: [
                {
                  data: typeData.map((t) => t.value),
                  backgroundColor: typeData.map((_, i) => sessionTypePastels[i % sessionTypePastels.length]),
                  borderColor: '#fff',
                  borderWidth: 2,
                  hoverOffset: 4,
                },
              ],
            },
            options: {
              ...baseOpts,
              cutout: '68%',
              plugins: {
                ...baseOpts.plugins,
                legend: {
                  display: true,
                  position: 'bottom',
                  labels: { color: C.muted, font: { size: 11 }, boxWidth: 10, padding: 12 },
                },
              },
            },
          }),
        )
      }
    })
    return () => {
      closed = true
      charts.forEach((ch) => ch.destroy())
    }
  }, [data.invoices, data.clients, data.stages, data.sessionTypes])

  const totalRevenue = data.invoices.reduce((s, i) => s + (i.paid || 0), 0)
  const outstanding = data.invoices.reduce((s, i) => s + (i.amount - (i.paid || 0)), 0)
  const activeClients = data.clients.filter((c) => !c.archived)
  const avg = data.invoices.length
    ? Math.round(data.invoices.reduce((s, i) => s + i.amount, 0) / data.invoices.length)
    : 0
  const inquiryClients = activeClients.filter((c) => c.status === 'inquiry')
  const bookedClients = activeClients.filter((c) => c.status !== 'inquiry')
  const conv = activeClients.length ? Math.round((bookedClients.length / activeClients.length) * 100) : 0
  const paidInvoices = data.invoices.filter((i) => i.status === 'paid').length
  const now = new Date()
  const inThirtyDays = new Date(now.getTime() + 30 * 86400000)
  const upcomingThirty = data.bookings.filter((b) => {
    const date = new Date(`${b.date}T12:00:00`)
    return b.status !== 'canceled' && date >= now && date <= inThirtyDays
  }).length

  return (
    <div>
      <div
        style={{ ...T.metricStrip, gridTemplateColumns: 'repeat(4,1fr)', marginBottom: 20 }}
        className="metric-strip"
      >
        {[
          { label: 'Total collected', value: fmtDollars(totalRevenue), sub: `${paidInvoices} paid invoices` },
          {
            label: 'Outstanding',
            value: fmtDollars(outstanding),
            sub: `${data.invoices.filter((i) => i.status !== 'paid').length} open`,
          },
          { label: 'Avg invoice value', value: fmtDollars(avg), sub: `${data.invoices.length} invoices` },
          {
            label: 'Conversion rate',
            value: conv + '%',
            sub: `${bookedClients.length} booked · ${inquiryClients.length} inquiries`,
          },
        ].map((m, i) => (
          <div key={m.label} style={T.metricCell(i === 3)}>
            <div style={T.metricLabel}>{m.label}</div>
            <div className="metric-value" style={T.metricValue}>
              {m.value}
            </div>
            {m.sub && <div style={T.metricSub}>{m.sub}</div>}
          </div>
        ))}
      </div>
      <div
        style={{
          ...T.cardSm,
          marginBottom: 16,
          display: 'flex',
          justifyContent: 'space-between',
          gap: 16,
          alignItems: 'center',
        }}
      >
        <div>
          <strong>{upcomingThirty}</strong> session{upcomingThirty === 1 ? '' : 's'} scheduled in the next 30 days
        </div>
        <div style={{ color: C.muted, fontSize: 12 }}>
          {activeClients.length} active clients · {data.bookings.filter((b) => b.status === 'canceled').length} canceled
          sessions
        </div>
      </div>
      <div
        style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 16, marginBottom: 16 }}
        className="two-col-grid"
      >
        <div style={T.card}>
          <div style={{ fontWeight: 500, fontSize: 14, marginBottom: 4 }}>Revenue collected</div>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 18 }}>Payments received · last 6 months</div>
          <div style={{ height: 230 }}>
            <canvas ref={canvasRef} />
          </div>
        </div>
        <div style={T.card}>
          <div style={{ fontWeight: 500, fontSize: 14, marginBottom: 4 }}>Clients by stage</div>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 18 }}>Current pipeline</div>
          <div style={{ height: 230 }}>
            <canvas ref={barRef} />
          </div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 16 }} className="two-col-grid">
        <div style={T.card}>
          <div style={{ fontWeight: 500, fontSize: 14, marginBottom: 4 }}>Session types</div>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 18 }}>Active clients</div>
          <div style={{ height: 200 }}>
            {typeData.length > 0 ? (
              <canvas ref={typeRef} />
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  color: C.faint,
                  fontSize: 13,
                }}
              >
                No client data yet
              </div>
            )}
          </div>
        </div>
        <div style={T.card}>
          <div style={{ fontWeight: 500, fontSize: 14, marginBottom: 16 }}>Invoice breakdown</div>
          {data.invoices.length === 0 ? (
            <div style={{ color: C.faint, fontSize: 13 }}>No invoices yet</div>
          ) : (
            data.invoices.map((inv, i, arr) => (
              <div
                key={inv.id}
                style={{ ...T.dataRow, borderBottom: i === arr.length - 1 ? 'none' : `1px solid ${C.border}` }}
              >
                <div>
                  <div style={{ fontWeight: 500, fontSize: 13.5 }}>{inv.client}</div>
                  <div style={{ fontSize: 12, color: C.muted }}>
                    {invoiceLabel(inv)} · Due {fmtDate(inv.due)}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 500, fontSize: 13.5 }}>{fmtDollars(inv.amount)}</div>
                  <Badge type={inv.status} label={inv.status} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
