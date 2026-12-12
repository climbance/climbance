import { useEffect, useMemo, useState } from 'react'

import {
  BROWSE_PROBLEMS,
  PICK_ACTION,
  SECTION_ALGORITHMS,
  SECTION_KNOWLEDGE,
  RETRY,
  OF,
  FOUNDATIONS,
  OPEN_THE_CARD,
  OVERVIEW_FIRST_NOTE,
  START_HERE,
  SUGGESTED_FOR_YOU,
  LOADING,
  allCards,
  overviewSuggestions,
  heroNote,
  firstCard,
  firstVisit,
  overviewRows,
  fundamentalsRow,
  PAUSED,
  QUESTIONS_PASSED,
  pickView,
  takePick,
  type PickTarget,
} from '@climb/core'
import { Link } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CardList } from '@/components/CardList'
import { ContinueStudying } from '@/components/ContinueStudying'
import { Loaded } from '@/components/Loaded'
import { CardProgress, HowItWorks } from '@/components/OverviewRail'
import { Rail } from '@/components/PageFrame'
import { PageHeader } from '@/components/PageHeader'
import { SectionHeading } from '@/components/SectionHeading'
import { PickPanel, PickRow } from '@/components/PickRow'
import { useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { catalogueEntries, catalogueNames, type CatalogueEntry } from '@/lib/cardCatalogue'
import { CARDS_PATH, cardPath } from '@/lib/paths'
import { modulePath } from '@/knowledge/paths'
import { Tag } from '@/components/Tag'
import { Hero } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { useListScroll } from '@/lib/listScroll'

function OfflineBoard({ retry }: { retry: () => void }) {
  const { snapshot, resync } = useKnowledge()
  useEffect(() => {
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [retry])
  return (
    <Hero
      label="Algorithm practice"
      title="Connect to load problems"
      note={snapshot
        ? `You can keep studying in ${SECTION_KNOWLEDGE}. Changes will sync when you reconnect.`
        : 'Connect to save study material for offline use.'}
    >
      {!!snapshot && <Button asChild><Link to="/knowledge">Open {SECTION_KNOWLEDGE}</Link></Button>}
      <Button variant="outline" onClick={() => { retry(); void resync() }}>{RETRY}</Button>
    </Hero>
  )
}

export function BoardPage() {
  const board = useLoaded((signal) => api.GET('/api/board', { signal }), 'board')
  useListScroll(!!board.data)
  const { board: learnerBoard, now } = useLearner()
  const algorithms = useMemo(() => {
    const all = learnerBoard(null)
    const row = all && overviewRows(all, now).find((one) => one.c.slug === 'algo')
    return row ? { row, view: fundamentalsRow(row) } : null
  }, [learnerBoard, now])
  const [shown] = useState(() => Date.now())
  const cards = board.data?.cards ?? []
  const first = !!board.data && firstVisit(cards)
  return (
    <section className="space-y-section">
      <PageHeader title={SECTION_ALGORITHMS} note={first ? OVERVIEW_FIRST_NOTE : undefined} />
      {/* held, so neither the first visit nor the pick lands over the other */}
      {board.unreachable ? (
        <OfflineBoard retry={board.retry} />
      ) : !board.data && !board.error ? (
        <HeroHeld />
      ) : (
        <Loaded of={OF.board} state={board}>
          {(data) => {
            const entries = catalogueEntries(data.cards ?? [], shown)
            const starting = first ? firstCard(entries) : null
            return (
              <>
                {starting ? (
                  <StartHere entry={starting} />
                ) : data.pick ? (
                  <BoardPick pick={data.pick} name={catalogueNames(entries).get(data.pick.card_slug)} />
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
      )}
      {/* after the board, so the lists above never push it down */}
      {board.data && algorithms && (
        <section className="space-y-stack">
          <SectionHeading title={FOUNDATIONS} />
          <PickPanel>
            <PickRow
              to={modulePath(algorithms.row.c.slug, 'board')}
              title={algorithms.view.title}
              badge={algorithms.row.c.paused && <Tag>{PAUSED}</Tag>}
              note={algorithms.view.note}
              stats={algorithms.view.stats}
              progress={
                algorithms.view.progress && { ...algorithms.view.progress, label: QUESTIONS_PASSED }
              }
            />
          </PickPanel>
        </section>
      )}
      {board.data && (
        // last, so a narrow window reads it under the page
        <Rail>{first ? <HowItWorks /> : <CardProgress cards={cards} now={shown} />}</Rail>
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
          // plain text, not a Button: a press's padding and 32px height would
          // pull it in from the list's edge and push the list down
          <Link
            to={CARDS_PATH}
            className="font-medium whitespace-nowrap text-foreground underline-offset-4 hover:underline"
          >
            {allCards(entries.length)}
          </Link>
        }
      />
      <CardList cards={shelf} names={catalogueNames(entries)} />
    </section>
  )
}

// the hero's space while the board loads: `web-app/pages/practice/board/`
function HeroHeld() {
  return (
    <Hero label={LOADING} title={LOADING} note={LOADING} held={LOADING}>
      <Button size="hero" tabIndex={-1}>
        {LOADING}
      </Button>
    </Hero>
  )
}

// the card a first visit starts on, opened and never started from here: its
// page holds the start. Held until its ladder answers, so the note never jumps
function StartHere({ entry }: { entry: CatalogueEntry }) {
  const studied = useLoaded(
    (signal) => api.GET('/api/cards/{slug}', { signal, params: { path: { slug: entry.slug } } }),
    `first-card:${entry.slug}`,
  )
  const note = heroNote(entry.item.summary, studied.data?.rungs ?? null)
  return (
    <Hero
      label={START_HERE}
      title={entry.title}
      held={!studied.data && !studied.error ? LOADING : undefined}
      note={
        <>
          {note.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </>
      }
    >
      <Button asChild size="hero">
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
      {first && (
        <Button asChild size="hero">
          <Link to={`/algorithms/problems/${encodeURIComponent(first.slug)}`}>
            {PICK_ACTION.problem}
          </Link>
        </Button>
      )}
      <Button asChild size="hero" variant={first ? 'outline' : 'default'}>
        <Link to="/algorithms/problems">{BROWSE_PROBLEMS}</Link>
      </Button>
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

function BoardPick({ pick, name }: { pick: Parameters<typeof pickView>[0]; name?: string }) {
  const view = pickView(pick, name)
  return (
    <Hero label="Practise next" title={view.title} note={view.note}>
      <Button asChild size="hero">
        <Link to={pickPath(view.target)} onClick={() => void takePick(api, pick)}>
          {PICK_ACTION[view.target.kind]}
        </Link>
      </Button>
    </Hero>
  )
}
