import {
  FAILURE_ARGS,
  FAILURE_ERROR,
  FAILURE_EXPECTED,
  FAILURE_RETURNED,
  testRunView,
  type Tested,
} from '@climb/core'
import { useState } from 'react'

import { Value } from '@/components/Verdict'
import { cn } from '@/lib/utils'
import { OUTCOME } from '@/lib/verdicts'

// every case whole, one at a time, as a test run returned them
export function TestRunResults({ tested }: { tested: Tested }) {
  const view = testRunView(tested.cases)
  const [shown, setShown] = useState(0)
  const one = view.cases[shown] ?? view.cases[0]
  if (!one) return null

  return (
    <div className="space-y-stack text-meta">
      <div role="tablist" aria-label="Cases" className="flex flex-wrap gap-1">
        {view.cases.map((each, index) => (
          <button
            key={each.label}
            type="button"
            role="tab"
            aria-selected={index === shown}
            onClick={() => setShown(index)}
            className="flex h-8 items-center gap-2 rounded-md px-3 font-medium hover:bg-accent aria-selected:bg-accent"
          >
            <span
              aria-hidden
              className={cn(
                'size-2 rounded-full',
                each.outcome ? OUTCOME[each.outcome].mark : 'bg-muted-foreground',
              )}
            />
            {each.label}
            <span className="sr-only">{each.outcomeLabel}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" className="space-y-2">
        <p
          className={cn(
            'font-medium first-letter:uppercase',
            one.outcome ? OUTCOME[one.outcome].text : 'text-muted-foreground',
          )}
        >
          {one.outcomeLabel}
        </p>
        {one.note && <p className="text-muted-foreground">{one.note}</p>}
        <Value label={FAILURE_ARGS} value={one.args} />
        <div className="space-y-2">
          {one.expectedText !== null && <Value label={FAILURE_EXPECTED} text={one.expectedText} />}
          {one.returnedText !== null && <Value label={FAILURE_RETURNED} text={one.returnedText} />}
        </div>
        {one.error && <Value label={FAILURE_ERROR} text={one.error} />}
      </div>
    </div>
  )
}
