import { PROBLEM_TABLE_HEADS } from '@climb/core'
import { Check, Dot } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { Tag } from '@/components/Tag'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

// one problem as one table row, wherever a list offers problems: the
// listing, a technique's page, a card's ladder and its probes.
// `web-app/areas.md`, Rows and panels
export type ProblemLine = {
  key: string
  to: string
  title: string
  difficulty: string | null
  status: { mark: 'solved' | 'attempted' | null; label: string } | null
  // the columns between the title and the difficulty, as `heads` names them
  cells: ReactNode[]
}

export function ProblemTable({ heads, rows }: { heads: string[]; rows: ProblemLine[] }) {
  return (
    <div className="overflow-hidden rounded-lg bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-11 w-10 pr-0 pl-4">
              <span className="sr-only">{PROBLEM_TABLE_HEADS.status}</span>
            </TableHead>
            <TableHead className="h-11 px-5">{PROBLEM_TABLE_HEADS.problem}</TableHead>
            {heads.map((head, i) => (
              <TableHead key={head} className={cn('h-11 px-5', i === 0 && 'hidden md:table-cell')}>
                {head}
              </TableHead>
            ))}
            <TableHead className="h-11 px-5">{PROBLEM_TABLE_HEADS.difficulty}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            // the whole row opens the problem: the title's link covers it
            <TableRow key={row.key} className="relative hover:bg-muted/60">
              <TableCell className="w-10 py-3 pr-0 pl-4">
                <Status status={row.status} />
              </TableCell>
              <TableCell className="px-5 py-3 whitespace-normal">
                <Link
                  to={row.to}
                  className="text-body font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-ring"
                >
                  {row.title}
                </Link>
                {/* the first column folds under the title on a narrow screen */}
                <p className="text-meta text-muted-foreground md:hidden">{row.cells[0]}</p>
              </TableCell>
              {row.cells.map((cell, i) => (
                <TableCell
                  key={heads[i]}
                  className={cn(
                    'px-5 py-3 text-meta whitespace-normal text-muted-foreground',
                    i === 0 && 'hidden md:table-cell',
                  )}
                >
                  {cell}
                </TableCell>
              ))}
              <TableCell className="px-5 py-3">
                {row.difficulty && <Difficulty label={row.difficulty} />}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

// the user's record as one mark: solved, attempted, or nothing yet. The
// label is its hover and what a screen reader says
function Status({ status }: { status: ProblemLine['status'] }) {
  if (status === null) return null
  const { mark, label } = status
  if (mark === 'solved')
    return (
      <Check role="img" aria-label={label} className="size-4 text-verdict-passed">
        <title>{label}</title>
      </Check>
    )
  if (mark === 'attempted')
    return (
      <Dot role="img" aria-label={label} className="size-5 text-muted-foreground">
        <title>{label}</title>
      </Dot>
    )
  return <span className="sr-only">{label}</span>
}

// the band as a circle filled to its share: an empty ring, its left half, the
// whole disc
function Difficulty({ label }: { label: string }) {
  return (
    <Tag className="gap-1.5 px-2 py-1">
      <svg aria-hidden viewBox="0 0 16 16" className="size-3.5">
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        {label === 'medium' && <path d="M8 1.75 A6.25 6.25 0 0 0 8 14.25 Z" fill="currentColor" />}
        {label === 'hard' && <circle cx="8" cy="8" r="6.25" fill="currentColor" />}
      </svg>
      {label}
    </Tag>
  )
}
