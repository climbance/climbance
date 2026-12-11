import { attemptsLabel, type ListingRow } from '@climb/core'
import { ArrowRight, Check, Dot } from 'lucide-react'
import type { ReactNode } from 'react'

import { PickList, PickPanel, PickRow } from '@/components/PickRow'
import { Tag } from '@/components/Tag'

// one problem as one pick, wherever a list offers problems: the listing, a
// technique's page, a card's ladder and its probes. `web-app/areas.md`
export type ProblemLine = {
  key: string
  to: string
  title: string
  difficulty: string | null
  status: { mark: 'solved' | 'attempted' | 'next' | null; label: string } | null
  // under the title: the techniques, what a rung covers, or a probe's state
  note?: ReactNode
  // a note naming techniques reads in the code font
  mono?: boolean
  // right of the title, such as whether a rung is required
  stats?: ReactNode[]
  // a tag before the difficulty, such as an optional rung's
  tag?: string
}

// `dense`: one line a row in a narrow column, a form card's rungs or the
// panel's probes. The mark and the tags alone, with no note and no stat
export function ProblemList({ rows, dense }: { rows: ProblemLine[]; dense?: boolean }) {
  if (dense)
    return (
      <PickList>
        {rows.map((row) => (
          <PickRow
            key={row.key}
            dense
            to={row.to}
            title={row.title}
            lead={row.status?.mark ? <Status status={row.status} /> : undefined}
            stats={[]}
            aside={
              (row.tag || row.difficulty) && (
                <>
                  {row.tag && <Tag>{row.tag}</Tag>}
                  {row.difficulty && <Difficulty label={row.difficulty} />}
                </>
              )
            }
          />
        ))}
      </PickList>
    )
  // a list with no difficulty keeps no slot for one
  const graded = rows.some((row) => row.difficulty !== null)
  return (
    <PickPanel>
      {rows.map((row) => (
        <PickRow
          key={row.key}
          to={row.to}
          title={row.title}
          // a fixed slot, so the titles line up whether a row carries a mark
          lead={
            <span className="flex w-5 shrink-0 justify-center">
              <Status status={row.status} />
            </span>
          }
          note={row.note}
          mono={row.mono}
          stats={(row.stats ?? []).map((value) => ({ label: '', value }))}
          // a fixed slot at the right edge, so the difficulties read down one column
          aside={graded ? <span className="w-22">{row.difficulty && <Difficulty label={row.difficulty} />}</span> : undefined}
        />
      ))}
    </PickPanel>
  )
}

// the problems listing's rows: no lead, the record before the difficulty,
// and the techniques under the title where the row shows them.
// `web-app/pages/problems/listing/`
export function ListedProblems({ rows, to }: { rows: ListingRow[]; to: (slug: string) => string }) {
  return (
    <PickPanel>
      {rows.map((row) => (
        <PickRow
          key={row.slug}
          to={to(row.slug)}
          title={row.title}
          note={row.note ?? undefined}
          stats={
            row.record?.kind === 'attempted'
              ? [{ label: attemptsLabel(row.record.attempts), value: row.record.attempts }]
              : []
          }
          aside={
            <>
              {row.record?.kind === 'solved' && (
                <span className="flex items-center">
                  <Check role="img" aria-label="solved" className="size-4 text-verdict-passed">
                    <title>solved</title>
                  </Check>
                </span>
              )}
              <span className="ml-2 w-22">{row.difficulty && <Difficulty label={row.difficulty} />}</span>
            </>
          }
        />
      ))}
    </PickPanel>
  )
}

// the user's record as one mark: solved, attempted, the rung next, or nothing yet. The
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
  if (mark === 'next')
    return (
      <ArrowRight role="img" aria-label={label} className="size-4 text-primary">
        <title>{label}</title>
      </ArrowRight>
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
    <Tag>
      <svg aria-hidden viewBox="0 0 16 16" className="size-3.5">
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        {label === 'medium' && <path d="M8 1.75 A6.25 6.25 0 0 0 8 14.25 Z" fill="currentColor" />}
        {label === 'hard' && <circle cx="8" cy="8" r="6.25" fill="currentColor" />}
      </svg>
      {label}
    </Tag>
  )
}
