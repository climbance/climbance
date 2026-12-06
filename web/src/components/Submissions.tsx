import {
  CODE_HEADING,
  FAILURE_ERROR,
  FAILURE_EXPECTED,
  FAILURE_RETURNED,
  NO_SUBMISSIONS,
  OF,
  REVIEW_SUBMISSION,
  REVIEW_SUBMISSION_NOTE,
  REVIEWED,
  submissionRead,
  submissionRows,
  TEST_RUN_CASES,
  TESTCASES_FULL,
  USE_AS_TESTCASE,
} from '@climb/core'
import { useState } from 'react'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { ClaimForm } from '@/components/ClaimPrompt'
import { Loaded } from '@/components/Loaded'
import { PickList, PickRow } from '@/components/PickRow'
import { PythonCode } from '@/components/PythonCode'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { CaseStrip, Value } from '@/components/Verdict'
import { cn } from '@/lib/utils'
import { OUTCOME, type Outcome } from '@/lib/verdicts'

// a submission open in a tab of its own, named by its verdict
export interface OpenedSubmission {
  id: string
  title: string
  outcome: Outcome
}

// the user's submissions on the problem, newest first, each opening as a tab
export function SubmissionList({
  problemId,
  version,
  onOpen,
}: {
  problemId: string
  // bumped by a submission or a review, so the list reads again
  version: number
  onOpen: (tab: OpenedSubmission) => void
}) {
  const [now] = useState(() => Date.now())
  const loaded = useLoaded(
    (signal) =>
      api.GET('/api/problems/{problem_id}/submissions', {
        params: { path: { problem_id: problemId } },
        signal,
      }),
    `submissions:${problemId}`,
    version,
  )
  return (
    <Loaded of={OF.submissions} state={loaded}>
      {(rows) => {
        if (!rows.length) return <p className="text-meta text-muted-foreground">{NO_SUBMISSIONS}</p>
        return (
          <div className="-mx-4 -my-2">
            <PickList>
              {submissionRows(rows, now).map((row) => (
                <PickRow
                  key={row.id}
                  onOpen={() => onOpen({ id: row.id, title: row.title, outcome: row.outcome })}
                  lead={<span aria-hidden className={cn('size-2 shrink-0 rounded-full', OUTCOME[row.outcome].mark)} />}
                  title={row.title}
                  note={[row.when, ...row.marks, row.reviewed ? REVIEWED : null].filter(Boolean).join(' · ')}
                  stats={[
                    { label: '', value: row.cases },
                    ...(row.time ? [{ label: '', value: row.time }] : []),
                  ]}
                />
              ))}
            </PickList>
          </div>
        )
      }}
    </Loaded>
  )
}

// one submission whole: its verdict, its first failing case and its code
export function SubmissionDetail({
  attemptId,
  names,
  drilled,
  testcases,
  onUseCase,
  onReviewed,
}: {
  attemptId: string
  names: string[] | null
  drilled: string | null
  // how many cases the Testcase tab holds, which bounds Use as testcase
  testcases: number
  onUseCase: (args: unknown[]) => void
  onReviewed: () => void
}) {
  const [reviewing, setReviewing] = useState(false)
  const [version, setVersion] = useState(0)
  const loaded = useLoaded(
    (signal) =>
      api.GET('/api/attempts/{attempt_id}', {
        params: { path: { attempt_id: attemptId } },
        signal,
      }),
    `submission:${attemptId}`,
    version,
  )
  return (
    <Loaded of={OF.submission} state={loaded}>
      {(read) => {
        const view = submissionRead(read, names)
        const full = testcases >= TEST_RUN_CASES
        return (
          <div className="space-y-section text-meta">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className="min-w-0 space-y-0.5">
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <span role="status" className={cn('text-heading font-semibold', OUTCOME[view.outcome].text)}>
                    {view.title}
                  </span>
                  <span className="text-muted-foreground">{view.cases}</span>
                </p>
                <p className="text-muted-foreground">
                  {[view.submitted, view.time, ...view.marks].filter(Boolean).join(' · ')}
                </p>
              </div>
              {read.attempt.assistance == null && (
                <div className="ml-auto">
                  {read.reviewed ? (
                    <span className="text-muted-foreground">{REVIEWED}</span>
                  ) : (
                    <Dialog open={reviewing} onOpenChange={setReviewing}>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm">
                          {REVIEW_SUBMISSION}
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
                        <DialogHeader>
                          <DialogTitle>{REVIEW_SUBMISSION}</DialogTitle>
                          <DialogDescription>{REVIEW_SUBMISSION_NOTE}</DialogDescription>
                        </DialogHeader>
                        {reviewing && (
                          <ClaimForm
                            attempt={read.attempt}
                            modes={read.modes ?? []}
                            position={null}
                            code={null}
                            techniques={read.techniques ?? []}
                            drilled={drilled}
                            onClaimed={() => {
                              setReviewing(false)
                              setVersion((one) => one + 1)
                              onReviewed()
                            }}
                          />
                        )}
                      </DialogContent>
                    </Dialog>
                  )}
                </div>
              )}
            </div>
            <CaseStrip results={read.verification?.results ?? []} />
            {view.failure && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={cn('font-medium', OUTCOME[view.failure.outcome].text)}>
                    {view.failure.title}
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    disabled={full}
                    title={full ? TESTCASES_FULL : undefined}
                    onClick={() => view.failure && onUseCase(view.failure.args)}
                  >
                    {USE_AS_TESTCASE}
                  </Button>
                </div>
                {view.failure.inputs.map((one) => (
                  <Value key={one.name} label={`${one.name} =`} text={one.text} />
                ))}
                {view.failure.returnedText !== null && (
                  <Value label={FAILURE_RETURNED} text={view.failure.returnedText} />
                )}
                <Value label={FAILURE_EXPECTED} text={view.failure.expectedText} />
                {view.failure.error && <Value label={FAILURE_ERROR} text={view.failure.error} />}
              </div>
            )}
            {view.code && (
              <div className="space-y-1">
                <p className="text-muted-foreground">{CODE_HEADING}</p>
                <PythonCode code={view.code} />
              </div>
            )}
          </div>
        )
      }}
    </Loaded>
  )
}
