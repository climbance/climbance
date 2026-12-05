import {
  CLOCK_UNTIMED,
  CLOCK_RUNNING,
  clockState,
  editorOpening,
  END_KEEP,
  endNote,
  END_TITLE,
  RESTORE_SOLVE,
  REVIEW_ATTEMPTS,
  REVIEW_ATTEMPTS_NOTE,
  RESULTS_EMPTY,
  runLabel,
  runTests,
  testRunView,
  type Tested,
  caseDraft,
  parameters,
  parsedCases,
  type CaseDraft,
  SITTING_END,
  SITTING_ENDED,
  sittingBack,
  type ProblemFrom,
  sittingRefused,
  submitLabel,
  OF,
  SUBMIT_KEYS,
  type ClockMove,
  type Moved,
  moveSitting,
  PracticeClock,
  nextRung,
  nextRungAfter,
  sittingControls,
  submitToSitting,
  submissionView,
  TOUCH_MS,
  touchSitting,
} from '@climb/core'
import { ArrowRight, Code2, FileText, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { AssistantPanel } from '@/components/AssistantPanel'
import { AssistedRun } from '@/components/AssistedRun'
import { api, type Submitted } from '@/api/client'
import { described } from '@/api/useLoaded'
import { useLoaded } from '@/api/useLoaded'
import { ErrorLine } from '@/components/ErrorLine'
import {
  EditorWithResults,
  type ResultsTab,
  PracticePanes,
  WorkspaceHeader,
  WorkspacePane,
} from '@/components/CodingWorkspace'
import { BackLink } from '@/components/BackLink'
import { ClaimPrompt } from '@/components/ClaimPrompt'
import { CodeEditor, type EditorHandle } from '@/components/CodeEditor'
import { ElapsedClock } from '@/components/ElapsedClock'
import { Loaded } from '@/components/Loaded'
import { Markdown } from '@/components/Markdown'
import { ProblemFacts } from '@/components/ProblemFacts'
import { ReportProblem } from '@/components/ReportProblem'
import { TestRunResults } from '@/components/TestRunResults'
import { Testcases } from '@/components/Testcases'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Verdict } from '@/components/Verdict'
import { cn } from '@/lib/utils'
import { OUTCOME } from '@/lib/verdicts'
import { DEVICE } from '@/knowledge/copy'
import { casesOf, draftOf, keepCases, keepDraft } from '@/lib/draft'
import { fromPath } from '@/lib/paths'
import { useKnowledge } from '@/knowledge/context'

type Props = {
  problemId: string
  // the technique the claim answers for: the card's own, or the pick's
  drilled: string | null
  card: string | null
  from: ProblemFrom
}

// the problem's page once its statement is served. No sitting exists until the
// first clock press, test run or submission mints one, and `?sitting=` then names it, so
// a reload reads that sitting, ended or not: `web-app/pages/problems/problem/`
// the platform's monotonic clock, which a reading's arrival is stamped with
const now = () => performance.now()

