import {
  AI_ATTEMPTS,
  AI_DOCUMENTS,
  AI_END,
  AI_ENDED,
  AI_GRADING,
  AI_INTERFACE,
  budgetText,
  tokensText,
  AI_REFERENCE,
  AI_RUN_VISIBLE,
  AI_SUBMIT_HIDDEN,
  AI_TASKS_TITLE,
  AI_VISIBLE,
  FIX_PROMPT,
  FIX_TITLE,
  aiTaskFacts,
  faultText,
  endAISitting,
  gradingRunning,
  ablationLine,
  gradingVerdict,
  hiddenLeftText,
  latestHidden,
  openAISitting,
  readAISitting,
  scoreText,
  sliceRows,
  stagesVerdict,
  submitAI,
  type AIGraded,
  type AISet,
  type AISittingView,
} from '@climb/core'
import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'

import { api } from '@/api/client'
import { AIDecisionPanel } from '@/components/AIDecisionPanel'
import { CodeEditor } from '@/components/CodeEditor'
import { ErrorLine } from '@/components/ErrorLine'
import { Inline } from '@/components/Inline'
import { BackLink } from '@/components/BackLink'
import { WorkspaceColumns, WorkspaceEditor, WorkspaceHeader } from '@/components/CodingWorkspace'
import { Panel } from '@/components/Panel'
import { SectionHeading } from '@/components/SectionHeading'
import { Button } from '@/components/ui/button'
import { useKnowledge } from '@/knowledge/context'
import { draftOf, keepDraft } from '@/lib/draft'
import { cn } from '@/lib/utils'

// how often the page reads a sitting while a grading runs
const POLL_MS = 4000

