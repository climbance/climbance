import {
  beforeRun,
  FORM_LATER,
  nextHint,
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
  RUNNING,
  runRecall,
  SHOW_THE_FORM,
} from '@climb/core'
import { Code2, FileText } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'

import { api, type Hint, type Prompted, type RecallAttempt } from '@/api/client'
import { CodeEditor } from '@/components/CodeEditor'
import { WorkspacePane } from '@/components/CodingWorkspace'
import { ErrorLine } from '@/components/ErrorLine'
import { PythonCode } from '@/components/PythonCode'
import { RecallPrompt } from '@/components/RecallPrompt'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// one recall: the prompt, then the user's recall beside the form, in panes that
// keep their place through every state. `web-app/pages/cards/recall/`
export function RecallScreen({ slug, prompt }: { slug: string; prompt: Prompted }) {
  const template = prompt.template_slug
  const code = useRef(recallBlank(prompt.signature))
  const [taken, setTaken] = useState<{ hint: Hint; text: string }[]>([])
  const [running, setRunning] = useState(false)
  const [graded, setGraded] = useState<RecallAttempt | null>(null)
  const [form, setForm] = useState<string | null>(null)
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
    if (graded !== null || running) return
    setRunning(true)
    setRefused(null)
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
  }

  const verdict = graded && recallVerdict(graded.results ?? [])
  const hints = graded?.hints ?? []

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
      <RecallPrompt trigger={prompt.trigger} taken={taken} offered={graded === null} onHint={hint} />

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        <WorkspacePane
          label={RECALL_YOURS}
          icon={<Code2 />}
          flush
          actions={
            verdict && (
              <span className={cn('font-semibold', verdict.passed ? 'text-verdict-passed' : 'text-verdict-wrong')}>
                {verdict.text}
              </span>
            )
          }
          footer={
            <Footer>
              {graded ? (
                <span className="text-meta text-muted-foreground">
                  {recallSummary(graded.results ?? [], hints)}
                </span>
              ) : (
                <>
                  <span className="text-meta text-muted-foreground">{beforeRun(prompt.cases.length)}</span>
                  <Button className="ml-auto" onClick={run} disabled={running}>
                    {running ? RUNNING : RUN_CASES}
                  </Button>
                </>
              )}
            </Footer>
          }
        >
          {/* the code as it ran, unchangeable once graded */}
          <CodeEditor
            key={graded ? 'graded' : 'recall'}
            initial={graded ? graded.code : () => code.current}
            onChange={(typed) => (code.current = typed)}
            onSubmit={run}
            readOnly={graded !== null}
            autoFocus={graded === null}
          />
        </WorkspacePane>

        <WorkspacePane
          label={RECALL_FORM}
          icon={<FileText />}
          footer={
            <Footer>
              {graded && (
                <>
                  <span className="text-meta text-muted-foreground">
                    {recallConsequence(
                      { created_at: graded.created_at, cold: verdict!.passed && hints.length === 0 },
                      prompt.check_opens,
                    )}
                  </span>
                  <Button asChild className="ml-auto">
                    <Link to={`/algorithms/cards/${encodeURIComponent(slug)}/recall`}>{RECALL_ANOTHER_FORM}</Link>
                  </Button>
                </>
              )}
            </Footer>
          }
        >
          {form !== null ? (
            <PythonCode code={form} />
          ) : (
            <Placeholder>
              {graded ? (
                <Button variant="outline" size="sm" onClick={() => void showForm()}>
                  {SHOW_THE_FORM}
                </Button>
              ) : (
                FORM_LATER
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
  return (
    <div className="flex min-h-9 w-full flex-wrap items-center gap-3">
      {children}
    </div>
  )
}

function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 rounded-md border border-dashed p-6 text-center text-meta text-muted-foreground">
      {children}
    </div>
  )
}