export function SittingView({ problemId, drilled, card, from }: Props) {
  const [search, setSearch] = useSearchParams()
  const { user } = useKnowledge()
  // read once: the page names the sitting it minted without reading it again
  const [named] = useState(() => search.get('sitting'))
  // the way back: the page the problem came from. An ended sitting stays on
  // the page, so the solve reads back
  const back = { to: fromPath(from), label: sittingBack(from) }
  const [reviewOpen, setReviewOpen] = useState(false)
  const loaded = useLoaded(
    async (signal) => {
      // without `?sitting=` the statement comes with the sitting running on
      // the problem, where one runs
      const answer =
        named === null
          ? await api.GET('/api/problems/{problem_id}/statement', {
              params: { path: { problem_id: problemId } },
              signal,
            })
          : await api.GET('/api/sittings/{sitting_id}', {
              params: { path: { sitting_id: named } },
              signal,
            })
      // stamped on arrival: the clock counts on from the moment this reading
      // reached the page
      return { ...answer, data: answer.data && { ...answer.data, receivedAt: performance.now() } }
    },
    `statement:${problemId}:${named ?? ''}`,
  )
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
  const editor = useRef<EditorHandle>(null)
  // set by the restore press, and kept with the draft so a reload keeps it
  const restored = useRef<boolean | null>(null)
  const [running, setRunning] = useState(false)
  const [inserting, setInserting] = useState(false)
  const [submitted, setSubmitted] = useState<Submitted | null>(null)
  const [testing, setTesting] = useState(false)
  // the last test run, shown until the next submission
  const [tested, setTested] = useState<Tested | null>(null)
  // the cases as edited here, none while the samples stand
  const [edited, setEdited] = useState<CaseDraft[] | null | undefined>(undefined)
  const [invalid, setInvalid] = useState<[number, number] | null>(null)
  const [tab, setTab] = useState<ResultsTab | null>(null)
  const [submissions, setSubmissions] = useState(0)
  const [refused, setRefused] = useState<string | null>(null)
  // the sitting as the last pause or resume left it, over the one first loaded,
  // with the engine's elapsed time and when the page received it
  const [moved, setMoved] = useState<Moved | null>(null)
  const [moving, setMoving] = useState(false)
  const [actions] = useState(() => new PracticeClock())
  const accept = useCallback(
    (reading: Moved) => {
      actions.accept(reading)
      setMoved(reading)
    },
    [actions],
  )

  const current = moved?.sitting ?? loaded.data?.sitting ?? null
  const sittingId = current?.id ?? null
  const clockNow = clockState(current)
  const { ended } = clockNow
  const controls = sittingControls(clockNow, sittingId)
  const solvedNow = (submitted ?? loaded.data?.last ?? null)?.attempt.solved === true
  // a solve leaves the sitting running: `api/sitting.md`
  const settled = ended || solvedNow
  const assisted = current?.assistance === 'assisted'
  const draftKey = assisted ? `assisted:${problemId}` : problemId
  const [after, setAfter] = useState<{ problemId: string; title: string } | null>(null)
  useEffect(() => {
    if (!settled || card === null || assisted) return
    void nextRungAfter(api, card, problemId).then(setAfter)
  }, [settled, card, problemId, assisted])

  // the address names the sitting once one exists, replacing itself so the
  // way back leaves the problem rather than returning to it
  useEffect(() => {
    if (sittingId === null || search.get('sitting') === sittingId) return
    setSearch(
      (was) => {
        const next = new URLSearchParams(was)
        next.set('sitting', sittingId)
        return next
      },
      { replace: true },
    )
  }, [sittingId, search, setSearch])

  const refresh = useCallback(
    async (id: string) => {
      const read = await touchSitting(api, id, now)
      if (read.ok) accept(read.value)
    },
    [accept],
  )

  useEffect(() => {
    if (sittingId === null || !controls.touch) return
    const tick = setInterval(() => {
      void actions.run(async () => {
        if (!document.hidden && !actions.latest?.sitting.ended_at) await refresh(sittingId)
      })
    }, TOUCH_MS)
    return () => clearInterval(tick)
  }, [actions, sittingId, controls.touch, refresh])

  const applyMove = useCallback(
    async (to: ClockMove, id: string | null, quiet: boolean) => {
      setMoving(true)
      if (!quiet) setRefused(null)
      try {
        const out = await moveSitting(api, problemId, DEVICE, id, to, now)
        if (out.minted) accept(out.minted)
        if (out.ok) {
          accept(out.value)
          return out.value
        }
        if (!quiet) setRefused(out.refused)
        const target = out.minted?.sitting.id ?? id
        if (target !== null) await refresh(target)
        return null
      } finally {
        setMoving(false)
      }
    },
    [accept, problemId, refresh],
  )

  function move(to: ClockMove) {
    return actions.run(() => applyMove(to, actions.latest?.sitting.id ?? sittingId, false))
  }

  useEffect(() => {
    function onVisibility() {
      void actions.visibility(document.hidden, current, (to, id) => applyMove(to, id, true))
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [actions, applyMove, current])

  // the three readings; the page starts once the statement has loaded
  if (loaded.data === undefined)
    return (
      <Loaded of={OF.problem} state={loaded}>
        {() => null}
      </Loaded>
    )
  // the editor seeds once, so it waits for the carry. A carry that failed
  // opens the editor on the signature rather than holding the sitting
  // a draft is keyed to its user, so the editor waits for the session to name one
  if ((carried.data === undefined && carried.error === undefined) || user === null)
    return (
      <Loaded of={OF.problem} state={{ ...carried, data: undefined }}>
        {() => null}
      </Loaded>
    )

  const served = loaded.data
  const clock = moved ?? { elapsedSec: served.elapsed_sec, at: served.receivedAt }
  // a reload during the sitting restores what was typed in it, and a new
  // sitting opens on the work in progress `flows/drill-loop.md` carries
  const opened = editorOpening(
    draftOf(user, draftKey),
    sittingId,
    carried.data ?? null,
    served.signature ?? null,
    served.last ?? null,
  )
  const initial = opened.code
  // this page's own submission, else the one a reopened sitting reads back
  const verdict = submitted ?? served.last ?? null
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

  // the results strip's one line: the last test run, else the last verdict
  const shown = tested ? testRunView(tested.cases) : null
  const judged = !shown && verdict ? submissionView(verdict) : null
  const status = shown
    ? { text: shown.summary, className: shown.overall && OUTCOME[shown.overall].text }
    : judged
      ? { text: judged.verdict, className: judged.overall && OUTCOME[judged.overall].text }
      : null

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
    if (running || testing || inserting || ended) return
    setRefused(null)
    const parsed = parsedCases(drafts, names)
    if (!parsed.ok) {
      setInvalid(parsed.at)
      setTab('testcase')
      setRefused(parsed.error)
      return
    }
    setTesting(true)
    await actions.run(async () => {
      const id = actions.latest?.sitting.id ?? sittingId
      const typed = code.current ?? initial
      const ran = await runTests(api, problemId, DEVICE, id, typed, parsed.cases, now)
      if (ran.minted) accept(ran.minted)
      if (ran.ok) {
        setTested(ran.value)
        setTab('results')
      } else setRefused(ran.refused)
    })
    setTesting(false)
  }

  async function submit() {
    // the shortcut reaches here with the press disabled: an ended sitting
    // takes no submission, as on the phone
    if (running || testing || inserting || ended) return
    setRunning(true)
    setRefused(null)
    const body = { code: code.current ?? initial, restored: restored.current ?? keptRestored }
    await actions.run(async () => {
      const id = actions.latest?.sitting.id ?? sittingId
      const sent = await submitToSitting(api, problemId, DEVICE, id, body, now)
      if (sent.minted) accept(sent.minted)
      if (sent.ok) {
        setSubmitted(sent.value.submitted)
        setTested(null)
        setTab('results')
        setSubmissions((one) => one + 1)
        accept(sent.value.moved)
      } else setRefused(sent.refused)
    })
    setRunning(false)
  }

  return (
    <div className="flex h-dvh flex-none! flex-col">
      <WorkspaceHeader
        navigation={<BackLink to={back.to} label={back.label} />}
        actions={
          <>
            {/* a dot while the clock runs: the label on the press alone left
                running and stopped looking alike */}
            {clockNow.running && (
              <span
                role="img"
                aria-label={CLOCK_RUNNING}
                className="size-2 rounded-full bg-clock-running"
              />
            )}
            {clockNow.untimed ? (
              <span className="text-meta text-muted-foreground">{CLOCK_UNTIMED}</span>
            ) : (
              <ElapsedClock
                elapsedSec={clock.elapsedSec}
                receivedAt={clock.at}
                running={clockNow.running}
              />
            )}
            {ended ? (
              <span className="text-meta text-muted-foreground">{SITTING_ENDED}</span>
            ) : (
              <>
                {/* one press for the clock, as core picks it: a control
                    rather than the page's act */}
                {controls.clock && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => controls.clock && void move(controls.clock.to)}
                    disabled={moving || inserting}
                  >
                    {controls.clock.label} timer
                  </Button>
                )}
                {controls.end && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="sm" disabled={moving || inserting || running}>
                        End session
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{END_TITLE}</AlertDialogTitle>
                        <AlertDialogDescription>{endNote(verdict !== null)}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{END_KEEP}</AlertDialogCancel>
                        <AlertDialogAction onClick={() => move('end')}>
                          {SITTING_END}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </>
            )}
          </>
        }
      />
      {refused && (
        <div className="px-4 pt-3">
          <ErrorLine>{sittingRefused(refused)}</ErrorLine>
        </div>
      )}
      <PracticePanes
        problem={
          <WorkspacePane label="Problem" icon={<FileText />} deskHeader>
            <div className="space-y-3">
              <h1 className="text-heading font-semibold">{served.title}</h1>
              <ProblemFacts problemId={problemId} technique={drilled} submissions={submissions}>
                <Markdown>{served.statement}</Markdown>
              </ProblemFacts>
              <ReportProblem problemId={problemId} />
            </div>
          </WorkspacePane>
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
                  disabled={running || testing || inserting || ended}
                >
                  {runLabel(testing)}
                </Button>
                <Button
                  variant={settled ? 'outline' : 'default'}
                  onClick={submit}
                  disabled={running || testing || inserting || ended}
                >
                  {submitLabel(running)}
                </Button>
                <kbd className="hidden font-mono text-meta text-muted-foreground sm:inline">
                  {SUBMIT_KEYS}
                </kbd>
                {solve !== null && !ended && (
                  <Button variant="ghost" size="sm" className="ml-auto" onClick={restore}>
                    {RESTORE_SOLVE}
                  </Button>
                )}
              </>
            }
          >
            <EditorWithResults
              tab={tab ?? (verdict ? 'results' : 'testcase')}
              onTab={setTab}
              testcase={
                <Testcases
                  drafts={drafts}
                  names={names}
                  onChange={editCases}
                  onReset={() => editCases(null)}
                  invalid={invalid}
                  disabled={ended}
                />
              }
              status={
                status && <span className={cn('font-medium', status.className)}>{status.text}</span>
              }
              editor={
                <CodeEditor
                  // what was typed survives a reload and a pane remounted at a
                  // new width; a first visit starts on the signature
                  autoFocus={false}
                  initial={() => code.current ?? initial}
                  onChange={(typed) => {
                    code.current = typed
                    keepDraft(user, draftKey, sittingId, typed, restored.current ?? keptRestored)
                  }}
                  onSubmit={submit}
                  handle={editor}
                  readOnly={ended || inserting}
                />
              }
            >
              {tested ? (
                <TestRunResults key={tested.run.id} tested={tested} />
              ) : verdict ? (
                <Verdict submitted={verdict} />
              ) : (
                <p className="text-meta text-muted-foreground">{RESULTS_EMPTY}</p>
              )}
              {settled && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild size="sm">
                    <Link
                      to={
                        after && card
                          ? `/algorithms/problems/${encodeURIComponent(after.problemId)}?card=${encodeURIComponent(card)}`
                          : back.to
                      }
                    >
                      {after ? nextRung(after.title) : back.label}
                      <ArrowRight />
                    </Link>
                  </Button>
                  {verdict !== null && sittingId !== null && !assisted && (
                    <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
                      <DialogTrigger asChild>
                        <Button variant="ghost" size="sm" className="self-start" disabled={running}>
                          {REVIEW_ATTEMPTS}
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
                        <DialogHeader>
                          <DialogTitle>{REVIEW_ATTEMPTS}</DialogTitle>
                          <DialogDescription>{REVIEW_ATTEMPTS_NOTE}</DialogDescription>
                        </DialogHeader>
                        {reviewOpen && (
                          <ClaimPrompt
                            sittingId={sittingId}
                            drilled={drilled}
                            review
                            onDone={() => setReviewOpen(false)}
                          />
                        )}
                      </DialogContent>
                    </Dialog>
                  )}
                </div>
              )}
              {assisted && sittingId !== null && !ended && (
                <AssistedRun
                  sittingId={sittingId}
                  code={() => code.current ?? initial}
                  disabled={inserting}
                />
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
    </div>
  )
}
