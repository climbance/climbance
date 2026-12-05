import {
  FAILURE_ARGS,
  FAILURE_ERROR,
  FAILURE_EXPECTED,
  FAILURE_RETURNED,
  sampleView,
  type Sampled,
} from '@climb/core'
import { useState } from 'react'

import { Value } from '@/components/Verdict'
import { cn } from '@/lib/utils'
import { OUTCOME } from '@/lib/verdicts'

// every sample whole, one at a time, as a sample run returned them
export function SampleResults({ sampled }: { sampled: Sampled }) {
  const view = sampleView(sampled.samples)
  const [shown, setShown] = useState(0)
  const one = view.cases[shown] ?? view.cases[0]
  if (!one) return null

  return (
    <div className="space-y-stack text-meta">
      <div role="tablist" aria-label="Samples" className="flex flex-wrap gap-1">
        {view.cases.map((each, index) => (
          <button
            key={each.label}
            type="button"
            role="tab"
            aria-selected={index === shown}
            onClick={() => setShown(index)}
            className="flex h-8 items-center gap-2 rounded-md px-3 font-medium hover:bg-accent aria-selected:bg-accent"
          >
            <span aria-hidden className={cn('size-2 rounded-full', OUTCOME[each.outcome].mark)} />
            {each.label}
            <span className="sr-only">{OUTCOME[each.outcome].label}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" className="space-y-2">
        <p className={cn('font-medium', OUTCOME[one.outcome].text)}>{OUTCOME[one.outcome].label}</p>
        <Value label={FAILURE_ARGS} value={one.args} />
        <div className="grid gap-2 sm:grid-cols-2">
          <Value label={FAILURE_EXPECTED} value={one.expected} />
          {one.returnedText !== null && <Value label={FAILURE_RETURNED} text={one.returnedText} />}
        </div>
        {one.error && <Value label={FAILURE_ERROR} text={one.error} />}
      </div>
    </div>
  )
}
