import { Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'

import {
  AI_DRILL_KINDS,
  AI_ENGINEERING_MENU,
  baselineStop,
  delayedStop,
  delayedOffer,
  delayedPlan,
  continuePlan,
  DELAYED_LATER,
  type ExamPlan,
  type SessionRecord,
  BASELINE_SKIP,
  BASELINE_TAKE,
  PLACEMENT_SKIP,
  PLACEMENT_TAKE,
  placementStop,
  lessonStopNote,
  queueLine,
  queueSummary,
  queueTitle,
  questionHead,
  queueStart,
  type QueueMode,
  type AttemptRecord,
  type Catalog,
  type DrillScope,
  type LessonItem,
  QueueRun,
  type QueueSource,
  type Result,
  ASK_NEXT,
  LESSON_STOP_LATER,
  LESSON_STOP_READ,
  QUEUE_ANSWERED,
  QUEUE_DONE,
  QUEUE_RAISE,
  QUEUE_STOP,
  queueLeft,
  OF,
  lessonStopKicker,
  lessonRead,
} from '@climb/core'

import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Ask } from '@/knowledge/Ask'
import { linesOf, loadedFrom, useKnowledge } from '@/knowledge/context'
import { filteredScope } from '@/knowledge/filtered'
import { modulePath } from '@/knowledge/paths'
import { useLearner } from '@/knowledge/learner'
import { LessonOver, type Reading } from '@/knowledge/LessonOver'
import { ExamRunning } from '@/pages/ExamPage'

// the wire's names, which a stint stores: the filtered queue is `drill` on the wire

const HOME = '/knowledge'

// the query names the queue, and a reload starts one of the same mode again:
// `web-app/pages/knowledge/queue/`
export function QueuePage({ aiDrills = false }: { aiDrills?: boolean }) {
  const [params] = useSearchParams()
  const named = params.get('mode')
  const mode: QueueMode = named === 'review' ? 'review' : named === 'filtered' ? 'drill' : 'next'
  const learner = useLearner()
  const k = useKnowledge()
  const back = aiDrills ? AI_ENGINEERING_MENU[2].href : HOME
  const kind = params.get('kind')
  if (aiDrills && (
    mode !== 'drill' || params.get('module') !== 'ai-eng'
    || !AI_DRILL_KINDS.some((allowed) => allowed === kind)
  )) {
    return <Navigate to={back} replace />
  }
  if (!learner.ready || !learner.catalog)
    return (
      <section className="space-y-section">
        <PageHeader title={queueTitle(mode)} />
        <Loaded of={OF.queue} state={loadedFrom(k, undefined)}>
          {() => null}
        </Loaded>
      </section>
    )
  if (!aiDrills && params.get('delayed') === 'outside') return <OutsideDelayed learner={learner} />
  const scope = mode === 'drill' ? filteredScope(params, learner.catalog) : null
  // AI drills require the kind to survive filtering against the released catalog.
  if (mode === 'drill' && (!scope || (aiDrills && !scope.kind))) return <Navigate to={back} replace />
  return (
    <Running
      key={params.toString()}
      mode={mode}
      back={!aiDrills && scope ? modulePath(scope.course) : back}
      scope={scope}
      catalog={learner.catalog}
      learner={learner}
    />
  )
}

type Learner = ReturnType<typeof useLearner>

function OutsideDelayed({ learner }: { learner: Learner }) {
  const k = useKnowledge()
  const navigate = useNavigate()
  const [plan] = useState(() => {
    const next = continuePlan(learner.board, learner.focus, null, learner.newLimit)
    const offer = next && delayedOffer(
      next.b, next.queue, linesOf<SessionRecord>(k.records, 'session'), learner.now, true,
    )
    return offer ? delayedPlan(offer) : null
  })
  if (!plan || !learner.catalog) return <Navigate to={HOME} replace />
  return <ExamRunning plan={plan} catalog={learner.catalog} back={() => navigate(HOME, { replace: true })} />
}

type RunningProps = {
  back: string
  mode: QueueMode
  scope: DrillScope | null
  catalog: Catalog
  learner: Learner
}

