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
import { Tab, TabList } from '@/components/ui/tabs'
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
      <TabList label="Cases" className="h-8 flex-wrap">
        {view.cases.map((each, index) => (
          <Tab
            key={each.label}
            selected={index === shown}
            onSelect={() => setShown(index)}
            icon={
              <span
                aria-hidden
                className={cn(
                  'size-2 rounded-full',
                  each.outcome ? OUTCOME[each.outcome].mark : 'bg-muted-foreground',
                )}
              />
            }
          >
            {each.label}
            <span className="sr-only">{each.outcomeLabel}</span>
          </Tab>
        ))}
      </TabList>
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
