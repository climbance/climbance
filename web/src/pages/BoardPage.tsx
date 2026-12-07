import { useMemo, useState } from 'react'

import {
  BROWSE_PROBLEMS,
  PICK_ACTION,
  SECTION_ALGORITHMS,
  OF,
  FOUNDATIONS,
  OFFERS_HEADING,
  OPEN_THE_CARD,
  OVERVIEW_FIRST_NOTE,
  START_HERE,
  SUGGESTED_FOR_YOU,
  LOADING,
  browseAllCards,
  overviewSuggestions,
  easyLine,
  firstCard,
  firstVisit,
  moduleRows,
  offerViews,
  pickView,
  takePick,
  type PickTarget,
  type PickView,
} from '@climb/core'
import { Link } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CardList } from '@/components/CardList'
import { ContinueStudying } from '@/components/ContinueStudying'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { SectionHeading } from '@/components/SectionHeading'
import { PickPanel, PickRow } from '@/components/PickRow'
import { useLearner } from '@/knowledge/learner'
import { catalogueEntries, catalogueNames, type CatalogueEntry } from '@/lib/cardCatalogue'
import { CARDS_PATH, cardPath } from '@/lib/paths'
import { ModuleRow } from '@/knowledge/ModuleRow'
import { Hero } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { useListScroll } from '@/lib/listScroll'

export function BoardPage() {
  const board = useLoaded((signal) => api.GET('/api/board', { signal }), 'board')
  useListScroll(!!board.data)
  const { board: learnerBoard, now } = useLearner()
  const algorithms = useMemo(() => {
    const all = learnerBoard(null)
    return all && moduleRows(all, now).find((row) => row.c.slug === 'algo')
  }, [learnerBoard, now])
  const [shown] = useState(() => Date.now())
  const cards = board.data?.cards ?? []
  const first = !!board.data && firstVisit(cards)
  return (
    <section className="space-y-section">
      <PageHeader title={SECTION_ALGORITHMS} note={first ? OVERVIEW_FIRST_NOTE : undefined} />
      <Loaded of={OF.board} state={board}>
        {(data) => {
          const entries = catalogueEntries(data.cards ?? [], shown)
          const starting = first ? firstCard(entries) : null
          return (
            <>
              {starting ? (
                <StartHere entry={starting} />
              ) : data.pick ? (
                <>
                  <BoardPick pick={data.pick} />
                  <Offers offers={offerViews(data)} />
                </>
              ) : (
                <FirstProblem />
              )}
              <ContinueStudying entries={entries} names={catalogueNames(entries)} />
              <Suggested
                entries={entries}
                hero={starting ? starting.slug : (data.pick?.card_slug ?? null)}
              />
            </>
          )
        }}
      </Loaded>
      {algorithms && (
        <section className="space-y-stack">
          <SectionHeading title={FOUNDATIONS} />
          <PickPanel>
            <ModuleRow row={algorithms} from="board" />
          </PickPanel>
        </section>
      )}
    </section>
  )
}

// the Cards page's suggestions, without the hero's card: the hero already offers it
function Suggested({ entries, hero }: { entries: CatalogueEntry[]; hero: string | null }) {
  const shelf = overviewSuggestions(entries, hero)
  if (!shelf.length) return null
  return (
    <section className="space-y-stack">
      <SectionHeading
        title={SUGGESTED_FOR_YOU}
        aside={
          <Button asChild variant="ghost" size="sm">
            <Link to={CARDS_PATH}>{browseAllCards(entries.length)}</Link>
          </Button>
        }
      />
      <CardList cards={shelf} names={catalogueNames(entries)} />
    </section>
  )
}

// the card a first visit starts on, opened and never started from here: its
// page holds the start. Held until its ladder answers, so the note never jumps
function StartHere({ entry }: { entry: CatalogueEntry }) {
  const studied = useLoaded(
    (signal) => api.GET('/api/cards/{slug}', { signal, params: { path: { slug: entry.slug } } }),
    `first-card:${entry.slug}`,
  )
  const easy = studied.data ? easyLine(studied.data.rungs) : null
  return (
    <Hero
      label={START_HERE}
      title={entry.title}
      held={!studied.data && !studied.error ? LOADING : undefined}
      note={
        <>
          <span className="block">{entry.item.summary}</span>
          {easy && <span className="block">{easy}</span>}
        </>
      }
    >
      <Button asChild size="lg">
        <Link to={cardPath(entry.slug)}>{OPEN_THE_CARD}</Link>
      </Button>
    </Hero>
  )
}

function FirstProblem() {
  const listed = useLoaded((signal) => api.GET('/api/problems', { signal }), 'first-problem')
  const first = listed.data?.rows[0]
  return (
    <Hero label="Practise next" title={first?.title}>
      {first && <Button asChild size="lg"><Link to={`/algorithms/problems/${encodeURIComponent(first.problem_id)}`}>{PICK_ACTION.problem}</Link></Button>}
      <Button asChild size="lg" variant={first ? 'outline' : 'default'}><Link to="/algorithms/problems">{BROWSE_PROBLEMS}</Link></Button>
    </Hero>
  )
}

// a route per target, as the cards list and the card's page open the same acts
function pickPath(target: PickTarget): string {
  const card = encodeURIComponent(target.card)
  if (target.kind === 'recall')
    return `/algorithms/cards/${card}/recall/${encodeURIComponent(target.template)}`
  if (target.kind === 'problem')
    return `/algorithms/problems/${encodeURIComponent(target.problem)}?card=${card}`
  return `/algorithms/cards/${card}`
}

// the offers under the pick, each opening its act as the pick does: `api/pick.md`
function Offers({ offers }: { offers: PickView[] }) {
  if (!offers.length) return null
  return (
    <section className="space-y-stack">
      <SectionHeading title={OFFERS_HEADING} count={offers.length} />
      <PickPanel>
        {offers.map((view) => (
          <PickRow
            key={pickPath(view.target)}
            to={pickPath(view.target)}
            title={view.title}
            note={view.note}
            stats={[]}
          />
        ))}
      </PickPanel>
    </section>
  )
}

function BoardPick({ pick }: { pick: Parameters<typeof pickView>[0] }) {
  const view = pickView(pick)
  return (
    <Hero label="Practise next" title={view.title} note={view.note}>
      <Button asChild size="lg">
        <Link to={pickPath(view.target)} onClick={() => void takePick(api, pick)}>
          {PICK_ACTION[view.target.kind]}
        </Link>
      </Button>
    </Hero>
  )
}
