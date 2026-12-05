import { GRAPH_VIEW, CARDS_TITLE, OF, CARDS_NONE } from '@climb/core'
import { GitBranch, List } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'

import { api, type ListedCard } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CardGraph } from '@/components/CardGraph'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { ContinueStudying } from '@/components/ContinueStudying'
import { CardList } from '@/components/CardList'
import { SectionHeading } from '@/components/SectionHeading'
import { catalogueEntries, catalogueNames, catalogueTopics } from '@/lib/cardCatalogue'
import { useListScroll } from '@/lib/listScroll'

const catalogueViews = [
  { id: 'list', label: 'List', to: '/algorithms/cards', icon: List },
  { id: 'graph', label: GRAPH_VIEW, to: '?view=graph', icon: GitBranch },
] as const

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
          <nav aria-label="Catalogue view" className="inline-flex rounded-full border border-[var(--md-sys-color-outline)]">
            {catalogueViews.map(({ id, label, to, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                aria-current={id === view ? 'page' : undefined}
                className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-medium whitespace-nowrap first:rounded-l-full last:rounded-r-full last:border-l last:border-inherit hover:bg-muted focus-visible:z-10 aria-[current=page]:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-secondary-foreground"
              >
                <Icon aria-hidden className="size-4" />
                {label}
              </Link>
            ))}
          </nav>
        )}
      </div>
      <Loaded of={OF.cards} state={cards} blank={CARDS_NONE}>
        {(cards) => <Catalogue cards={cards} graph={view === 'graph'} />}
      </Loaded>
    </section>
  )
}

function Catalogue({ cards, graph }: { cards: ListedCard[]; graph: boolean }) {
  const entries = catalogueEntries(cards)
  if (graph) return <CardGraph cards={entries} />
  const names = catalogueNames(entries)
  const active = entries.filter((card) => card.status.state === 'acquiring' || card.status.state === 'consolidating')
  const shelf = entries.filter((card) => card.suggestion_rank != null)
    .sort((a, b) => a.suggestion_rank! - b.suggestion_rank!)
  const featured = new Set([...active, ...shelf].map((card) => card.slug))
  const remaining = entries.filter((card) => !featured.has(card.slug))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div className="space-y-section">
      <ContinueStudying cards={active} />
      {shelf.length > 0 && (
        <section className="space-y-stack">
          <SectionHeading title="Suggested for you" />
          <CardList cards={shelf} names={names} />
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
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <Icon aria-hidden className="size-5 text-muted-foreground" />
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