// one learner's sitting on one AI task: `web-app/pages/practice/ai-task/`
export function AITaskPage() {
  const { taskId = '' } = useParams()
  // a fix names its planted fault; none opens a build
  const fix = useSearchParams()[0].get('fix')
  const { user } = useKnowledge()
  const [view, setView] = useState<AISittingView | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const code = useRef<string | null>(null)
  // the draft key: a task holds one sitting open per build and per fix
  const key = fix ? `ai:${taskId}:${fix}` : `ai:${taskId}`

  useEffect(() => {
    let live = true
    void openAISitting(api, taskId, fix).then((opened) => {
      if (!live) return
      if (opened.ok) setView(opened.value)
      else setRefused(opened.refused)
    })
    return () => {
      live = false
    }
  }, [taskId, fix])

  const sittingId = view?.sitting.id
  const running = view ? gradingRunning(view) : false
  useEffect(() => {
    if (!sittingId || !running) return
    const timer = setInterval(() => {
      void readAISitting(api, sittingId).then((read) => {
        if (read.ok) setView(read.value)
      })
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [sittingId, running])

  async function send(set: AISet) {
    if (!view || code.current === null) return
    setRefused(null)
    const sent = await submitAI(api, view.sitting.id, code.current, set)
    if (!sent.ok) return setRefused(sent.refused)
    const read = await readAISitting(api, view.sitting.id)
    if (read.ok) setView(read.value)
  }

  async function end() {
    if (!view) return
    const ended = await endAISitting(api, view.sitting.id)
    if (ended.ok) setView(ended.value)
    else setRefused(ended.refused)
  }

  const back = <BackLink to="/ai-engineering/tasks" label={AI_TASKS_TITLE} />
  const title = fix ? FIX_TITLE : 'Build a retriever'
  if (!view || !user)
    return (
      <section className="flex flex-col">
        <WorkspaceHeader navigation={back} title={title} />
        {refused && (
          <div className="px-4 pt-3">
            <ErrorLine>{refused}</ErrorLine>
          </div>
        )}
      </section>
    )

  const over = view.sitting.ended_at != null
  // a draft of this browser's first, then the last code submitted, then the starter
  const last = view.attempts.at(-1)?.attempt.code
  const initial = draftOf(user, key)?.code ?? last ?? view.task.starter
  if (code.current === null) code.current = initial
  const hidden = latestHidden(view)
  // the decision comes first: a hidden grading's ablation would answer it
  const decisionOwed = view.decision != null && view.decision.answer == null

  return (
    <section className="flex flex-col">
      <WorkspaceHeader navigation={back} title={title} />
      {refused && (
        <div className="px-4 pt-3">
          <ErrorLine>{refused}</ErrorLine>
        </div>
      )}
      <WorkspaceColumns labels={['Task', 'Code']}>
        <div className="min-w-0 space-y-section">
          <div className="space-y-stack">
            <p className="text-meta text-muted-foreground">{aiTaskFacts(view)}</p>
            <p>{view.task.setting}</p>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-meta">
            {AI_INTERFACE.map((line) => (
              <li key={line}>
                <Inline text={line} />
              </li>
            ))}
          </ul>
          {budgetText(view.task) && (
            <p className="text-meta font-medium">{budgetText(view.task)}</p>
          )}
          {view.fault && (
            <Panel className="space-y-1 text-meta">
              <div className="font-medium">{FIX_TITLE}</div>
              <div>{faultText(view, hidden) ?? FIX_PROMPT}</div>
            </Panel>
          )}
          {view.decision && (
            <AIDecisionPanel
              view={view}
              decision={view.decision}
              onDecided={setView}
              onRefused={setRefused}
            />
          )}
          <SliceTable view={view} />
          {view.reference && (
            <Panel className="space-y-1 text-meta">
              <div className="font-medium">{AI_REFERENCE}</div>
              <div>
                {scoreText(view.reference.score)} ·{' '}
                {Object.entries(view.reference.slice_scores)
                  .map(([slice, score]) => `${slice} ${scoreText(score)}`)
                  .join(' · ')}
              </div>
            </Panel>
          )}
          <details>
            <summary className="cursor-pointer text-meta font-medium">
              {AI_VISIBLE} ({view.task.visible.length})
            </summary>
            <ul className="mt-stack space-y-1 text-meta">
              {view.task.visible.map((one) => (
                <li key={one.id}>
                  <span className="text-muted-foreground">{one.slice}</span> · {one.input} →{' '}
                  <span className="font-mono">{one.expected.join(', ')}</span>
                </li>
              ))}
            </ul>
          </details>
          <details>
            <summary className="cursor-pointer text-meta font-medium">
              {AI_DOCUMENTS} ({view.task.documents.length})
            </summary>
            <ul className="mt-stack space-y-1 text-meta">
              {view.task.documents.map((one) => (
                <li key={one.id}>
                  <span className="font-mono">{one.id}</span> {one.text}
                </li>
              ))}
            </ul>
          </details>
        </div>
        <WorkspaceEditor
          editor={
            <CodeEditor
              initial={() => code.current ?? initial}
              readOnly={over}
              onChange={(typed) => {
                code.current = typed
                keepDraft(user, key, view.sitting.id, typed)
              }}
              onSubmit={() => void send('visible')}
            />
          }
          footer={
            over ? (
              <p className="text-meta text-muted-foreground">{AI_ENDED}</p>
            ) : (
              <div className="flex flex-wrap items-center gap-stack">
                <Button disabled={running} onClick={() => void send('visible')}>
                  {AI_RUN_VISIBLE}
                </Button>
                <Button
                  variant="outline"
                  disabled={running || view.hidden_left === 0 || decisionOwed}
                  onClick={() => void send('hidden')}
                >
                  {AI_SUBMIT_HIDDEN}
                </Button>
                <Button variant="ghost" disabled={running} onClick={() => void end()}>
                  {AI_END}
                </Button>
              </div>
            )
          }
        >
          <div className="space-y-stack">
            <p className="text-meta text-muted-foreground">{hiddenLeftText(view.hidden_left)}</p>
            {running && <p className="text-meta">{AI_GRADING}</p>}
            {hidden && <p className="text-meta font-medium">{gradingVerdict(hidden)}</p>}
            {hidden && tokensText(view.task, hidden) && (
              <p className="text-meta">{tokensText(view.task, hidden)}</p>
            )}
            {hidden && stagesVerdict(hidden) && (
              <p className="text-meta">{stagesVerdict(hidden)}</p>
            )}
            {view.attempts.length > 0 && (
              <section className="space-y-stack">
                <SectionHeading title={AI_ATTEMPTS} count={view.attempts.length} />
                {[...view.attempts].reverse().map((one) => (
                  <GradedRow key={one.attempt.id} one={one} view={view} />
                ))}
              </section>
            )}
          </div>
        </WorkspaceEditor>
      </WorkspaceColumns>
    </section>
  )
}

function SliceTable({ view }: { view: AISittingView }) {
  const rows = sliceRows(view, latestHidden(view))
  return (
    <table className="w-full text-meta">
      <thead className="text-muted-foreground">
        <tr className="text-left">
          <th className="font-normal">Slice</th>
          <th className="font-normal">Hidden cases</th>
          <th className="font-normal">Floor</th>
          <th className="font-normal">Your hidden score</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.slice}>
            <td>{row.slice}</td>
            <td>{row.hidden}</td>
            <td>{scoreText(row.floor)}</td>
            <td className={cn(row.under && 'font-medium text-destructive')}>
              {row.score == null ? '–' : scoreText(row.score)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function GradedRow({ one, view }: { one: AIGraded; view: AISittingView }) {
  const grading = one.grading
  if (!grading)
    return (
      <Panel className="text-meta text-muted-foreground">
        {one.attempt.set} set · {one.running ? 'grading…' : 'not graded: the grading was lost'}
      </Panel>
    )
  const cases = new Map(view.task.visible.map((c) => [c.id, c]))
  const missed = (grading.cases ?? []).filter((c) => c.score < 1)
  return (
    <Panel className="space-y-1 text-meta">
      <div>{gradingVerdict(grading)}</div>
      {tokensText(view.task, grading) && (
        <div className="text-muted-foreground">{tokensText(view.task, grading)}</div>
      )}
      {grading.error && <pre className="overflow-x-auto font-mono text-micro">{grading.error}</pre>}
      {grading.fault && <div className="text-muted-foreground">{grading.fault}</div>}
      {grading.ablations.length > 0 && (
        <ul className="space-y-1 text-muted-foreground">
          {grading.ablations.map((one) => (
            <li key={one.stage} className={cn(!one.earned && 'font-medium text-foreground')}>
              {ablationLine(one)}
            </li>
          ))}
        </ul>
      )}
      {missed.length > 0 && (
        <details>
          <summary className="cursor-pointer">{missed.length} visible cases missed</summary>
          <ul className="mt-1 space-y-1">
            {missed.map((c) => (
              <li key={c.case_id}>
                {cases.get(c.case_id)?.input} · expected{' '}
                <span className="font-mono">{cases.get(c.case_id)?.expected.join(', ')}</span> ·
                returned <span className="font-mono">{c.answer.join(', ') || 'nothing'}</span>
                {c.error && <span className="text-destructive"> · raised an error</span>}
                {c.over_budget && (
                  <span className="text-destructive">
                    {' '}
                    · over the token budget at {c.tokens} tokens
                  </span>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  )
}
