import { BUILDS_ON, RUNGS_SOLVED, type CardItemView } from '@climb/core'
import { Link } from 'react-router'

import { PickPanel, PickRow } from '@/components/PickRow'
import { ProgressBar } from '@/components/ProgressBar'
import { StepMark } from '@/components/StepStrip'
import { Button } from '@/components/ui/button'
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

export function CardItem({ item, names }: { item: CardItemView; names: Map<string, string> }) {
  const { started } = item
  if (started)
    return (
      <div className="group relative grid min-w-0 gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-accent sm:grid-cols-[minmax(0,1fr)_auto]">
        <Link
          to={cardPath(item.slug)}
          className="font-semibold underline-offset-4 after:absolute after:inset-0 group-hover:underline focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-ring"
        >
          {item.name}
        </Link>
        {started.last && (
          <span className="text-meta text-muted-foreground sm:col-start-2 sm:row-start-1">{started.last}</span>
        )}
        <div className="space-y-1.5 text-meta text-muted-foreground sm:col-span-2">
          <StepMark view={started.steps} />
          {started.line && <p>{started.line}</p>}
          {started.progress && (
            <div className="max-w-44">
              <ProgressBar value={started.progress.solved} total={started.progress.rungs} label={RUNGS_SOLVED} />
            </div>
          )}
          {started.ability && <p className="tabular-nums">{started.ability}</p>}
        </div>
      </div>
    )
  return (
    <PickRow
      to={cardPath(item.slug)}
      title={item.name}
      stats={[]}
      note={<span className="line-clamp-2">{item.summary}</span>}
    >
      {item.requires.length > 0 && (
        // over the row's stretched link, so each name opens its own card
        <div className="relative mt-1 flex flex-wrap items-center gap-x-1 text-meta text-muted-foreground">
          <span>{BUILDS_ON}</span>
          {item.requires.map((slug) => (
            <Button key={slug} asChild variant="ghost" size="sm" className="max-w-full">
              <Link to={cardPath(slug)}>{names.get(slug) ?? slug}</Link>
            </Button>
          ))}
        </div>
      )}
    </PickRow>
  )
}
