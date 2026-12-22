import { ArrowLeft, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'

import {
  BACK_KNOWLEDGE,
  BACK_TO_RESULTS,
  block,
  type Catalog,
  type Course,
  ExamRun,
  type ExamRecords,
  examLines,
  type ExamPlan,
  feedbackView,
  FOUNDATIONS_LEVEL,
  knowledgeModuleSlug,
  levelExam,
  missedAt,
  missedNext,
  MISSED_PREVIOUS,
  MODULE_MISSING,
  OF,
  questionHead,
  QUESTIONS_PASSED,
  TEST_ANOTHER,
  TEST_BY_TOPIC,
  TEST_END,
  TEST_END_TITLE,
  TEST_KEEP,
  TEST_THIS,
  testBackTo,
  testBar,
  testEndNote,
  testResults,
  testTopicScore,
} from '@climb/core'

import { Inline } from '@/components/Inline'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { Rail } from '@/components/PageFrame'
import { PageSection } from '@/components/PageSection'
import { Panel } from '@/components/Panel'
import { PickPanel, PickRow } from '@/components/PickRow'
import { PracticeScreen } from '@/components/PracticeScreen'
import { ProgressBar } from '@/components/ProgressBar'
import { PythonCode } from '@/components/PythonCode'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Ask } from '@/knowledge/Ask'
import { loadedFrom, useKnowledge, type Knowledge } from '@/knowledge/context'
import { Feedback } from '@/knowledge/Feedback'
import { useLearner } from '@/knowledge/learner'
import { LessonOver, type Reading } from '@/knowledge/LessonOver'
import { KNOWLEDGE, modulePath } from '@/knowledge/paths'

/** What the start dialog hands the test's page: the size chosen. */
export type TestStart = { size: number }

// a test runs from the size its start dialog passed. Without one, as after a
// reload, the module page opens with the dialog: `web-app/pages/knowledge/test/`
export function ExamPage() {
  const k = useKnowledge()
  const { catalog } = useLearner()
  const { module = '' } = useParams()
  const slug = knowledgeModuleSlug(module, catalog?.courses)
  const course = catalog?.courses.find((c) => c.slug === slug)
  return (
    <Loaded of={OF.exam} state={loadedFrom(k, catalog ? { catalog, course } : undefined)}
      blank={MODULE_MISSING} blankWhen={(page) => !page.course}>
      {({ catalog, course }) => course && <ModuleTest key={course.slug} c={course} catalog={catalog} />}
    </Loaded>
  )
}

function ModuleTest({ c, catalog }: { c: Course; catalog: Catalog }) {
  const { board } = useLearner()
  const { state, pathname } = useLocation()
  const navigate = useNavigate()
  const size = (state as TestStart | null)?.size
  // drawn once, at the start
  const [plan] = useState<ExamPlan | null>(() => {
    const b = board(c.slug)
    return b && size ? levelExam(b, FOUNDATIONS_LEVEL, size) : null
  })
  // the size is spent: a reload returns to the dialog rather than drawing a new test
  useEffect(() => {
    if (size) void navigate(pathname, { replace: true, state: null })
  }, [size, navigate, pathname])
  if (!plan?.questions.length) return <Navigate to={modulePath(c.slug)} state={{ test: true }} replace />
  return <ExamRunning plan={plan} catalog={catalog} back={{ label: testBackTo(c.title), to: modulePath(c.slug) }} module={c} />
}

type Back = { label: string; to: string } | { label: string; onClick: () => void }

