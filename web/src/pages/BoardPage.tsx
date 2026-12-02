import { useMemo } from 'react'

import {
  ALGORITHMS_FOUNDATIONS,
  ALGORITHMS_MENU,
  BROWSE_TECHNIQUES,
  PICK_ACTION,
  boardView,
  OF,
  BOARD_NONE,
  BOARD_STUDYING,
  FILL_NOTE,
  FILL_TITLE,
  JUDGE_NOTE,
  JUDGE_TITLE,
  BOARD_UNTOUCHED,
  BOARD_PRACTISED,
  techniqueKnowledge,
  pickView,
  takePick,
  type PickTarget,
} from '@climb/core'
import { Link } from 'react-router'

import { api, type TechniqueRow } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CardPanel } from '@/components/CardPanel'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PageSection } from '@/components/PageSection'
import { PickList, PickPanel, PickRow } from '@/components/PickRow'
import { SectionHeading } from '@/components/SectionHeading'
import { useLearner } from '@/knowledge/learner'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { modulePath } from '@/knowledge/paths'
import { counts } from '@/lib/format'

export function BoardPage() {
  const board = useLoaded((signal) => api.GET('/api/board', { signal }), 'board')
  const { catalog } = useLearner()
  return (
    <section className="space-y-section">
      <PageHeader title={ALGORITHMS_MENU[0].label} />
      <Loaded of={OF.board} state={board}>
        {(data) => (
          <>
            {data.acted && data.pick ? <BoardPick pick={data.pick} /> : <FirstProblem />}
            {data.in_progress.length > 0 && (
              <section className="space-y-stack">
                <SectionHeading title={BOARD_STUDYING} count={data.in_progress.length} />
                <CardPanel technique={null} cards={data.in_progress} />
              </section>
            )}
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
      {catalog?.courses.some((c) => c.slug === 'algo') && (
        <PickPanel>
          <PickRow to={modulePath('algo')} title={ALGORITHMS_FOUNDATIONS} stats={[]} />
        </PickPanel>
      )}
    </section>
  )
}

function FirstProblem() {
  const listed = useLoaded((signal) => api.GET('/api/problems', { signal }), 'first-problem')
  const first = listed.data?.rows[0]
  return (
    <section className="space-y-stack">
      <SectionHeading title="Practise next" />
      {first && <p className="font-medium">{first.title}</p>}
      <div className="flex flex-wrap gap-2">
        {first && <Button asChild><Link to={`/algorithms/problems/${encodeURIComponent(first.problem_id)}`}>{PICK_ACTION.problem}</Link></Button>}
        <Button asChild variant={first ? 'outline' : 'default'}><Link to="/algorithms/techniques">{BROWSE_TECHNIQUES}</Link></Button>
      </div>
    </section>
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
    <section className="space-y-stack">
      <SectionHeading title="Practise next" />
      <Panel>
        <p className="font-medium">{view.title}</p>
        <p className="text-meta text-muted-foreground">{view.note}</p>
        <Button asChild>
          <Link to={pickPath(view.target)} onClick={() => void takePick(api, pick)}>
            {PICK_ACTION[view.target.kind]}
          </Link>
        </Button>
      </Panel>
    </section>
  )
}
