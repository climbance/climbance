import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

// a small grid of figures: the first column names the row, the rest are counts
export function FigureTable({
  head,
  rows,
}: {
  head: string[]
  rows: { key: string; cells: ReactNode[] }[]
}) {
  const align = (i: number) => (i === 0 ? 'text-left' : 'text-right')
  return (
    <div className="overflow-x-auto rounded-lg bg-card">
      <table className="w-full text-meta">
        {/* the slots put the head on the tint index.css gives a table's head */}
        {head.some(Boolean) && (
          <thead data-slot="table-header">
            <tr data-slot="table-row" className="text-on-primary-container">
              {head.map((cell, i) => (
                <th
                  key={i}
                  className={cn('px-2 py-2 font-normal sm:px-3', align(i))}
                >
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row.key}>
              {row.cells.map((cell, i) => (
                <td
                  key={i}
                  className={cn('px-2 py-1.5 align-top sm:px-3', align(i), i > 0 && 'tabular-nums')}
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
