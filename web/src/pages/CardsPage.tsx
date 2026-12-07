import { CARDS_TITLE, OF, CARDS_NONE, KEPT_CARDS, SUGGESTED_FOR_YOU, keptCards } from '@climb/core'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { api, type ListedCard } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CardGraph } from '@/components/CardGraph'
import { GraphViewSwitch } from '@/components/GraphViewSwitch'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { ContinueStudying } from '@/components/ContinueStudying'
import { CardItems } from '@/components/CardItem'
import { CardList } from '@/components/CardList'
import { SectionHeading } from '@/components/SectionHeading'
import { catalogueEntries, catalogueNames, catalogueTopics } from '@/lib/cardCatalogue'
import { useListScroll } from '@/lib/listScroll'

export function CardsPage() {
  const cards = useLoaded((signal) => api.GET('/api/cards', { signal }), 'cards')
  useListScroll(!!cards.data)
  const [params] = useSearchParams()
  const requested = params.get('view')
  const view = requested === 'graph' || requested === 'prerequisites' ? 'graph' : 'list'

  return (
    <section className="space-y-section">
      <div className="flex flex-wrap items-center justify-between gap-x-stack gap-y-2">
        <PageHeader title={CARDS_TITLE} />
        {!!cards.data?.length && (
          <GraphViewSwitch label="Catalogue view" listLabel="List" listTo="/algorithms/cards"
            graphTo="?view=graph" graph={view === 'graph'} />
        )}
      </div>
      <Loaded of={OF.cards} state={cards} blank={CARDS_NONE}>
        {(cards) => <Catalogue cards={cards} graph={view === 'graph'} />}
      </Loaded>
    </section>
  )
}

function Catalogue({ cards, graph }: { cards: ListedCard[]; graph: boolean }) {
  const [now] = useState(() => Date.now())
  const entries = catalogueEntries(cards, now)
  if (graph) return <CardGraph cards={entries} />
  const names = catalogueNames(entries)
  const kept = keptCards(entries)
  const shelf = entries.filter((card) => card.suggestion_rank != null)
    .sort((a, b) => a.suggestion_rank! - b.suggestion_rank!)
  const suggested = new Set(shelf.map((card) => card.slug))
  const remaining = entries.filter((card) => !card.status.started_at && !suggested.has(card.slug))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div className="space-y-section">
      <ContinueStudying entries={entries} names={names} kept={false} />
      {shelf.length > 0 && (
        <section className="space-y-stack">
          <SectionHeading title={SUGGESTED_FOR_YOU} />
          <CardList cards={shelf} names={names} />
        </section>
      )}
      {kept.length > 0 && (
        <section className="space-y-stack">
          <SectionHeading title={KEPT_CARDS} count={kept.length} />
          <CardItems items={kept.map((one) => one.item)} names={names} />
        </section>
      )}
      {remaining.length > 0 && (
        <section className="space-y-6">
          <SectionHeading title="Explore more" />
          {Object.entries(catalogueTopics).map(([id, { name, icon: Icon }]) => {
            const group = remaining.filter((card) => (card.topic_id ?? 'other') === id)
            if (!group.length) return null
            return (
              <section key={id} className="space-y-2">
                <SectionHeading sub count={group.length} title={
                  // baseline, so the count beside it reads on the name's
                  // baseline; centred, the icon's bottom edge set the baseline
                  <span className="inline-flex items-baseline gap-2 font-semibold">
                    <Icon aria-hidden className="size-5 self-center text-muted-foreground" />
                    {name}
                  </span>
                } />
                <CardList cards={group} names={names} />
              </section>
            )
          })}
        </section>
      )}
    </div>
  )
}
