import { abilityLine, cardNextLine, cardSteps, lastAt, RUNGS_SOLVED } from '@climb/core'
import { useState } from 'react'
import { Link } from 'react-router'

import type { ListedCard } from '@/api/client'
import { ProgressBar } from '@/components/ProgressBar'
import { SectionHeading } from '@/components/SectionHeading'
import { StepMark } from '@/components/StepStrip'
import { cardPath } from '@/lib/paths'

const activity = ({ status }: ListedCard) => status.last_at ?? status.started_at

function reviewHint({ next, recall }: ListedCard['status'], now: number) {
  if (next && Date.parse(next.opens) <= now) {
    if (next.kind === 'recall' && new Date(next.opens).toDateString() === new Date(now).toDateString()) {
      return 'Recall due today'
    }
    return cardNextLine(next, now)
  }
  const failed = recall.filter((form) => form.reading === 'failed').length
  return failed ? `${failed} ${failed === 1 ? 'form' : 'forms'} to revisit` : null
}

export function ContinueStudying({ cards, overviewTime }: { cards: ListedCard[]; overviewTime?: number }) {
  const [now] = useState(() => Date.now())
  if (!cards.length) return null
  const recent = [...cards].sort((a, b) =>
    (Date.parse(activity(b) ?? '') || 0) - (Date.parse(activity(a) ?? '') || 0))

  return (
    <section className="space-y-stack">
      <SectionHeading title="Continue studying" count={cards.length} />
      <ul className="divide-y divide-border rounded-lg bg-card">
        {recent.map((card) => {
          const { ladder } = card.status
          const last = activity(card)
          const hint = overviewTime !== undefined && reviewHint(card.status, overviewTime)
          const ability = abilityLine(card.ability)
          const steps = cardSteps(card.status, overviewTime ?? now)
          return (
            <li key={card.slug} data-card={card.slug}
              className="relative grid min-w-0 gap-x-4 gap-y-1 px-4 py-3 first:rounded-t-lg last:rounded-b-lg hover:bg-accent sm:grid-cols-[minmax(0,1fr)_auto]">
              <h3 className="font-semibold">
                <Link to={cardPath(card.slug)}
                  className="after:absolute after:inset-0 hover:underline focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-ring">
                  {card.title}
                </Link>
              </h3>
              {overviewTime !== undefined && last && (
                <span className="text-meta text-muted-foreground sm:col-start-2 sm:row-start-1">
                  Last studied {lastAt(last, overviewTime)}
                </span>
              )}
              {steps && <StepMark view={steps} className="sm:col-span-2" />}
              {ladder && ladder.rungs > 0 && (
                <div className="max-w-44 space-y-1.5 sm:col-span-2">
                  <p className="text-meta text-muted-foreground">{ladder.solved} of {ladder.rungs} rungs solved</p>
                  <ProgressBar value={ladder.solved} total={ladder.rungs} label={RUNGS_SOLVED} />
                </div>
              )}
              {hint && <p className="text-meta text-muted-foreground first-letter:uppercase sm:col-span-2">{hint}</p>}
              {ability && <p className="text-meta tabular-nums text-muted-foreground sm:col-span-2">{ability}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
