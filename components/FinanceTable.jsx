// On phones a table with more than two columns becomes one card per row, with each
// amount under its own label. `quiet` marks rows a phone can leave out (empty months).
export function FinanceTable({ head, rows, foot, align, quiet }) {
  const a = (i) => ({ textAlign: align?.[i] || (i === 0 ? 'left' : 'right') })
  return (
    <div className="fin-table-wrap">
      <table className={`fin-table${head.length > 2 ? ' fin-cards' : ''}`}>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} style={a(i)}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className={quiet?.(ri) ? 'fin-quiet' : undefined}>
              {r.map((c, i) => (
                <td key={i} style={a(i)} data-label={head[i]}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr>
              {foot.map((c, i) => (
                <td key={i} style={a(i)} data-label={head[i]}>
                  {c}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
