import { Fragment } from 'react'
import { BUILDS_ON, type CardItemView } from '@climb/core'
import { Link } from 'react-router'

import { PickPanel } from '@/components/PickRow'
import { StepMark } from '@/components/StepStrip'
import { cardPath } from '@/lib/paths'

// one card as one row, the same on Overview and Cards: `web-app/pages/cards/cards/`
export function CardItems({ items, names }: { items: CardItemView[]; names: Map<string, string> }) {
  return (
    <PickPanel>
      {items.map((item) => (
        <CardItem key={item.slug} item={item} names={names} />
      ))}
    </PickPanel>
  )
}

// two lines on two columns: the text, and a right slot that a long name wraps
// beside rather than pushes off the row
export function CardItem({ item, names }: { item: CardItemView; names: Map<string, string> }) {
  const { started } = item
  const right = 'justify-self-end text-right text-meta text-muted-foreground tabular-nums'
  return (
    <div className="group relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-accent">
      <Link
        to={cardPath(item.slug)}
        className="font-semibold underline-offset-4 after:absolute after:inset-0 group-hover:underline focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-ring"
      >
        {item.name}
      </Link>
      {started ? (
        <>
          <StepMark view={started.steps} className="justify-self-end" />
          <p className="text-meta text-muted-foreground">{started.line}</p>
          <span className={right}>{started.count}</span>
        </>
      ) : (
        <>
          <span className={right}>{item.problems}</span>
          <p className="col-span-2 text-meta text-muted-foreground">
            {item.summary}
            {item.requires.length > 0 && (
              <>
                {` · ${BUILDS_ON} `}
                {item.requires.map((slug, i) => (
                  <Fragment key={slug}>
                    {i > 0 && ', '}
                    {/* over the row's stretched link, so each name opens its own card */}
                    <Link
                      to={cardPath(slug)}
                      className="relative font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {names.get(slug) ?? slug}
                    </Link>
                  </Fragment>
                ))}
              </>
            )}
          </p>
        </>
      )}
    </div>
  )
}
