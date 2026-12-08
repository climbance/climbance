import type { ReactNode } from 'react'
import { Link, type To } from 'react-router'

// one item as two lines on two columns: the title and a right slot, then a
// note and a right slot under it. A long title wraps beside the right slot
// rather than pushing it off the row, and the title's link stretches over the
// row, so a press anywhere on it opens the item. A link inside `note` stays
// its own, over the stretched one. The card list and a module's subtopics
// share it: `web-app/design-system.md`
export function ItemRow({
  to,
  title,
  badge,
  top,
  note,
  bottom,
}: {
  to: To
  title: string
  // beside the title, such as the subtopic Continue starts in
  badge?: ReactNode
  top?: ReactNode
  note: ReactNode
  // under `top`; where absent, `note` takes the row's width
  bottom?: ReactNode
}) {
  const right = 'justify-self-end text-right text-meta text-muted-foreground tabular-nums'
  const name = (
    <Link
      to={to}
      className="font-semibold underline-offset-4 after:absolute after:inset-0 group-hover:underline focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-ring"
    >
      {title}
    </Link>
  )
  return (
    <div className="group relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 px-inset py-3 transition-colors hover:bg-accent">
      {badge ? (
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          {name}
          {badge}
        </span>
      ) : (
        name
      )}
      <span className={right}>{top}</span>
      {bottom === undefined ? (
        <p className="col-span-2 text-meta text-muted-foreground">{note}</p>
      ) : (
        <>
          <p className="text-meta text-muted-foreground">{note}</p>
          <span className={right}>{bottom}</span>
        </>
      )}
    </div>
  )
}
