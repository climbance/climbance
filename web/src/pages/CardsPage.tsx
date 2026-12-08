import {
  CARDS_NONE,
  CARDS_NONE_MATCH,
  CARDS_TITLE,
  CLEAR_THE_FILTER,
  KEPT_CARDS,
  NO_CARD_FILTER,
  OF,
  SEARCH_CARDS,
  SUGGESTED_FOR_YOU,
  cardFilterOf,
  cardFilterParams,
  cardFiltered,
  cardTopic,
  cardsCount,
  keptCards,
  matchingCards,
  topicMenuLabel,
  topicOptions,
  type CardTopic,
  type CardsFilter,
} from '@climb/core'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { api, type ListedCard } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CardGraph } from '@/components/CardGraph'
import { FilterMenu } from '@/components/FilterMenu'
import { GraphViewSwitch } from '@/components/GraphViewSwitch'
import { Loaded } from '@/components/Loaded'
import { CardProgress } from '@/components/OverviewRail'
import { PageHeader } from '@/components/PageHeader'
import { Rail, WideMain } from '@/components/PageFrame'
import { ContinueStudying } from '@/components/ContinueStudying'
import { CardItems } from '@/components/CardItem'
import { CardList } from '@/components/CardList'
import { SectionHeading } from '@/components/SectionHeading'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { catalogueEntries, catalogueNames, catalogueTopics, type CatalogueEntry } from '@/lib/cardCatalogue'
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
  // the search and the topic in the URL, as Problems keeps its filters
  const [params, setParams] = useSearchParams()
  const filter = cardFilterOf(params)
  const [typed, setTyped] = useState(filter.search)
  const entries = catalogueEntries(cards, now)
  if (graph)
    return (
      <>
        <WideMain />
        <CardGraph cards={entries} />
      </>
    )
  const names = catalogueNames(entries)

  function go(next: CardsFilter, replace = false) {
    setParams(cardFilterParams(next, params), { replace })
  }
  // each letter replaces the address, so the way back skips the letters typed
  function search(value: string) {
    setTyped(value)
    go({ ...filter, search: value }, true)
  }

  const shown = matchingCards(entries, filter, now)
  return (
    <>
      <div className="space-y-section">
        <div className="space-y-stack">
          <div role="search" className="flex flex-wrap items-center gap-2">
            <Input
              type="search"
              aria-label={SEARCH_CARDS}
              placeholder={SEARCH_CARDS}
              value={typed}
              onChange={(event) => search(event.target.value)}
              // shares the row with the menu down to 8rem, then the menu wraps
              className="h-8 min-w-32 max-w-80 flex-[1_1_8rem]"
            />
            <FilterMenu
              label={topicMenuLabel(filter.topic)}
              options={topicOptions(cards, filter, now)}
              counted
              onPick={(topic) => go({ ...filter, topic: topic as CardTopic | null })}
            />
          </div>
          {cardFiltered(filter) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-meta font-medium tabular-nums">{cardsCount(shown.length)}</p>
              <Button
                variant="ghost"
                size="compact"
                onClick={() => {
                  setTyped('')
                  go(NO_CARD_FILTER)
                }}
              >
                {CLEAR_THE_FILTER}
              </Button>
            </div>
          )}
          {shown.length === 0 && <p className="text-meta text-muted-foreground">{CARDS_NONE_MATCH}</p>}
        </div>
        {shown.length > 0 && <Sections entries={shown} names={names} />}
      </div>
      {/* every card, whatever the filter, as Overview counts them */}
      <Rail>
        <CardProgress cards={cards} now={now} />
      </Rail>
    </>
  )
}

// the sections in their order, each holding only the cards given, and none
// rendered that holds no card
function Sections({ entries, names }: { entries: CatalogueEntry[]; names: Map<string, string> }) {
  const kept = keptCards(entries)
  const shelf = entries.filter((card) => card.suggestion_rank != null)
    .sort((a, b) => a.suggestion_rank! - b.suggestion_rank!)
  const suggested = new Set(shelf.map((card) => card.slug))
  const remaining = entries.filter((card) => !card.status.started_at && !suggested.has(card.slug))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div className="space-y-section">
      <ContinueStudying entries={entries} names={names} />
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
          {catalogueTopics.map(({ id, name, icon: Icon }) => {
            const group = remaining.filter((card) => cardTopic(card) === id)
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
