import {
  CASE_RUNNING,
  FAILURE_ARGS,
  FAILURE_ERROR,
  FAILURE_EXPECTED,
  FAILURE_RETURNED,
  type CaseLine,
} from '@climb/core'
import { ChevronDown, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'

import { Disclosure } from '@/components/Disclosure'
import { OutcomeIcon } from '@/components/Verdict'
import { cn } from '@/lib/utils'
import { OUTCOME } from '@/lib/verdicts'

// a run's cases, a row each, failures first and the first of them open: a
// problem's results and a recall's details read one list
export function CaseList({ lines }: { lines: CaseLine[] }) {
  const opened = lines.findIndex((one) => one.outcome !== 'passed')
  return (
    <ol className="divide-y text-meta">
      {lines.map((line, at) => (
        <li key={line.label} className="has-data-[state=open]:bg-muted">
          <Disclosure
            defaultOpen={at === opened}
            className="items-center gap-2.5 px-4 py-2 hover:bg-transparent"
            summary={(open) => (
              <>
                <span
                  className={cn(
                    'flex w-32 shrink-0 items-center gap-1.5 font-semibold',
                    line.outcome ? OUTCOME[line.outcome].text : 'text-muted-foreground',
                  )}
                >
                  {line.outcome && <OutcomeIcon outcome={line.outcome} className="size-4" />}
                  {line.word}
                </span>
                <span className="w-14 shrink-0">{line.label}</span>
                <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
                  {open ? '' : line.brief}
                </span>
                <ChevronDown
                  aria-hidden
                  className={cn('size-4 shrink-0 text-muted-foreground', open && 'rotate-180')}
                />
              </>
            )}
          >
            <div className="space-y-1.5 px-4 pb-3">
              {line.note && <p className="text-muted-foreground">{line.note}</p>}
              {line.args !== null && <Field name={FAILURE_ARGS}>{line.args}</Field>}
              {(line.expected !== null || line.returned !== null) && (
                <div className="flex flex-wrap gap-x-8 gap-y-1.5">
                  {line.expected !== null && <Field name={FAILURE_EXPECTED}>{line.expected}</Field>}
                  {line.returned !== null && <Field name={FAILURE_RETURNED}>{line.returned}</Field>}
                </div>
              )}
              {line.error && (
                <Field name={FAILURE_ERROR}>
                  <span className="whitespace-pre-wrap">{line.error}</span>
                </Field>
              )}
            </div>
          </Disclosure>
        </li>
      ))}
    </ol>
  )
}

// a running run's cases before any result, a row each in a result's columns, so
// each result replaces its row in place
export function PendingCaseList({ labels }: { labels: string[] }) {
  return (
    <ol aria-busy className="divide-y text-meta">
      {labels.map((label) => (
        <li key={label} className="flex items-center gap-2.5 px-4 py-2">
          <span className="flex w-32 shrink-0 items-center gap-1.5 text-muted-foreground">
            <LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" />
            {CASE_RUNNING}
          </span>
          <span className="w-14 shrink-0">{label}</span>
        </li>
      ))}
    </ol>
  )
}

function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 gap-2">
      <span className="w-20 shrink-0 text-muted-foreground">{name}</span>
      <span className="min-w-0 font-mono break-all">{children}</span>
    </div>
  )
}
