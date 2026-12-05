import { useMemo } from 'react'

import {
  ALGORITHMS_MENU,
  BROWSE_TECHNIQUES,
  PICK_ACTION,
  boardView,
  OF,
  BOARD_NONE,
  FILL_NOTE,
  FILL_TITLE,
  FOUNDATIONS,
  JUDGE_NOTE,
  JUDGE_TITLE,
  BOARD_UNTOUCHED,
  BOARD_PRACTISED,
  moduleRows,
  techniqueKnowledge,
  pickView,
  takePick,
  type PickTarget,
} from '@climb/core'
import { Link } from 'react-router'

import { api, type TechniqueRow } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { ContinueStudying } from '@/components/ContinueStudying'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PageSection } from '@/components/PageSection'
import { SectionHeading } from '@/components/SectionHeading'
import { PickList, PickPanel, PickRow } from '@/components/PickRow'
import { useLearner } from '@/knowledge/learner'
import { ModuleRow } from '@/knowledge/ModuleRow'
import { Hero } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { counts } from '@/lib/format'
import { useListScroll } from '@/lib/listScroll'

export function BoardPage() {
  const board = useLoaded((signal) => api.GET('/api/board', { signal }), 'board')
  useListScroll(!!board.data)
  const { board: learnerBoard, now } = useLearner()
  const algorithms = useMemo(() => {
    const all = learnerBoard(null)
    return all && moduleRows(all, now).find((row) => row.c.slug === 'algo')
  }, [learnerBoard, now])
  return (
    <section className="space-y-section">
      <PageHeader title={ALGORITHMS_MENU[0].label} />
      <Loaded of={OF.board} state={board}>
        {(data) => (
          <>
            {data.acted && data.pick ? <BoardPick pick={data.pick} /> : <FirstProblem />}
            <ContinueStudying cards={data.in_progress} overviewTime={now} />
          </>
        )}
      </Loaded>
      <section className="space-y-stack">
        <SectionHeading title="Short drills" />
        <PickPanel>
          <PickRow to="/algorithms/drills/judge" title={JUDGE_TITLE} note={JUDGE_NOTE} stats={[]} />
          <PickRow to="/algorithms/drills/fill" title={FILL_TITLE} note={FILL_NOTE} stats={[]} />
        </PickPanel>
      </section>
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

function FirstProblem() {
  const listed = useLoaded((signal) => api.GET('/api/problems', { signal }), 'first-problem')
  const first = listed.data?.rows[0]
  return (
    <Hero label="Practise next" title={first?.title}>
      {first && <Button asChild size="lg"><Link to={`/algorithms/problems/${encodeURIComponent(first.problem_id)}`}>{PICK_ACTION.problem}</Link></Button>}
      <Button asChild size="lg" variant={first ? 'outline' : 'default'}><Link to="/algorithms/techniques">{BROWSE_TECHNIQUES}</Link></Button>
    </Hero>
  )
}

export function TechniquesPage() {
  const board = useLoaded((signal) => api.GET('/api/board', { signal }), 'board')
  const { catalog, board: learnerBoard } = useLearner()
  const all = useMemo(() => (catalog ? learnerBoard(null) : null), [catalog, learnerBoard])
  const known = (row: TechniqueRow) => (all ? techniqueKnowledge(all, row) : null)
  return (
    <section className="space-y-section">
      <PageHeader title={ALGORITHMS_MENU[1].label} />
      <Loaded of={OF.board} state={board} blank={BOARD_NONE} blankWhen={(one) => one.rows.length === 0}>
        {(data) => {
          const { untouched, practised, foot } = boardView(data, known)
          return (
            <div className="space-y-section">
              {untouched.length > 0 && (
                <PageSection
                  id="untouched"
                  title={BOARD_UNTOUCHED}
                  count={untouched.length}
                  body="rows"
                >
                  {/* names rather than chips: a bordered chip is what the
                      listing's filters are, and these open a technique */}
                  <div className="flex flex-wrap gap-x-5 gap-y-1 px-4 py-3">
                    {untouched.map((row) => (
                      <Link
                        key={row.technique}
                        to={`/algorithms/techniques/${encodeURIComponent(row.technique)}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {row.technique}
                      </Link>
                    ))}
                  </div>
                </PageSection>
              )}

              {practised.length > 0 && (
                <PageSection
                  id="practised"
                  title={BOARD_PRACTISED}
                  count={practised.length}
                  body="rows"
                >
                  <PickList>
                    {practised.map((row) => (
                      <Practised key={row.technique} row={row} known={known(row)} />
                    ))}
                  </PickList>
                </PageSection>
              )}

              {/* the attempts no row holds, on one line under the lists */}
              {foot && <p className="text-meta text-muted-foreground">{foot}</p>}
            </div>
          )
        }}
      </Loaded>
    </section>
  )
}

function Practised({
  row,
  known,
}: {
  row: TechniqueRow
  known: ReturnType<typeof techniqueKnowledge>
}) {
  return (
    <PickRow
      to={`/algorithms/techniques/${encodeURIComponent(row.technique)}`}
      title={row.technique}
      stats={counts(row, known)}
    />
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
