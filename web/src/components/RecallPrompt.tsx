import { HINTS, HINTS_TAKEN, hintShown, RECALL_TRIGGER, takeHintLabel } from '@climb/core'

import type { Hint } from '@/api/client'
import { Markdown } from '@/components/Markdown'
import { Button } from '@/components/ui/button'

// the recall's prompt: when to reach for the form, the hints a press away, and
// each hint taken kept in view. `web-app/pages/cards/recall/`
export function RecallPrompt({
  trigger,
  taken,
  offered,
  onHint,
}: {
  trigger: string
  taken: { hint: Hint; text: string }[]
  // false once the graded run is in: a hint then answers nothing the form does not
  offered: boolean
  onHint: (hint: Hint) => void
}) {
  const open = HINTS.filter((one) => !taken.some((each) => each.hint === one))
  return (
    <section className="shrink-0 space-y-3 rounded-lg bg-primary-container px-4 py-3 text-on-primary-container">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="eyebrow">{RECALL_TRIGGER}</p>
          <p>{trigger}</p>
        </div>
        {offered && open.length > 0 && (
          <div className="flex shrink-0 flex-wrap gap-2">
            {open.map((hint) => (
              // in order: each hint answers more than the last
              <Button
                key={hint}
                variant="outline"
                size="compact"
                // the outline token is this panel's own tone in dark
                className="border-on-primary-container/40"
                disabled={HINTS.indexOf(hint) !== taken.length}
                onClick={() => onHint(hint)}
              >
                {takeHintLabel(hint)}
              </Button>
            ))}
          </div>
        )}
      </div>
      {taken.length > 0 && (
        // the page fits the window on a desk, so whole notes would take the editor's height
        <div tabIndex={0} role="group" aria-label={HINTS_TAKEN} className="space-y-3 lg:max-h-[33dvh] lg:overflow-y-auto">
          {taken.map((one) => (
            <div key={one.hint} className="space-y-1 border-t border-on-primary-container/15 pt-3">
              <p className="eyebrow">{hintShown(one.hint)}</p>
              <Markdown>{one.text}</Markdown>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
