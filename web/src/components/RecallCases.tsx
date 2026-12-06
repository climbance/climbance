import { caseRows } from '@climb/core'
import { Check, X } from 'lucide-react'

import type { Prompted, RecallAttempt } from '@/api/client'
import { cn } from '@/lib/utils'

// one row a case: the outcome in words beside its mark, so colour is never the
// only signal, then what it was given and what came back
export function RecallCases({ results, cases }: { results: RecallAttempt['results']; cases: Prompted['cases'] }) {
  return (
    <ol className="divide-y text-meta">
      {caseRows(results ?? [], cases).map((row) => (
        <li key={row.label} className="space-y-1 px-4 py-2">
          <p className="flex items-center gap-2 font-medium">
            <span
              className={cn(
                'flex items-center gap-1',
                row.passed ? 'text-verdict-passed' : 'text-verdict-wrong',
              )}
            >
              {row.passed ? <Check className="size-4" /> : <X className="size-4" />}
              {row.outcome}
            </span>
            <span className="text-muted-foreground">{row.label}</span>
          </p>
          {row.args !== null && <Field name="Arguments" value={row.args} />}
          {!row.passed && row.expected !== null && <Field name="Expected" value={row.expected} />}
          {row.returned !== null && <Field name="Returned" value={row.returned} />}
          {row.error && (
            <pre className="overflow-x-auto rounded-md bg-muted px-2 py-1 font-mono text-code whitespace-pre-wrap">
              {row.error}
            </pre>
          )}
        </li>
      ))}
    </ol>
  )
}

function Field({ name, value }: { name: string; value: string }) {
  return (
    <p className="flex gap-2">
      <span className="w-20 shrink-0 text-muted-foreground">{name}</span>
      <code className="min-w-0 font-mono break-all">{value}</code>
    </p>
  )
}
