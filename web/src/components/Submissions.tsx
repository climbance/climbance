import {
  CODE_HEADING,
  codeAgainstEditor,
  FAILURE_ERROR,
  FAILURE_EXPECTED,
  FAILURE_RETURNED,
  NO_SUBMISSIONS,
  OF,
  REVIEWED,
  submissionRead,
  submissionRows,
  TEST_RUN_CASES,
  TESTCASES_FULL,
  USE_AS_TESTCASE,
} from '@climb/core'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { api, type SubmissionRow } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Loaded } from '@/components/Loaded'
import { PickList, PickRow } from '@/components/PickRow'
import { Disclosure } from '@/components/Disclosure'
import { PythonCode } from '@/components/PythonCode'
import { Button } from '@/components/ui/button'
import { CaseStrip, Value } from '@/components/Verdict'
import { cn } from '@/lib/utils'
import { useWatched, type Watched } from '@/lib/watched'
import { OUTCOME, type Outcome } from '@/lib/verdicts'

// a submission open in a tab of its own, named by its verdict
export interface OpenedSubmission {
  id: string
  title: string
  outcome: Outcome
}

// the user's submissions on the problem, newest first, each opening as a tab
// the page reads the rows, since its strip counts them too
export function SubmissionList({
  loaded,
  onOpen,
}: {
  loaded: { data?: SubmissionRow[]; error?: string; retry: () => void }
  onOpen: (tab: OpenedSubmission) => void
}) {
  const [now] = useState(() => Date.now())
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
  testcases,
  onUseCase,
  editor,
  initial,
  latest,
}: {
  attemptId: string
  names: string[] | null
  // how many cases the Testcase tab holds, which bounds Use as testcase
  testcases: number
  onUseCase: (args: unknown[]) => void
  // the editor's text, which the code row is read against, and its text
  // before the first keystroke
  editor: Watched<string | null>
  initial: string
  latest: boolean
}) {
  const typed = useWatched(editor) ?? initial
  const loaded = useLoaded(
    (signal) =>
      api.GET('/api/attempts/{attempt_id}', {
        params: { path: { attempt_id: attemptId } },
        signal,
      }),
    `submission:${attemptId}`,
  )
  return (
    <Loaded of={OF.submission} state={loaded}>
      {(read) => {
        const view = submissionRead(read, names)
        const full = testcases >= TEST_RUN_CASES
        return (
          <div className="space-y-3.5 text-meta">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className="min-w-0 space-y-1">
                <p
                  role="status"
                  className={cn('text-title font-semibold', OUTCOME[view.outcome].text)}
                >
                  {view.title}
                </p>
                <p>{view.cases}</p>
                <p className="text-muted-foreground">
                  {[view.submitted, ...view.marks].join(' · ')}
                </p>
              </div>
              {read.attempt.assistance == null && read.reviewed && (
                <span className="ml-auto text-muted-foreground">{REVIEWED}</span>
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
                    size="compact"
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
            {view.code && <CodeRow code={view.code} typed={typed} latest={latest} />}
          </div>
        )
      }}
    </Loaded>
  )
}

// the submitted code, folded while the editor holds the same: it opens by
// itself once they differ, so the remount on `open` is wanted
function CodeRow({ code, typed, latest }: { code: string; typed: string; latest: boolean }) {
  const against = codeAgainstEditor(code, typed, latest)
  return (
    <div className="overflow-hidden rounded-md border">
      <Disclosure
        key={String(against.open)}
        defaultOpen={against.open}
        className="items-center gap-2 px-3 py-2.5"
        summary={(open) => (
          <>
            <ChevronRight aria-hidden className={cn('size-4 shrink-0', open && 'rotate-90')} />
            <span className="font-medium">{CODE_HEADING}</span>
            <span className="text-muted-foreground">· {against.note}</span>
          </>
        )}
      >
        <div className="border-t">
          <PythonCode code={code} />
        </div>
      </Disclosure>
    </div>
  )
}