// a queue's baseline and delayed tests run here too, and their way back returns to the queue
export function ExamRunning({
  plan,
  catalog,
  back,
  module,
}: {
  plan: ExamPlan
  catalog: Catalog
  back: Back
  module?: Course
}) {
  const k = useKnowledge()
  const [run] = useState(() => new ExamRun(plan, catalog.courses))
  const [, rerender] = useState(0)
  const [ending, setEnding] = useState(false)
  const [lessonOpen, setLessonOpen] = useState<Reading>(null)

  // leaving through the navigation ends the test the same way; a closed tab
  // leaves no record. The cleanup reads the latest `add`
  const latest = useRef(k)
  useEffect(() => {
    latest.current = k
  })
  useEffect(() => () => store(latest.current.add, run.end()), [run])

  function act(step: () => ExamRecords | null | void) {
    store(k.add, step() ?? null)
    window.scrollTo({ top: 0, behavior: 'instant' })
    rerender((n) => n + 1)
  }

  const course = (slug: string) => catalog.courses.find((c) => c.slug === slug)
  const q = run.question

  if (q) {
    const bar = testBar(plan, catalog.courses, module?.title ?? '', run.index)
    return (
      <PracticeScreen
        title={bar.title}
        status={
          <div className="flex max-w-full items-center gap-3">
            <span className="text-meta whitespace-nowrap text-muted-foreground tabular-nums">{bar.at}</span>
            <div className="w-24 min-w-0 sm:w-40">
              <ProgressBar value={run.index} total={run.total} label={bar.at} />
            </div>
          </div>
        }
        actions={
          <Button variant="ghost" size="compact" onClick={() => setEnding(true)}>
            <X aria-hidden />
            {TEST_END}
          </Button>
        }
      >
        <Ask
          key={run.index}
          q={q}
          course={course(q.course)}
          head={questionHead(course(q.course), catalog.rules, q, '')}
          exam={{ last: run.last }}
          onAnswered={(r) => act(() => run.answer(r))}
          onNext={() => {}}
        />
        <AlertDialog open={ending} onOpenChange={setEnding}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{TEST_END_TITLE}</AlertDialogTitle>
              <AlertDialogDescription>{testEndNote(run.unanswered)}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{TEST_KEEP}</AlertDialogCancel>
              <AlertDialogAction onClick={() => act(() => run.stop())}>{TEST_END}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </PracticeScreen>
    )
  }

  const out = run.outcome
  const view = testResults(out, plan)
  const reviewed = run.reviewed
  if (reviewed) {
    const at = run.reviewAt
    const missed = out.missed.length
    const c = course(reviewed.q.course)
    return (
      <PracticeScreen
        navigation={
          <Button variant="ghost" size="compact" onClick={() => act(() => run.closeReview())}>
            <ArrowLeft aria-hidden />
            {BACK_TO_RESULTS}
          </Button>
        }
        title={missedAt(at + 1, missed)}
        actions={<span className="text-meta text-muted-foreground tabular-nums">{view.title}</span>}
      >
        <article className="min-w-0 space-y-stack rounded-lg bg-card p-4 sm:p-6">
          <p className="text-meta text-muted-foreground">{questionHead(c, catalog.rules, reviewed.q, '')}</p>
          <h2 className="text-headline font-medium text-pretty whitespace-pre-wrap">
            <Inline text={block(reviewed.q.prompt)} />
          </h2>
          {reviewed.q.code && <PythonCode code={reviewed.q.code} />}
          <Feedback
            view={feedbackView(reviewed, c, catalog.lessonsDone)}
            onLesson={(course, slug, anchor) => setLessonOpen({ course, slug, anchor })}
          />
        </article>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="outline" disabled={at === 0} onClick={() => act(() => run.previousMissed())}>
            {MISSED_PREVIOUS}
          </Button>
          <Button onClick={() => act(() => run.nextMissed())}>
            {at + 1 < missed ? missedNext(at + 2, missed) : BACK_TO_RESULTS}
          </Button>
        </div>
        <LessonOver reading={lessonOpen} onRead={setLessonOpen} />
      </PracticeScreen>
    )
  }

  const breadcrumbs = module
    ? [{ href: KNOWLEDGE, label: BACK_KNOWLEDGE }, { href: modulePath(module.slug), label: module.title }]
    : undefined
  const variant = view.review ? 'outline' : 'default'
  return (
    <section className="space-y-section">
      <PageHeader breadcrumbs={breadcrumbs} title={view.title} note={view.note} />
      <div className="space-y-stack">
        <div className="flex flex-wrap items-center gap-stack">
          {view.review && <Button onClick={() => act(() => run.review())}>{view.review}</Button>}
          {'to' in back ? (
            <Button variant={variant} asChild>
              <Link to={back.to}>{back.label}</Link>
            </Button>
          ) : (
            <Button variant={variant} onClick={back.onClick}>
              {back.label}
            </Button>
          )}
        </div>
        {view.comeBack && <p className="text-meta text-muted-foreground">{view.comeBack}</p>}
      </div>
      <PageSection id="by-topic" title={TEST_BY_TOPIC} body="bare">
        <PickPanel>
          {out.byTopic.map((t) => (
            <PickRow
              key={`${t.course}/${t.topic}`}
              to={module ? `${modulePath(t.course)}#${t.topic}` : undefined}
              title={t.title}
              stats={[{ label: '', value: testTopicScore(t.score, t.n) }]}
              progress={{ value: t.score, total: t.n, label: QUESTIONS_PASSED }}
            />
          ))}
        </PickPanel>
      </PageSection>
      <Rail>
        <Panel>
          <h2 className="text-title font-semibold">{TEST_THIS}</h2>
          <dl className="space-y-2 text-meta">
            {view.counts.map((row) => (
              <div key={row.label} className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="font-semibold tabular-nums">{row.value}</dd>
              </div>
            ))}
          </dl>
          {module && (
            <Button variant="outline" asChild>
              <Link to={modulePath(module.slug)} state={{ test: true }}>
                {TEST_ANOTHER}
              </Link>
            </Button>
          )}
        </Panel>
      </Rail>
    </section>
  )
}

// the answers and the stint are stored together at the end
function store(add: Knowledge['add'], records: ExamRecords | null) {
  for (const line of examLines(records)) void add(line.kind, line.record)
}
