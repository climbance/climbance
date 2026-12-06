import type { CardStepsView } from '@climb/core'

import { cn } from '@/lib/utils'

// a started card's step, drawn as its page and its rows draw it:
// `web-app/pages/cards/card/README.md`

const fill = (mark: CardStepsView['steps'][number]['mark'], lapsed: boolean) =>
  mark === 'ahead' ? 'bg-muted' : mark === 'current' && lapsed ? 'bg-tertiary' : 'bg-primary'

/** The four steps with their names, and the line saying what moves the card on unless a panel says it. */
export function StepStrip({ view, line = true }: { view: CardStepsView; line?: boolean }) {
  return (
    <div className="space-y-2">
      <ol aria-label={view.spoken} className="grid grid-cols-4 gap-1">
        {view.steps.map((step) => {
          const current = step.mark === 'current'
          return (
            <li key={step.label} aria-current={current ? 'step' : undefined} className="min-w-0 space-y-1.5">
              <div className={cn('h-1 rounded-full', fill(step.mark, view.lapsed))} />
              <p className={cn('text-micro', current ? 'font-semibold' : 'text-muted-foreground')}>
                {step.label}
              </p>
            </li>
          )
        })}
      </ol>
      {line && <p className="text-meta text-muted-foreground">{view.line}</p>}
    </div>
  )
}

/** The strip alone with the current step's name, for a row. */
export function StepMark({ view, className }: { view: CardStepsView; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-meta text-muted-foreground', className)}>
      <span role="img" aria-label={view.spoken} className="flex w-12 gap-0.5">
        {view.steps.map((step) => (
          <span key={step.label} className={cn('h-1 flex-1 rounded-full', fill(step.mark, view.lapsed))} />
        ))}
      </span>
      <span aria-hidden>{view.current}</span>
    </span>
  )
}
