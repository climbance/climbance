import { REQUIRED_RUNGS, type ProblemContext } from '@climb/core'

import { ProgressBar } from '@/components/ProgressBar'

// where the problem was opened from, under the toolbar. It wraps to two lines
// on a phone rather than cutting the card's name
export function ContextStrip({ context }: { context: ProblemContext }) {
  return (
    <div className="mx-2 mb-2 flex min-h-9 shrink-0 flex-wrap items-center gap-x-3.5 gap-y-0.5 rounded-md bg-card px-3.5 py-1.5 text-meta">
      <span className="font-semibold">{context.title}</span>
      {context.rung && <span className="text-muted-foreground">{context.rung}</span>}
      {context.required && (
        <>
          <span className="w-30">
            <ProgressBar
              value={context.required.solved}
              total={context.required.total}
              label={REQUIRED_RUNGS}
            />
          </span>
          <span className="text-muted-foreground">{context.required.text}</span>
        </>
      )}
      {context.note && <span className="text-muted-foreground">{context.note}</span>}
      <span className="ml-auto text-muted-foreground">{context.attempt}</span>
    </div>
  )
}
