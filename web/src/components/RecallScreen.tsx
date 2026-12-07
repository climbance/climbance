import {
  beforeRun,
  CASE_DETAILS,
  caseRows,
  compareLines,
  differingLines,
  DIFFERENT_APPROACH,
  FORM_LATER,
  HIDE_DETAILS,
  linesDiffer,
  nextHint,
  NOT_YET,
  PRACTISING_FORM,
  practiceLine,
  RECALL_ANOTHER_FORM,
  RECALL_FORM,
  RECALL_YOURS,
  recallBlank,
  recallConsequence,
  recallRefused,
  recallSummary,
  recallVerdict,
  requestHint,
  revealForm,
  RUN_CASES,
  RUN_PRACTICE,
  runningNote,
  runPractice,
  runRecall,
  SHOW_THE_FORM,
  TRY_AGAIN,
} from '@climb/core'
import { Code2, FileText } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'

import {
  api,
  type Hint,
  type Prompted,
  type RecallAttempt,
  type RecallPractice,
} from '@/api/client'
import { BusyButton } from '@/components/BusyButton'
import { CodeEditor } from '@/components/CodeEditor'
import { WorkspacePane } from '@/components/CodingWorkspace'
import { ErrorLine } from '@/components/ErrorLine'
import { CaseList } from '@/components/CaseList'
import { RecallPrompt } from '@/components/RecallPrompt'
import { markedLines, useMergedPanes } from '@/components/useMergedPanes'
import { Button } from '@/components/ui/button'
import { useMedia } from '@/lib/media'
import { cn } from '@/lib/utils'

// Tailwind's lg, where the panes stand side by side
const DESK = '(min-width: 64rem)'

