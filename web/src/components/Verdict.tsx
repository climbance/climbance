import { ChevronDown } from 'lucide-react'
import { createElement, useState } from 'react'

import {
  FAILURE_ARGS,
  FAILURE_ERROR,
  FAILURE_EXPECTED,
  FAILURE_RETURNED,
  submissionView,
  type SubmissionView,
  CASES_IN_ORDER,
  COPY,
  CUT_VALUE,
  showAllKb,
  caseLabel,
  cutValue,
} from '@climb/core'

import type { CaseResult, Submitted } from '@/api/client'
import { PlainCode } from '@/components/PythonCode'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { OUTCOME, type Outcome } from '@/lib/verdicts'

export function Verdict({ submitted }: { submitted: Submitted }) {
  const view = submissionView(submitted)

  return (
    <details key={submitted.attempt.id} open className="group/result rounded-lg border bg-card">
      <summary className="flex min-h-10 items-center gap-2 px-3 text-meta font-semibold">
        <ChevronDown aria-hidden className="size-4 -rotate-90 group-open/result:rotate-0" />
        <span role="status" className={cn(view.overall && OUTCOME[view.overall].text)}>
          {view.caseSummary}
        </span>
      </summary>
      <div className="space-y-2 border-t px-3 py-2">
        <CaseStrip results={submitted.verification.results ?? []} />
        {view.failures && <p className="text-meta text-muted-foreground">{view.failures}</p>}
        {view.failure && <FailureView failure={view.failure} />}
      </div>
    </details>
  )
}

// an outcome's icon, beside its word: colour is never the only signal
export function OutcomeIcon({ outcome, className }: { outcome: Outcome; className?: string }) {
  return createElement(OUTCOME[outcome].icon, { 'aria-hidden': true, className })
}

// one mark per case, in the order the problem carries them
export function CaseStrip({ results }: { results: CaseResult[] }) {
  return (
    <ol className="flex flex-wrap gap-1" aria-label={CASES_IN_ORDER}>
      {results.map((one, index) => (
        <li
          key={one.case_id}
          title={caseLabel(index, OUTCOME[one.outcome].label, one.elapsed_ms)}
          className={cn('size-3 rounded-sm', OUTCOME[one.outcome].mark)}
        >
          <span className="sr-only">
            {caseLabel(index, OUTCOME[one.outcome].label, one.elapsed_ms)}
          </span>
        </li>
      ))}
    </ol>
  )
}

function FailureView({ failure }: { failure: NonNullable<SubmissionView['failure']> }) {
  return (
    <div className="space-y-2 text-meta">
      <p className={cn('font-medium', OUTCOME[failure.outcome].text)}>{failure.title}</p>
      <Value label={FAILURE_ARGS} value={failure.args} />
      <div className="space-y-2">
        <Value label={FAILURE_EXPECTED} value={failure.expected} />
        {failure.returnedText !== null && (
          <Value label={FAILURE_RETURNED} text={failure.returnedText} />
        )}
      </div>
      {failure.error && <Value label={FAILURE_ERROR} text={failure.error} />}
    </div>
  )
}

export function Value({ label, value, text }: { label: string; value?: unknown; text?: string }) {
  const [whole, setWhole] = useState(false)
  const full = text ?? JSON.stringify(value)
  const shown = cutValue(full, whole)

  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">{label}</span>
        {shown.long && (
          <>
            <Button variant="ghost" size="compact" onClick={() => setWhole(!whole)}>
              {whole ? CUT_VALUE : showAllKb(full.length)}
            </Button>
            <Button variant="ghost" size="compact" onClick={() => navigator.clipboard.writeText(full)}>
              {COPY}
            </Button>
          </>
        )}
      </div>
      {/* a word breaks only where it alone overflows the line: a traceback keeps
          its words, and a long value without spaces still wraps */}
      <PlainCode wrap>{shown.text}</PlainCode>
    </div>
  )
}