function Running({ mode, back, scope, catalog, learner }: RunningProps) {
  const k = useKnowledge()
  const navigate = useNavigate()
  const held = (): QueueSource => ({
    catalog,
    attempts: linesOf<AttemptRecord>(k.records, 'attempt'),
    sessions: linesOf<SessionRecord>(k.records, 'session'),
  })
  // fixed when the queue starts: a raise moves its limit, and the picks read the log as it grows
  const [run] = useState(() => {
    const start = queueStart(mode, scope, learner)
    return start && new QueueRun(start.queue, mode, start.course, start.include, held())
  })
  const [, rerender] = useState(0)
  // a lesson read over the queue: the stop's and an answer's lesson links open it
  const [lessonOpen, setLessonOpen] = useState<Reading>(null)
  // the test or the placement taken at a stop, run through the exam's screen
  const [testing, setTesting] = useState<ExamPlan | null>(null)
  const changed = () => rerender((n) => n + 1)

  // leaving through the navigation stores the stint too. The cleanup reads
  // the latest `add`, which changes with every record the copy takes
  const store = useRef(k)
  useEffect(() => {
    store.current = k
  })
  useEffect(
    () => () => {
      const stint = run?.end()
      if (stint) void store.current.add('session', stint)
    },
    [run],
  )

  function end() {
    const stint = run?.end()
    if (stint) void k.add('session', stint)
  }

  function onAnswered(r: Result) {
    if (!run) return
    void k.add('attempt', run.answer(r))
    changed()
  }

  function next() {
    run?.next(held())
    if (run?.done) end()
    changed()
  }

  function stop() {
    run?.stop()
    end()
    changed()
  }

  function skipTest() {
    const skip = run?.skipBaseline()
    if (!skip || !run) return
    void k.add('session', skip)
    // the skip is read before the copy holds it, so the stop is not offered again
    run.next({ ...held(), sessions: [...held().sessions!, skip] })
    changed()
  }

  function skipPlacement() {
    const skip = run?.skipPlacement()
    if (!skip || !run) return
    void k.add('session', skip)
    run.next({ ...held(), sessions: [...held().sessions!, skip] })
    changed()
  }

  function testDone() {
    setTesting(null)
    next()
  }

  function moreNew() {
    if (!run) return
    // today's limit, so the home and the next queue count the raise too
    void k.add('raise', run.raise(held()))
    changed()
  }

  const reading = run?.reading(held(), learner.now)
  const left = reading?.left ?? queueLine({ reviews: 0, learning: 0, newLeft: 0 })
  const current = run?.current ?? null
  const done = run?.done ?? true
  const results = run?.results ?? []
  const score = run?.score ?? 0
  const course =
    current && 'q' in current ? catalog.courses.find((c) => c.slug === current.q.course) : undefined

  if (testing) return <ExamRunning plan={testing} catalog={catalog} back={testDone} />

  return (
    <section className="space-y-section">
      <PageHeader
        title={done ? QUEUE_DONE : queueTitle(mode)}
        aside={
          <>
            <span className="text-meta tabular-nums">
              {score}/{results.length}
            </span>
            {!done && (
              <Button variant="outline" size="sm" onClick={stop}>
                <X />
                {QUEUE_STOP}
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-stack text-meta text-muted-foreground">
        <span className="flex-1">{left}</span>
        {/* an ended queue offers it too: the raise starts the queue again, as on the phone */}
        {reading?.raise && (
          <Button variant="outline" size="sm" onClick={moreNew}>
            <Plus />
            {QUEUE_RAISE}
          </Button>
        )}
      </div>

      {!done && current && 'delayed' in current ? (
        <TestStop
          stop={delayedStop(current.delayed, run?.delayedPlan?.questions.length ?? 0)}
          take={BASELINE_TAKE}
          onTake={() => setTesting(run?.delayedPlan ?? null)}
          other={DELAYED_LATER}
          onOther={next}
        />
      ) : !done && current && 'placement' in current ? (
        <TestStop
          stop={placementStop(current.placement)}
          take={PLACEMENT_TAKE}
          onTake={() => setTesting(run?.placementPlan ?? null)}
          other={PLACEMENT_SKIP}
          onOther={skipPlacement}
        />
      ) : !done && current && 'baseline' in current ? (
        <TestStop
          stop={baselineStop(current.baseline, run?.baselinePlan?.questions.length ?? 0)}
          take={BASELINE_TAKE}
          onTake={() => setTesting(run?.baselinePlan ?? null)}
          other={BASELINE_SKIP}
          onOther={skipTest}
        />
      ) : !done && current && 'lesson' in current ? (
        <LessonStop
          item={current.lesson}
          read={lessonRead(catalog, current.lesson.course.slug, current.lesson.lesson.slug)}
          onRead={() =>
            setLessonOpen({ course: current.lesson.course.slug, slug: current.lesson.lesson.slug })
          }
          onNext={next}
        />
      ) : !done && current && 'q' in current ? (
        <Ask
          key={run?.shown}
          q={current.q}
          course={course}
          head={questionHead(course, catalog.rules, current.q, current.tag, current.early)}
          onAnswered={onAnswered}
          onNext={next}
          onLesson={(course, slug, anchor) => setLessonOpen({ course, slug, anchor })}
        />
      ) : (
        <Summary
          {...(reading?.summary ?? { answered: 0, correct: 0, introduced: 0, stopped: false })}
          left={left}
          // the way back is the page the queue came from: a filtered queue's module
          onDone={() => navigate(back)}
        />
      )}
      <LessonOver reading={lessonOpen} onRead={setLessonOpen} />
    </section>
  )
}

function Summary(props: {
  answered: number
  correct: number
  introduced: number
  stopped: boolean
  left: string
  onDone: () => void
}) {
  const summary = queueSummary(props)
  return (
    <Panel>
      <p className="text-heading font-medium">{summary.title}</p>
      <p>
        <span className="text-title tabular-nums">{props.answered}</span> {QUEUE_ANSWERED}
      </p>
      {summary.line && <p>{summary.line}</p>}
      <p className="text-meta text-muted-foreground">{queueLeft(props.left)}</p>
      <div>
        <Button onClick={props.onDone}>{QUEUE_DONE}</Button>
      </div>
    </Panel>
  )
}

// a lesson the queue offers is a stop: its title, why it is offered, and Read
// opening the lesson page, whose way back returns here. `web-app/pages/knowledge/queue/`
function LessonStop(props: {
  item: LessonItem
  read: boolean
  onRead: () => void
  onNext: () => void
}) {
  const { item, read, onRead, onNext } = props
  return (
    <Panel>
      <p className="text-meta font-medium text-muted-foreground">
        {lessonStopKicker(item.course, item.lesson)}
      </p>
      <p className="text-heading font-medium">{item.lesson.title}</p>
      <p className="text-meta text-muted-foreground">{lessonStopNote(read)}</p>
      <div className="flex gap-stack">
        {read ? (
          <Button onClick={onNext}>{ASK_NEXT}</Button>
        ) : (
          <>
            <Button onClick={onRead}>{LESSON_STOP_READ}</Button>
            <Button variant="ghost" onClick={onNext}>
              {LESSON_STOP_LATER}
            </Button>
          </>
        )}
      </div>
    </Panel>
  )
}

// a placement, a baseline or a delayed test a queue stops on: `core-package/knowledge/baseline-tests.md`
function TestStop(props: {
  stop: { kicker: string; title: string; note: string }
  take: string
  onTake: () => void
  other: string
  onOther: () => void
}) {
  const { stop } = props
  return (
    <Panel>
      <p className="text-meta font-medium text-muted-foreground">{stop.kicker}</p>
      <p className="text-heading font-medium">{stop.title}</p>
      <p className="text-meta text-muted-foreground">{stop.note}</p>
      <div className="flex gap-stack">
        <Button onClick={props.onTake}>{props.take}</Button>
        <Button variant="ghost" onClick={props.onOther}>
          {props.other}
        </Button>
      </div>
    </Panel>
  )
}
