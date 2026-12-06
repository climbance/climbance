import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

// a small grid of figures: the first column names the row, the rest are
// counts, or with `text` values read in the code font, such as a system's output
export function FigureTable({
  head,
  rows,
  text = false,
}: {
  head: string[]
  rows: { key: string; cells: ReactNode[] }[]
  text?: boolean
}) {
  const align = (i: number) => (i === 0 || text ? 'text-left' : 'text-right')
  return (
    <div className="overflow-x-auto rounded-lg bg-card">
      <table className="w-full text-meta">
        {/* the slots put the head on the tint index.css gives a table's head */}
        <thead data-slot="table-header">
          <tr data-slot="table-row" className="text-on-primary-container">
            {head.map((cell, i) => (
              <th
                key={i}
                className={cn('px-3 py-2 font-normal', align(i))}
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row.key}>
              {row.cells.map((cell, i) => (
                <td
                  key={i}
                  className={cn('px-3 py-1.5 align-top', align(i), i > 0 && (text ? 'font-mono' : 'tabular-nums'))}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
