import { Fragment } from 'react'
import { BUILDS_ON, type CardItemView } from '@climb/core'
import { Link } from 'react-router'

import { ItemRow } from '@/components/ItemRow'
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

// a card on the shared two-line row: a started card's steps and count, or
// what a card not started holds
export function CardItem({ item, names }: { item: CardItemView; names: Map<string, string> }) {
  const { started } = item
  if (started)
    return (
      <ItemRow
        to={cardPath(item.slug)}
        title={item.name}
        top={<StepMark view={started.steps} />}
        line={started.line}
        bottom={started.count}
      />
    )
  return (
    <ItemRow
      to={cardPath(item.slug)}
      title={item.name}
      top={item.problems}
      line={
        <>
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
        </>
      }
    />
  )
}
