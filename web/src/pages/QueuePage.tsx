import { Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'

import {
  BACK_KNOWLEDGE,
  NOT_FOUND,
  knowledgeModuleSlug,
  baselineStop,
  delayedStop,
  DELAYED_LATER,
  type ExamPlan,
  type SessionRecord,
  BASELINE_SKIP,
  BASELINE_TAKE,
  lessonStopNote,
  queueLine,
  queueSummary,
  queueTitle, startTitle, STUDY_EMPTY, STUDY_LIMIT_REACHED, STUDY_RAISE, BACK_TO_MODULE,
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
  STUDY_ALL,
  studyBar,
  STUDY_REVIEWS,
  TEST_BACK_STUDYING,
  OF,
  lessonStopKicker,
  lessonRead,
} from '@climb/core'

import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { PracticeScreen } from '@/components/PracticeScreen'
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
export function QueuePage() {
  const [params] = useSearchParams()
  const { module: segment } = useParams()
  const named = params.get('mode')
  const mode: QueueMode = segment ? 'drill' : named === 'review' ? 'review' : 'next'
  const learner = useLearner()
  const k = useKnowledge()
  if (!segment && named && named !== 'next' && named !== 'review') {
    return <PageHeader title={NOT_FOUND} back={{ to: HOME, label: BACK_KNOWLEDGE }} />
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
  const slug = segment && knowledgeModuleSlug(segment, learner.catalog.courses)
  const course = learner.catalog.courses.find((c) => c.slug === slug)
  if (segment && !course) return <PageHeader title={NOT_FOUND} back={{ to: HOME, label: BACK_KNOWLEDGE }} />
  const scope = course ? filteredScope(params, course) : null
  return (
    <Running
      key={`${segment ?? mode}?${params}`}
      mode={mode}
      studyTitle={segment && course && scope ? startTitle(course, scope) : undefined}
      back={scope ? modulePath(scope.course) : HOME}
      scope={scope}
      catalog={learner.catalog}
      learner={learner}
    />
  )
}

type Learner = ReturnType<typeof useLearner>

type RunningProps = {
  back: string
  mode: QueueMode
  studyTitle?: string
  scope: DrillScope | null
  catalog: Catalog
  learner: Learner
}

function Running({ mode, back, scope, catalog, learner, studyTitle }: RunningProps) {
  const k = useKnowledge()
  const navigate = useNavigate()
  const { state } = useLocation()
  const fromModule = typeof state?.studyOrigin === 'string' && state.studyOrigin.split(/[?#]/, 1)[0] === back
  const held = (): QueueSource => ({
    catalog,
    attempts: linesOf<AttemptRecord>(k.records, 'attempt'),
    sessions: linesOf<SessionRecord>(k.records, 'session'),
  })
  // fixed when the queue starts: a raise moves its limit, and the picks read the log as it grows
  const [run] = useState(() => {
    const start = queueStart(mode, scope, learner)
    return start && new QueueRun(start.queue, mode, start.course, held())
  })
  const [, rerender] = useState(0)
  // a lesson read over the queue: the stop's and an answer's lesson links open it
  const [lessonOpen, setLessonOpen] = useState<Reading>(null)
  // the test taken at a stop, run through the exam's screen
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
    window.scrollTo({ top: 0, behavior: 'instant' })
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
  const course =
    current && 'q' in current ? catalog.courses.find((c) => c.slug === current.q.course) : undefined

  if (studyTitle && done && !current && results.length === 0) {
    return (
      <section className="space-y-section">
        <PageHeader title={studyTitle} />
        <Panel>
          <p>{reading?.raise ? STUDY_LIMIT_REACHED : STUDY_EMPTY}</p>
          <div className="flex flex-wrap gap-stack">
            {reading?.raise && <Button onClick={moreNew}>{STUDY_RAISE}</Button>}
            <Button asChild variant="outline"><Link to={fromModule ? state.studyOrigin : back}>{BACK_TO_MODULE}</Link></Button>
          </div>
        </Panel>
      </section>
    )
  }
  if (testing) return <ExamRunning plan={testing} catalog={catalog} back={{ label: TEST_BACK_STUDYING, onClick: testDone }} />

  if (done || !current)
    return (
      <section className="space-y-section">
        <PageHeader title={studyTitle ?? queueTitle(mode)} />
        <Summary
          {...(reading?.summary ?? { answered: 0, correct: 0, introduced: 0, stopped: false })}
          left={left}
          raise={reading?.raise ? (studyTitle ? STUDY_RAISE : QUEUE_RAISE) : null}
          onRaise={moreNew}
          // the way back is the page the queue came from: a filtered queue's module
          onDone={() => state?.studyOrigin ? navigate(-1) : navigate(back)}
        />
      </section>
    )

  return (
    <PracticeScreen
      title={studyBar(studyTitle ?? (mode === 'review' ? STUDY_REVIEWS : STUDY_ALL))}
      status={left && <span className="text-meta text-muted-foreground">{left}</span>}
      actions={<Button variant="ghost" size="compact" onClick={stop}><X aria-hidden />{QUEUE_STOP}</Button>}
    >
      {'delayed' in current ? (
        <TestStop
          stop={delayedStop(current.delayed, run?.delayedPlan?.questions.length ?? 0)}
          take={BASELINE_TAKE}
          onTake={() => setTesting(run?.delayedPlan ?? null)}
          other={DELAYED_LATER}
          onOther={next}
        />
      ) : 'baseline' in current ? (
        <TestStop
          stop={baselineStop(current.baseline, run?.baselinePlan?.questions.length ?? 0)}
          take={BASELINE_TAKE}
          onTake={() => setTesting(run?.baselinePlan ?? null)}
          other={BASELINE_SKIP}
          onOther={skipTest}
        />
      ) : 'lesson' in current ? (
        <LessonStop
          item={current.lesson}
          read={lessonRead(catalog, current.lesson.course.slug, current.lesson.lesson.slug)}
          onRead={() =>
            setLessonOpen({ course: current.lesson.course.slug, slug: current.lesson.lesson.slug })
          }
          onNext={next}
        />
      ) : (
        <Ask
          key={run?.shown}
          q={current.q}
          course={course}
          head={questionHead(course, catalog.rules, current.q, current.tag, current.early)}
          onAnswered={onAnswered}
          onNext={next}
          onLesson={(course, slug, anchor) => setLessonOpen({ course, slug, anchor })}
        />
      )}
      <LessonOver reading={lessonOpen} onRead={setLessonOpen} />
    </PracticeScreen>
  )
}

function Summary(props: {
  answered: number
  correct: number
  introduced: number
  stopped: boolean
  left: string
  raise: string | null
  onRaise: () => void
  onDone: () => void
}) {
  const summary = queueSummary(props)
  return (
    <Panel>
      <p className="text-title font-semibold">{summary.title}</p>
      <p>
        <span className="text-headline font-normal tabular-nums">{props.answered}</span> {QUEUE_ANSWERED}
      </p>
      {summary.line && <p>{summary.line}</p>}
      {props.left && <p className="text-meta text-muted-foreground">{queueLeft(props.left)}</p>}
      <div className="flex flex-wrap gap-stack">
        {props.raise && (
          <Button variant="outline" onClick={props.onRaise}>
            <Plus />
            {props.raise}
          </Button>
        )}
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
      <p className="text-title font-semibold">{item.lesson.title}</p>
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

// a baseline or a delayed test a queue stops on: `core-package/knowledge/baseline-tests.md`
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
      <p className="text-title font-semibold">{stop.title}</p>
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
