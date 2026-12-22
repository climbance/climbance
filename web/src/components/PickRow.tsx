import { Fragment, type ReactNode } from 'react'
import { Link } from 'react-router'

import { ProgressBar } from '@/components/ProgressBar'
import { cn } from '@/lib/utils'

type Props = {
  // where the row leads; a row naming a record it does not open carries its
  // presses in `aside` instead
  to?: string
  // a row opened in place, such as into a dialog, rather than led away from
  onOpen?: () => void
  title: string
  // before the title: a rung's solved mark
  lead?: ReactNode
  // the badge beside the title: a difficulty, a requiredness, a paused module
  badge?: ReactNode
  // the counts, right-aligned: each a label and its reading
  stats: { label: string; value: ReactNode }[]
  // the lines under the title, such as the techniques a problem carries
  note?: ReactNode
  // a note naming techniques reads in the code font
  mono?: boolean
  // presses beside the counts, such as a module's order
  aside?: ReactNode
  // how far a study has got, as one bar on every row that carries one: a
  // card's rungs solved, a module's questions passed
  progress?: { value: number; total: number; label: string } | null
  // under the note and the bar: a card's trigger and its recall marks
  children?: ReactNode
  // one line in a narrow column, such as a form card's rungs: the lead, the
  // title and `aside` alone, the title wrapping to two lines at most
  dense?: boolean
}

// one pick on a list of picks: a technique on the board, a problem, a module,
// a lesson. The whole row is the link, so the pointer never hunts for the
// title, and the counts read as one cluster rather than as four columns. The
// title's link stretches over the row, so a press in `aside` stays its own
export function PickRow({
  to,
  onOpen,
  title,
  lead,
  badge,
  stats,
  note,
  mono,
  aside,
  progress,
  children,
  dense,
}: Props) {
  if (dense) return <DenseRow to={to} onOpen={onOpen} title={title} lead={lead} aside={aside} />
  const counted = stats.map((stat, i) => (
    <span key={i} className="flex items-baseline gap-1.5">
      <span className="tabular-nums text-foreground">{stat.value}</span>
      {stat.label}
    </span>
  ))
  // a second line under the title takes ItemRow's padding: `web-app/design-system.md`
  const second = note || progress || children
  return (
    <div
      className={cn(
        'group relative flex items-center gap-3 px-inset',
        second ? 'py-3' : stats.length > 0 ? 'py-2 max-sm:py-3' : 'py-2',
        (to || onOpen) && 'transition-colors hover:bg-accent',
      )}
    >
      {lead}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {to ? (
            <Link
              to={to}
              className="font-semibold underline-offset-4 after:absolute after:inset-0 group-hover:underline focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-ring"
            >
              {title}
            </Link>
          ) : onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              className="text-left font-semibold underline-offset-4 after:absolute after:inset-0 group-hover:underline"
            >
              {title}
            </button>
          ) : (
            <span className="font-semibold">{title}</span>
          )}
          {badge}
        </div>
        {/* at phone width the counts read under the title, as the phone's row does */}
        {stats.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-x-4 text-meta text-muted-foreground sm:hidden">
            {counted}
          </span>
        )}
        {note && (
          <span className={cn('mt-1 block text-meta text-muted-foreground', mono && 'font-mono')}>
            {/* a technique breaks between names, never at its own hyphen */}
            {mono && typeof note === 'string'
              ? note.split(' · ').map((name, i) => (
                  <Fragment key={i}>
                    {i > 0 && ' · '}
                    <span className="whitespace-nowrap">{name}</span>
                  </Fragment>
                ))
              : note}
          </span>
        )}
        {progress && (
          <div className="mt-2 max-w-xs">
            <ProgressBar value={progress.value} total={progress.total} label={progress.label} />
          </div>
        )}
        {children}
      </div>
      {stats.length > 0 && (
        <span className="ml-auto flex shrink-0 items-center gap-5 text-meta text-muted-foreground max-sm:hidden">
          {counted}
        </span>
      )}
      {aside && <span className="relative flex shrink-0 gap-1">{aside}</span>}
    </div>
  )
}

// the tags read on the title's first line, aligned by baseline, and the lead
// takes no room when absent, so an unmarked title starts at the row's edge
function DenseRow({ to, onOpen, title, lead, aside }: Pick<Props, 'to' | 'onOpen' | 'title' | 'lead' | 'aside'>) {
  const name = 'text-left sm:line-clamp-2 font-semibold underline-offset-4 after:absolute after:inset-0 group-hover:underline'
  return (
    <div className="group relative flex items-baseline gap-2 py-2">
      {lead && <span className="flex h-6 shrink-0 items-center self-start">{lead}</span>}
      <div className="min-w-0 flex-1">
        {to ? (
          <Link to={to} className={name}>
            {title}
          </Link>
        ) : onOpen ? (
          <button type="button" onClick={onOpen} className={name}>
            {title}
          </button>
        ) : (
          <span className="font-semibold sm:line-clamp-2">{title}</span>
        )}
      </div>
      {aside && <span className="relative flex shrink-0 gap-1">{aside}</span>}
    </div>
  )
}

// the rows of one list, in one bordered panel and divided by a hairline
export function PickPanel({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-lg bg-card">
      {children}
    </div>
  )
}

// the rows alone, for a panel some other part draws, such as a card's section
export function PickList({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-border">{children}</div>
}