// one recall: the prompt, then the user's recall beside the form, in panes that
// keep their place through every state. `web-app/pages/cards/recall/`
export function RecallScreen({ slug, prompt }: { slug: string; prompt: Prompted }) {
  const template = prompt.template_slug
  const code = useRef(recallBlank(prompt.signature))
  const [taken, setTaken] = useState<{ hint: Hint; text: string }[]>([])
  const [running, setRunning] = useState(false)
  const [graded, setGraded] = useState<RecallAttempt | null>(null)
  // null until Try again; then the last practice run, or none yet
  const [practice, setPractice] = useState<{ last: RecallPractice | null } | null>(null)
  const [form, setForm] = useState<string | null>(null)
  const [details, setDetails] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)

  async function hint(asked: Hint) {
    if (asked !== nextHint(taken.map((one) => one.hint))) return
    const got = await requestHint(api, slug, template, asked)
    if (got.ok) setTaken([...taken, got.value])
    else setRefused(got.refused)
  }

  async function showForm() {
    const known = taken.find((one) => one.hint === 'form')?.text
    setForm(known ?? (await revealForm(api, slug, template)))
  }

  async function run() {
    if (running || (graded !== null && practice === null)) return
    setRunning(true)
    setRefused(null)
    if (graded === null) {
      const out = await runRecall(
        api,
        slug,
        template,
        code.current,
        taken.map((one) => one.hint),
      )
      setRunning(false)
      if (!out.ok) return setRefused(out.refused)
      setGraded(out.value)
      if (recallVerdict(out.value.results ?? []).passed) await showForm()
      return
    }
    // a practice run: stored apart, and the graded recall stands as it was
    const out = await runPractice(api, slug, template, code.current)
    setRunning(false)
    if (!out.ok) return setRefused(out.refused)
    setPractice({ last: out.value })
  }

  function tryAgain() {
    if (graded) code.current = graded.code
    setDetails(false)
    setPractice({ last: null })
  }

  const verdict = graded && recallVerdict(graded.results ?? [])
  const hints = graded?.hints ?? []
  const editable = graded === null || practice !== null
  // the case details follow the latest run, graded or practice
  const shown = practice?.last ?? graded
  // the graded code against the form, highlighted only where the two read as
  // one form: a different approach would be all highlight
  const compared =
    graded && form !== null && practice === null ? compareLines(graded.code, form) : null
  const desk = useMedia(DESK)
  // aligned side by side on a desk; stacked on a phone, each pane marks its own lines
  const merging = (compared?.similar ?? false) && desk
  const marks = compared?.similar && !desk ? differingLines(graded!.code, form!) : null
  const panes = useMergedPanes(merging ? graded!.code : null, merging ? form : null)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
      <RecallPrompt
        trigger={prompt.trigger}
        taken={taken}
        offered={graded === null}
        onHint={hint}
      />

      {/* stacked on a phone, your recall above the form, each pane as tall as
          its content and the editor at least ten lines */}
      <div className="grid gap-3 max-lg:[&_.cm-editor]:min-h-56 lg:min-h-0 lg:flex-1 lg:grid-cols-2">
        <WorkspacePane
          label={RECALL_YOURS}
          icon={<Code2 />}
          flush
          actions={
            verdict && (
              <span
                className={cn(
                  'font-semibold',
                  verdict.passed ? 'text-verdict-passed' : 'text-verdict-wrong',
                )}
              >
                {verdict.text}
              </span>
            )
          }
          footer={
            <Footer>
              <span aria-live="polite" className="min-w-0 flex-1 text-meta text-muted-foreground">
                {running
                  ? runningNote(prompt.cases.length)
                  : graded === null
                    ? beforeRun(prompt.cases.length)
                    : practice !== null
                      ? practiceLine(practice.last?.results ?? null)
                      : compared
                        ? compared.similar
                          ? linesDiffer(compared.differing)
                          : DIFFERENT_APPROACH
                        : recallSummary(graded.results ?? [], hints)}
              </span>
              {shown && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-expanded={details}
                  onClick={() => setDetails(!details)}
                >
                  {details ? HIDE_DETAILS : CASE_DETAILS}
                </Button>
              )}
              {editable && (
                <BusyButton onClick={run} busy={running}>
                  {graded === null ? RUN_CASES : RUN_PRACTICE}
                </BusyButton>
              )}
            </Footer>
          }
        >
          <div className="flex h-full flex-col">
            <div className="min-h-0 flex-1">
              {/* the code as it ran, unchangeable once graded until Try again */}
              {merging ? (
                <div ref={panes.left} className="h-full" />
              ) : (
                <CodeEditor
                  key={
                    graded === null
                      ? 'recall'
                      : practice !== null
                        ? 'practice'
                        : marks
                          ? 'marked'
                          : 'graded'
                  }
                  initial={graded && practice === null ? graded.code : () => code.current}
                  extensions={marks ? [markedLines(marks.yours, 'a')] : []}
                  onChange={(typed) => (code.current = typed)}
                  onSubmit={run}
                  readOnly={!editable}
                  autoFocus={editable}
                />
              )}
            </div>
            {details && shown && (
              <div className="max-h-[50%] shrink-0 overflow-auto border-t">
                <CaseList lines={caseRows(shown.results ?? [], prompt.cases)} />
              </div>
            )}
          </div>
        </WorkspacePane>

        <WorkspacePane
          label={RECALL_FORM}
          icon={<FileText />}
          flush
          footer={
            <Footer>
              {graded && (
                <>
                  <span className="min-w-0 flex-1 text-meta text-muted-foreground">
                    {recallConsequence(
                      {
                        created_at: graded.created_at,
                        cold: verdict!.passed && hints.length === 0,
                      },
                      prompt.check_opens,
                    )}
                  </span>
                  <Button asChild>
                    <Link to={`/algorithms/cards/${encodeURIComponent(slug)}/recall`}>
                      {RECALL_ANOTHER_FORM}
                    </Link>
                  </Button>
                </>
              )}
            </Footer>
          }
        >
          {form !== null && merging ? (
            <div ref={panes.right} className="h-full" />
          ) : form !== null ? (
            <CodeEditor
              key={marks ? 'marked' : 'plain'}
              initial={form}
              extensions={marks ? [markedLines(marks.form, 'b')] : []}
              onChange={() => {}}
              onSubmit={() => {}}
              readOnly
              autoFocus={false}
            />
          ) : (
            <Placeholder>
              {graded === null ? (
                FORM_LATER
              ) : (
                // a failed recall: the form waits for a press, so the user may
                // try again from memory first
                <>
                  <p>{practice === null ? NOT_YET : PRACTISING_FORM}</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {practice === null && (
                      <Button variant="outline" size="sm" onClick={tryAgain}>
                        {TRY_AGAIN}
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => void showForm()}>
                      {SHOW_THE_FORM}
                    </Button>
                  </div>
                </>
              )}
            </Placeholder>
          )}
        </WorkspacePane>
      </div>
      {refused && <ErrorLine>{recallRefused(refused)}</ErrorLine>}
    </div>
  )
}

// a row the height of a press in every state, so nothing under it moves
function Footer({ children }: { children: ReactNode }) {
  return <div className="flex min-h-9 w-full flex-wrap items-center gap-3">{children}</div>
}

function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="h-full p-4">
      <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 rounded-md border border-dashed p-6 text-center text-meta text-muted-foreground">
        {children}
      </div>
    </div>
  )
}
