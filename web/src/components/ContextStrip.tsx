import { REQUIRED_RUNGS, type ProblemContext } from '@climb/core'

import { ProgressBar } from '@/components/ProgressBar'

// where the problem was opened from, under the toolbar. On a phone it takes
// two lines or more: the origin and the attempt, then the rung or the note
export function ContextStrip({ context }: { context: ProblemContext }) {
  return (
    <div className="mx-2 mb-2 flex min-h-9 shrink-0 flex-wrap items-center gap-x-3.5 gap-y-0.5 rounded-md bg-card px-3.5 py-1.5 text-meta">
      <span className="font-semibold">{context.title}</span>
      <span className="order-last flex min-w-0 basis-full items-center gap-x-3.5 text-muted-foreground sm:order-none sm:basis-auto">
        {context.rung && <span className="shrink-0">{context.rung}</span>}
        {context.required && (
          <>
            <span className="w-16 shrink-0 sm:w-30">
              <ProgressBar
                value={context.required.solved}
                total={context.required.total}
                label={REQUIRED_RUNGS}
              />
            </span>
            <span className="truncate">{context.required.text}</span>
          </>
        )}
        {context.note && (
          // a phone wraps it whole, a wider strip cuts it to one line
          <span className="min-w-0 sm:truncate" title={context.note}>
            {context.note}
          </span>
        )}
      </span>
      <span className="ml-auto text-muted-foreground">{context.attempt}</span>
    </div>
  )
}
