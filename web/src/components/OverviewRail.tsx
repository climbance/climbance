import {
  CARD_COUNTS,
  CARDS_KEPT,
  FOUR_STAGES,
  HOW_IT_WORKS,
  YOUR_CARD_PROGRESS,
  cardCounts,
  stageRows,
} from '@climb/core'

import type { ListedCard } from '@/api/client'
import { Panel, Stat } from '@/components/Panel'
import { ProgressBar } from '@/components/ProgressBar'
import { StepMark } from '@/components/StepStrip'

// Overview's right column, in the panel Problems uses: how a card moves on a
// first visit, then where the cards stand: `web-app/pages/practice/board/`
export function HowItWorks() {
  return (
    <Panel>
      <h2 className="text-title font-semibold">{HOW_IT_WORKS}</h2>
      <p className="text-meta text-muted-foreground">{FOUR_STAGES}</p>
      <ol className="space-y-3 border-t pt-3">
        {stageRows().map((row) => (
          <li key={row.steps.current} className="space-y-1">
            <StepMark view={row.steps} className="font-semibold text-foreground" />
            <p className="text-meta text-muted-foreground">{row.line}</p>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

export function CardProgress({ cards, now }: { cards: ListedCard[]; now: number }) {
  const counts = cardCounts(cards, now)
  const rows: [string, number][] = [
    [CARD_COUNTS.learning, counts.learning],
    [CARD_COUNTS.waiting, counts.waiting],
    [CARD_COUNTS.checking, counts.checking],
    [CARD_COUNTS.notStarted, counts.notStarted],
  ]
  return (
    <Panel>
      <h2 className="text-title font-semibold">{YOUR_CARD_PROGRESS}</h2>
      <Stat value={`${counts.kept} / ${counts.total}`} label={CARDS_KEPT} />
      {counts.total > 0 && <ProgressBar value={counts.kept} total={counts.total} label={CARDS_KEPT} />}
      <dl className="space-y-2 border-t pt-3 text-meta">
        {rows.map(([label, n]) => (
          <div key={label} className="flex justify-between gap-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}
