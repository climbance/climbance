import {
  editorOpening,
  RESTORE_SOLVE,
  RESULTS_EMPTY,
  RUN,
  runTests,
  runningNote,
  testRunView,
  pendingCases,
  resultsShow,
  casesNote,
  type Tested,
  caseDraft,
  parameters,
  parsedCases,
  type CaseDraft,
  SITTING_ENDED,
  type ProblemFrom,
  sittingRefused,
  submitLabel,
  submittingNote,
  submissionView,
  OF,
  type Timed,
  type TimerMove,
  moveTimer,
  solveClock,
  timedAfter,
  RequestQueue,
  solvedActs,
  solvedView,
  type SolvedAct,
  boardEarned,
  problemCards,
  rungEarned,
  techniqueLabel,
  rungAfter,
  problemContext,
  sessionAttempts,
  submitPractice,
  verdictTitle,
  closeSubmission,
  PROBLEM_TAB,
  SUBMISSIONS,
} from '@climb/core'
import { Code2, FileText, History, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'

import { AssistantPanel } from '@/components/AssistantPanel'
import { AssistedRun } from '@/components/AssistedRun'
import { api, type Picked, type Studied, type Submitted } from '@/api/client'
import { described } from '@/api/useLoaded'
import { useLoaded } from '@/api/useLoaded'
import { ErrorLine } from '@/components/ErrorLine'
import {
  EditorWithResults,
  type ResultsTab,
  PracticePanes,
  TabbedPane,
  WorkspaceFrame,
  WorkspacePane,
} from '@/components/CodingWorkspace'
import { CodeEditor, type EditorHandle } from '@/components/CodeEditor'
import { ContextStrip } from '@/components/ContextStrip'
import { TimerPress } from '@/components/TimerPress'
import { OutcomeIcon } from '@/components/Verdict'
import { Loaded } from '@/components/Loaded'
import {
  OpeningPanes,
  OpeningTimer,
  SittingBack,
  SubmitShortcut,
} from '@/components/SittingOpening'
import { Markdown } from '@/components/Markdown'
import { ProblemFacts } from '@/components/ProblemFacts'
import { ReportProblem } from '@/components/ReportProblem'
import { SolvedPanel } from '@/components/SolvedPanel'
import { CaseList, PendingCaseList } from '@/components/CaseList'
import { Testcases } from '@/components/Testcases'
import { Button } from '@/components/ui/button'
import { SubmissionDetail, SubmissionList, type OpenedSubmission } from '@/components/Submissions'
import { DEVICE } from '@/knowledge/copy'
import { casesOf, draftOf, keepCases, keepDraft } from '@/lib/draft'
import { Watched } from '@/lib/watched'
import { cardPath } from '@/lib/paths'
import { cn } from '@/lib/utils'
import { useKnowledge } from '@/knowledge/context'

type Props = {
  problem: Picked
  // the technique the claim answers for: the card's own, or the pick's
  drilled: string | null
  card: string | null
  from: ProblemFrom
  // the page is still loading the card
  held?: boolean
}

type SubmissionTab = OpenedSubmission & { closed?: boolean }

// the problem's page once its statement is served. Serving mints nothing, and
// the timer runs only on the user's press. `?sitting=` names a stored sitting,
// an assisted one reopened from its link: `web-app/pages/problems/problem/`
// the platform's monotonic clock, which a reading's arrival is stamped with
const now = () => performance.now()

export function SittingView({ problem, drilled, card, from, held = false }: Props) {
  const problemId = problem.problem_id
  const [search] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useKnowledge()
  const [named] = useState(() => search.get('sitting'))
  // the way back: the page the problem came from. An ended sitting stays on
  // the page, so the solve reads back
  const back = <SittingBack from={from} />
  const loaded = useLoaded(
    async (signal) => {
      const stored =
        named === null
          ? null
          : await api.GET('/api/sittings/{sitting_id}', {
              params: { path: { sitting_id: named } },
              signal,
            })
      // only an assisted sitting keeps its address: an older link naming a
      // regular sitting reads as the problem's, with its running timer
      if (stored?.error) return { error: stored.error }
      if (stored?.data && stored.data.sitting.problem_id !== problemId)
        return { error: 'This sitting belongs to another problem.' }
      const answer =
        stored?.data?.sitting.assistance === 'assisted'
          ? stored
          : await api.GET('/api/problems/{problem_id}/statement', {
              params: { path: { problem_id: problemId } },
              signal,
            })
      // stamped on arrival: the clock counts on from the moment this reading
      // reached the page
      return { ...answer, data: answer.data && { ...answer.data, receivedAt: performance.now() } }
    },
    `statement:${problemId}:${named ?? ''}`,
  )
  const kept = loaded.data !== undefined && 'sitting' in loaded.data
  useEffect(() => {
    if (held || loaded.data === undefined || kept || !search.has('sitting')) return
    const next = new URLSearchParams(search)
    next.delete('sitting')
    void navigate(
      { search: next.toString(), hash: location.hash },
      { replace: true, state: location.state },
    )
  }, [held, loaded.data, kept, search, location, navigate])
  // what a new sitting on the problem may open on, bounded by the card's run
  // where the problem came from a card
  const carried = useLoaded(
    (signal) =>
      api.GET('/api/problems/{problem_id}/carry', {
        params: { path: { problem_id: problemId }, query: { card } },
        signal,
      }),
    `carry:${problemId}:${card ?? ''}`,
  )
  const code = useRef<string | null>(null)
  // the same text, for the panes that follow the editor as it is typed in
  const [typed] = useState(() => new Watched<string | null>(null))
  const editor = useRef<EditorHandle>(null)
  // set by the restore press, and kept with the draft so a reload keeps it
  const restored = useRef<boolean | null>(null)
  const [running, setRunning] = useState(false)
  const [inserting, setInserting] = useState(false)
  const [submitted, setSubmitted] = useState<Submitted | null>(null)
  const [lastSolve, setLastSolve] = useState<{
    submission: Submitted
    before: Studied | null
  } | null>(null)
  // the card's step is read at the page's opening, as the card page reads it
  const [openedAt] = useState(() => Date.now())
  // how many cases the test run under way takes
  const [testing, setTesting] = useState<number | null>(null)
  // which press ran last, so the strip's note summarises that run
  const [latest, setLatest] = useState<'run' | 'submit' | null>(null)
  // the last test run
  const [tested, setTested] = useState<Tested | null>(null)
  // the cases as edited here, none while the samples stand
  const [edited, setEdited] = useState<CaseDraft[] | null | undefined>(undefined)
  const [invalid, setInvalid] = useState<[number, number] | null>(null)
  const [tab, setTab] = useState<ResultsTab | null>(null)
  const [submissions, setSubmissions] = useState(0)
  // The page already read the record. Only a submission changes its counts.
  const refreshed = useLoaded(
    async (signal) => submissions === 0
      ? { data: problem }
      : api.GET('/api/problems/{problem_id}', {
          params: { path: { problem_id: problem.slug } },
          signal,
        }),
    `problem:${problem.slug}`,
    submissions,
  )
  // the left pane: the statement, the list, or one submission opened from it
  const [submissionTabs, setSubmissionTabs] = useState<SubmissionTab[]>([])
  const [side, setSide] = useState('problem')
  // bumped by a submission, so a phone shows the pane holding it
  const [shownAt, setShownAt] = useState<{ name: string; at: number } | null>(null)
  // the case Use as testcase added, shown in the Testcase tab
  const [added, setAdded] = useState<{ index: number; at: number } | undefined>(undefined)
  const [refused, setRefused] = useState<string | null>(null)
  // the timer as the last press left it, over the one first loaded, with the
  // engine's elapsed time and when the page received it
  const [timed, setTimed] = useState<Timed | null>(null)
  const [moving, setMoving] = useState(false)
  const [presses] = useState(() => new RequestQueue())

  const reading = loaded.data
  // a stored sitting, where `?sitting=` named one
  const current = reading && 'sitting' in reading ? reading.sitting : null
  const sittingId = current?.id ?? null
  const ended = current?.ended_at != null
  const timer = timed ? timed.timer : reading && 'timer' in reading ? (reading.timer ?? null) : null
  const last = reading && 'last' in reading ? (reading.last ?? null) : null
  const made = lastSolve?.submission ?? (last?.attempt.solved ? last : null)
  // a solve ends nothing: the page offers its next act while the solving
  // sitting is open, `api/sitting.md`
  const settled = ended || made !== null || carried.data?.solving_open === true
  const assisted = current?.assistance === 'assisted'
  const draftKey = assisted ? `assisted:${problemId}` : problemId
  // read again after each submission, so the strip and the next rung count it
  const studied = useLoaded(
    (signal) =>
      card === null
        ? Promise.resolve({ data: null })
        : api.GET('/api/cards/{slug}', { params: { path: { slug: card } }, signal }),
    `card:${card ?? ''}`,
    submissions,
  )
  const rows = useLoaded(
    (signal) =>
      api.GET('/api/problems/{problem_id}/submissions', {
        params: { path: { problem_id: problemId } },
        signal,
      }),
    `submissions:${problemId}`,
    submissions,
  )
  const after =
    settled && card !== null && !assisted && studied.data
      ? rungAfter(studied.data, problemId)
      : null
  // the solve this page holds, and whether it knows of one at all: a reload
  // inside the solving sitting has the carry's word and no submission
  const solvedTab = !assisted && (made !== null || carried.data?.solving_open === true)
  // outside a card, the technique is named only once solved
  const practisedWanted = solvedTab && card === null
  const practised = useLoaded(async (signal) => {
    if (!practisedWanted) return { data: null }
    const [record, cards] = await Promise.all([
      api.GET('/api/problems/{problem_id}', {
        params: { path: { problem_id: problemId } },
        signal,
      }),
      api.GET('/api/cards', { signal }),
    ])
    if (!record.data) return { error: record.error }
    const technique = drilled ?? record.data.techniques[0] ?? null
    const found = problemCards(cards.data ?? [], record.data.techniques, drilled)[0] ?? null
    return { data: { technique, card: found } }
  }, `practised:${problemId}:${practisedWanted}`)

  async function move(to: TimerMove) {
    setMoving(true)
    setRefused(null)
    await presses.run(async () => {
      const out = await moveTimer(api, problemId, DEVICE, timer, to, now)
      if (out.ok) setTimed(out.value)
      else setRefused(out.refused)
    })
    setMoving(false)
  }

  const served = loaded.data
  // the editor seeds once, so it waits for the carry. A carry that failed
  // opens the editor on the signature rather than holding the sitting
  const carrying = carried.data === undefined && carried.error === undefined
  // the page starts once the statement has loaded. A draft is keyed to its
  // user, so the editor waits for the session to name one
  if (held || served === undefined || carrying || user === null)
    return (
      <WorkspaceFrame navigation={back} actions={named === null && <OpeningTimer />}>
        <OpeningPanes>
          {/* a retired problem's statement is refused before its record says so */}
          {!held && loaded.error !== undefined && (
            <Loaded of={OF.problem} state={loaded}>
              {() => null}
            </Loaded>
          )}
        </OpeningPanes>
      </WorkspaceFrame>
    )

  const clock = timed ?? { elapsedSec: served.elapsed_sec, at: served.receivedAt }
  // a stored sitting restores what was typed in it, and practice on the
  // problem opens on the work in progress `flows/drill-loop.md` carries
  const opened = editorOpening(
    draftOf(user, draftKey),
    sittingId,
    carried.data ?? null,
    served.signature ?? null,
    last,
  )
  const initial = opened.code
  const keptRestored = opened.restored
  const solve = carried.data?.solved_code ?? null

  const names = parameters(served.signature)
  const drafts =
    (edited === undefined ? casesOf(user, problemId) : edited) ??
    (served.samples ?? []).map((args) => caseDraft(args, names))
  function editCases(next: CaseDraft[] | null) {
    setEdited(next)
    setInvalid(null)
    if (user !== null) keepCases(user, problemId, next)
  }

  const practises = practised.data ?? null
  const acts = solvedActs({
    fromCard: card !== null,
    rung: after?.title ?? null,
    practises: practises?.card?.title ?? null,
  })
  const actPath = (act: SolvedAct['act']) =>
    act === 'rung' && after && card
      ? `/algorithms/problems/${encodeURIComponent(after.problemSlug)}?card=${encodeURIComponent(card)}`
      : act === 'card' && card
        ? cardPath(card)
        : act === 'card' && practises?.card
          ? cardPath(practises.card.slug)
          : '/algorithms/problems'
  const nextAct = { to: actPath(acts.next.act), label: acts.next.label }
  const otherAct = acts.other && { to: actPath(acts.other.act), label: acts.other.label }
  const earned =
    card !== null
      ? studied.data
        ? rungEarned(lastSolve?.before ?? null, studied.data, problemId, openedAt)
        : []
      : practises
        ? boardEarned(practises.card, practises.technique && techniqueLabel(practises.technique))
        : []
  const solvedSummary = solvedView(made, earned)
  const resultsTab = tab ?? (solvedTab ? 'solved' : 'testcase')

  // the strip's note: what Run takes, then the last run in a neutral line. A
  // verdict reads in its own tab
  const shown = tested ? testRunView(tested.cases, names) : null
  const results = resultsShow(testing, tested !== null)
  const samples = (edited === undefined ? casesOf(user, problemId) : edited) === null
  // after a solve, the strip's right end keeps the next step one click away
  const status =
    testing !== null ? (
      runningNote(testing)
    ) : running ? (
      submittingNote(served.cases ?? null)
    ) : solvedTab && resultsTab !== 'solved' ? (
      <span className="text-foreground">
        {solvedSummary.heading} ·{' '}
        <Link to={nextAct.to} className="underline underline-offset-4">
          {nextAct.label} →
        </Link>
      </span>
    ) : solvedTab ? null : latest === 'submit' && submitted ? (
      submissionView(submitted).verdict
    ) : shown ? (
      <>
        <span className="sm:hidden">{shown.passed}</span>
        <span className="hidden sm:inline">{shown.summary}</span>
      </>
    ) : (
      casesNote(drafts.length, samples)
    )

  function openSubmission(one: OpenedSubmission) {
    setSubmissionTabs((was) =>
      was.some((each) => each.id === one.id && !each.closed)
        ? was
        : [one, ...was.filter((each) => each.id !== one.id)],
    )
    setSide(one.id)
  }

  function closeTab(id: string) {
    setSubmissionTabs((was) =>
      was.map((each) => (each.id === id ? { ...each, closed: true } : each)),
    )
    if (side === id) setSide('submissions')
  }

  function useCase(args: unknown[]) {
    editCases([...drafts, caseDraft(args, names)])
    setTab('testcase')
    setAdded({ index: drafts.length, at: (added?.at ?? 0) + 1 })
    setShownAt((one) => ({ name: 'Code', at: (one?.at ?? 0) + 1 }))
  }

  const sideTabs = [
    { id: 'problem', label: PROBLEM_TAB, icon: <FileText /> },
    { id: 'submissions', label: SUBMISSIONS, icon: <History /> },
    ...submissionTabs.filter((one) => !one.closed).map((one) => ({
      id: one.id,
      label: one.title,
      icon: <OutcomeIcon outcome={one.outcome} />,
      tone: one.outcome,
      onClose: () => closeTab(one.id),
      closeLabel: closeSubmission(one.title),
    })),
  ]

  // the user's own act: the solve is never carried, so it returns only here
  function restore() {
    if (solve === null) return
    restored.current = true
    editor.current?.replace(solve)
  }

  async function insertSuggestion(suggestion: { id: string }) {
    if (inserting || running || moving || ended || sittingId === null || !editor.current) return
    setInserting(true)
    try {
      const { data, error } = await api.POST(
        '/api/sittings/{sitting_id}/suggestions/{suggestion_id}/insert',
        {
          params: { path: { sitting_id: sittingId, suggestion_id: suggestion.id } },
          body: { path: 'solve.py' },
        },
      )
      if (!data) throw new Error(described(error))
      editor.current?.insert(data.code)
    } finally {
      setInserting(false)
    }
  }

  async function test() {
    if (running || testing !== null || inserting || ended) return
    setRefused(null)
    const parsed = parsedCases(drafts, names)
    if (!parsed.ok) {
      setInvalid(parsed.at)
      setTab('testcase')
      setRefused(parsed.error)
      return
    }
    setTesting(parsed.cases.length)
    setTab('results')
    const ran = await runTests(api, problemId, sittingId, code.current ?? initial, parsed.cases)
    if (ran.ok) {
      setTested(ran.value)
      setLatest('run')
    } else setRefused(ran.refused)
    setTesting(null)
  }

  async function submit() {
    // the shortcut reaches here with the press disabled: an ended sitting
    // takes no submission, as on the phone
    if (running || testing !== null || inserting || ended) return
    setRunning(true)
    setRefused(null)
    const body = { code: code.current ?? initial, restored: restored.current ?? keptRestored }
    const cardBefore = studied.data ?? null
    const sent = await submitPractice(api, problemId, sittingId, body)
    if (sent.ok) {
      const made = sent.value
      setSubmitted(made)
      setLatest('submit')
      // a solve stopped the timer: the clock holds the time to solve
      const clocked = timedAfter(made, now())
      if (clocked) setTimed(clocked)
      setSubmissions((one) => one + 1)
      openSubmission({
        id: made.attempt.id,
        title: verdictTitle(made.attempt.solved, made.failure?.outcome ?? null),
        outcome: made.attempt.solved ? 'passed' : (made.failure?.outcome ?? 'wrong'),
      })
      if (made.attempt.solved) {
        setLastSolve({ submission: made, before: cardBefore })
        setTab('solved')
      }
      // a solve shows its panel under the code, a failure its verdict
      setShownAt((one) => ({
        name: made.attempt.solved ? 'Code' : 'Problem',
        at: (one?.at ?? 0) + 1,
      }))
    } else setRefused(sent.refused)
    setRunning(false)
  }

  return (
    <WorkspaceFrame
      navigation={back}
      actions={
        <>
          {ended ? (
            <span className="text-meta text-muted-foreground">{SITTING_ENDED}</span>
          ) : (
            sittingId === null && (
              <TimerPress
                timer={timer}
                clock={clock}
                solvedSec={solveClock(timer, made)}
                onMove={(to) => void move(to)}
                disabled={moving || inserting}
              />
            )
          )}
        </>
      }
    >
      <ContextStrip
        context={problemContext(
          from,
          studied.data ?? null,
          problemId,
          sessionAttempts(rows.data ?? []),
        )}
      />
      {refused && (
        <div className="px-4 pb-2">
          <ErrorLine>{sittingRefused(refused)}</ErrorLine>
        </div>
      )}
      <PracticePanes
        show={shownAt ?? undefined}
        side={{ tabs: sideTabs, active: side, onSelect: setSide }}
        problem={
          <TabbedPane
            label="Problem"
            tabs={sideTabs}
            active={side}
            onSelect={setSide}
            deskTabs
            kept={[
              {
                id: 'problem',
                content: (
                  <div className="space-y-3">
                    <h1 className="text-headline">{served.title}</h1>
                    <ProblemFacts
                      problem={refreshed.data ?? problem}
                      technique={drilled}
                      footer={<ReportProblem problemId={problemId} />}
                    >
                      <Markdown>{served.statement}</Markdown>
                    </ProblemFacts>
                  </div>
                ),
              },
              ...submissionTabs.map(({ id }) => ({
                id,
                content: (
                  <SubmissionDetail
                    attemptId={id}
                    names={names}
                    testcases={drafts.length}
                    onUseCase={useCase}
                    editor={typed}
                    initial={initial}
                    latest={id === (submitted?.attempt.id ?? rows.data?.[0]?.attempt_id)}
                  />
                ),
              })),
            ]}
          >
            <SubmissionList loaded={rows} onOpen={openSubmission} />
          </TabbedPane>
        }
        code={
          <WorkspacePane
            label="solve.py"
            icon={<Code2 />}
            flush
            deskHeader
            footer={
              <>
                <Button
                  variant="outline"
                  onClick={test}
                  busy={testing !== null}
                  disabled={running || inserting || ended}
                >
                  {RUN}
                </Button>
                <Button
                  variant={settled ? 'outline' : 'default'}
                  onClick={submit}
                  aria-keyshortcuts="Meta+Enter Control+Enter"
                  busy={running}
                  disabled={testing !== null || inserting || ended}
                >
                  {submitLabel(solvedTab)}
                  <SubmitShortcut />
                </Button>
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  {solve !== null && !ended && (
                    <Button variant="ghost" size="compact" onClick={restore}>
                      {RESTORE_SOLVE}
                    </Button>
                  )}
                </div>
              </>
            }
          >
            <EditorWithResults
              tab={resultsTab}
              onTab={setTab}
              grow={tested?.run.id ?? (made ? made.attempt.id : undefined)}
              solved={
                solvedTab && <SolvedPanel view={solvedSummary} next={nextAct} other={otherAct} />
              }
              testcase={
                <Testcases
                  drafts={drafts}
                  names={names}
                  onChange={editCases}
                  onReset={() => editCases(null)}
                  invalid={invalid}
                  disabled={ended}
                  reveal={added}
                />
              }
              status={status}
              editor={
                <CodeEditor
                  // what was typed survives a reload and a pane remounted at a
                  // new width; a first visit starts on the signature
                  autoFocus={false}
                  initial={() => code.current ?? initial}
                  onChange={(text) => {
                    code.current = text
                    typed.set(text)
                    keepDraft(user, draftKey, sittingId, text, restored.current ?? keptRestored)
                  }}
                  onSubmit={submit}
                  handle={editor}
                  readOnly={ended || inserting}
                />
              }
            >
              {results === 'pending' ? (
                <PendingCaseList labels={pendingCases(testing ?? 0)} />
              ) : shown && tested ? (
                // the last run stays readable, dimmed and out of reach, until the next replaces it
                <div inert={results === 'stale'} className={cn(results === 'stale' && 'opacity-50')}>
                  <CaseList key={tested.run.id} lines={shown.cases} />
                </div>
              ) : (
                <p className="p-4 text-meta text-muted-foreground">{RESULTS_EMPTY}</p>
              )}
              {assisted && sittingId !== null && !ended && (
                <div className="p-4">
                  <AssistedRun
                    sittingId={sittingId}
                    code={() => code.current ?? initial}
                    disabled={inserting}
                  />
                </div>
              )}
            </EditorWithResults>
          </WorkspacePane>
        }
        assistant={
          assisted &&
          sittingId !== null && (
            <WorkspacePane
              label={ended ? 'Assistant transcript' : 'Assistant'}
              icon={<Sparkles />}
              deskHeader
            >
              <AssistantPanel
                key={sittingId}
                sittingId={sittingId}
                ended={ended}
                files={() => ({ 'solve.py': code.current ?? initial })}
                onInsert={insertSuggestion}
                disabled={inserting || running || moving}
              />
            </WorkspacePane>
          )
        }
      />
    </WorkspaceFrame>
  )
}
