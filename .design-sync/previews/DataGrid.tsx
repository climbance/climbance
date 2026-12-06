import { useState } from 'react'
import { DataGrid } from 'climbance'

type Problem = {
  id: string
  title: string
  target: string
  techniques: string
  score: number | null
  cases: number
  flags: string
  landed: string
}

const PROBLEMS: Problem[] = [
  { id: '3f9a1c2e', title: 'Koko eating bananas', target: 'lower-bound', techniques: 'binary-search', score: 1480, cases: 24, flags: '', landed: '2 Dec' },
  { id: '8b21d0f4', title: 'Ship parcels within d days', target: 'lower-bound', techniques: 'binary-search, greedy', score: 1720, cases: 31, flags: '', landed: '28 Nov' },
  { id: 'c04e7a93', title: 'Longest window with k distinct', target: 'sliding-window', techniques: 'sliding-window', score: 1610, cases: 19, flags: 'requested', landed: '25 Nov' },
  { id: '51d6be08', title: 'Count islands on a grid', target: 'flood-fill', techniques: 'bfs', score: null, cases: 12, flags: 'retired: copied', landed: '19 Nov' },
  { id: 'e7a3f512', title: 'Cheapest path with one discount', target: 'dijkstra', techniques: 'dijkstra, graphs', score: 1950, cases: 27, flags: '', landed: '14 Nov' },
]

const COLUMNS = [
  { id: 'title', header: 'Title' },
  { id: 'target', header: 'Target' },
  { id: 'techniques', header: 'Techniques' },
  { id: 'score', header: 'Score', sortBy: (one: Problem) => one.score, numeric: true },
  { id: 'cases', header: 'Cases', sortBy: (one: Problem) => one.cases, numeric: true },
  { id: 'flags', header: 'Flags' },
  { id: 'landed', header: 'Landed' },
]

const CELLS = {
  title: { cell: (one: Problem) => one.title, className: 'text-body', grow: true },
  target: { cell: (one: Problem) => one.target, className: 'max-w-32 truncate text-muted-foreground' },
  techniques: { cell: (one: Problem) => one.techniques, className: 'max-w-32 truncate text-muted-foreground' },
  score: { cell: (one: Problem) => (one.score == null ? 'medium' : `${one.score} ± 120`), className: 'whitespace-nowrap text-muted-foreground' },
  cases: { cell: (one: Problem) => one.cases, className: 'text-muted-foreground' },
  flags: { cell: (one: Problem) => one.flags, className: 'max-w-28 truncate' },
  landed: { cell: (one: Problem) => one.landed, className: 'text-muted-foreground' },
}

type Sort = { column: string; order: 'asc' | 'desc' }

function sorted(rows: Problem[], sort: Sort | null) {
  const column = COLUMNS.find((one) => one.id === sort?.column)
  if (!sort || !column?.sortBy) return rows
  const by = column.sortBy
  return [...rows].sort((a, b) => {
    const x = by(a) ?? -Infinity
    const y = by(b) ?? -Infinity
    return sort.order === 'asc' ? x - y : y - x
  })
}

function Browser({ initial, marked }: { initial: Sort | null; marked: string | null }) {
  const [sort, setSort] = useState<Sort | null>(initial)
  const [last, setLast] = useState<string | null>(marked)
  return (
    <DataGrid
      columns={COLUMNS}
      cells={CELLS}
      rows={sorted(PROBLEMS, sort)}
      rowKey={(one: Problem) => one.id}
      marked={last}
      onOpen={setLast}
      sort={sort}
      onSort={setSort}
    />
  )
}

export const SortedByScore = () => <Browser initial={{ column: 'score', order: 'desc' }} marked={null} />

export const RowLastOpened = () => <Browser initial={null} marked="c04e7a93" />
