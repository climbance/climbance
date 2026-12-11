import { citedSubtopics, FORM_NO_RUNG, FORM_PRACTISED_BY, HIDE_FORM, LADDER_GAP, RECALL_THIS, subtopicLabel, TEMPLATE_CITES, type FormCard as Form } from '@climb/core'
import { useState } from 'react'
import { Link } from 'react-router'

import { Disclosure } from '@/components/Disclosure'
import { Markdown } from '@/components/Markdown'
import { PanelFrame, PanelStrip } from '@/components/Panel'
import { ProblemList } from '@/components/ProblemRow'
import { PythonCode } from '@/components/PythonCode'
import { Tag } from '@/components/Tag'
import { Button } from '@/components/ui/button'
import { useLearner } from '@/knowledge/learner'
import { cn } from '@/lib/utils'
import { subtopicPath } from '@/knowledge/paths'

// one template in the card's forms grid: what the form is for, the rungs that
// practise it, and the form behind its reveal. `web-app/pages/cards/card/`
export function FormCard({ form, card, rungPath }: { form: Form; card: string; rungPath: (problemSlug: string) => string }) {
  const { catalog } = useLearner()
  const cited = citedSubtopics(catalog?.courses ?? [], form.cites)
  const [revealed, setRevealed] = useState(false)

  return (
    // a revealed form takes the grid's full row, since its code wraps badly at half width
    <PanelFrame className={cn('flex flex-col', revealed && 'col-span-full')}>
      <PanelStrip className="flex-col items-stretch py-2">
        <div className="flex items-baseline gap-3">
          <span className="eyebrow shrink-0">{form.label}</span>
          <span className="ml-auto min-w-0 truncate text-meta text-muted-foreground">{form.status}</span>
        </div>
        {form.badges.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {form.badges.map((badge) => (
              <Tag key={badge}>{badge}</Tag>
            ))}
          </div>
        )}
      </PanelStrip>

      <div className="flex flex-1 flex-col gap-stack px-4 py-3">
        <div className="space-y-1">
          <h3 className="text-title font-semibold">{form.title}</h3>
          <Markdown meta>{form.trigger}</Markdown>
        </div>

        {/* the subtopics of another module the form's code rests on: `content-repo/cards-and-subtopics.md` */}
        {cited.length > 0 && (
          <p className="flex flex-wrap gap-x-4 text-meta">
            <span className="text-muted-foreground">{TEMPLATE_CITES}</span>
            {cited.map((one) => (
              <Link
                key={`${one.module}/${one.sub}`}
                to={subtopicPath(one.module, one.sub)}
                className="font-medium underline-offset-4 hover:underline"
              >
                {subtopicLabel(one)}
              </Link>
            ))}
          </p>
        )}

        {form.hard && (
          <div className="space-y-1">
            <p className="eyebrow text-muted-foreground">{form.hard.label}</p>
            <Markdown>{form.hard.text}</Markdown>
          </div>
        )}

        <div className="space-y-2">
          <p className="eyebrow text-muted-foreground">{FORM_PRACTISED_BY}</p>
          {form.gap ? (
            <p className="flex items-baseline gap-3 text-meta text-muted-foreground">
              <Tag>{LADDER_GAP}</Tag>
              {FORM_NO_RUNG}
            </p>
          ) : (
            <ProblemList
              dense
              rows={form.rungs.map((rung) => ({
                key: rung.problemSlug,
                to: rungPath(rung.problemSlug),
                title: rung.title,
                difficulty: rung.difficulty,
                status: rung.status,
                // a rung is required unless tagged
                tag: rung.required ? undefined : rung.need,
              }))}
            />
          )}
        </div>

        <div className="pt-2">
          <Disclosure
            className="rounded-md border border-dashed px-3 py-1.5 text-meta text-muted-foreground hover:text-foreground"
            onOpenChange={setRevealed}
            summary={(open) => <span className="whitespace-nowrap">{open ? HIDE_FORM : form.reveal}</span>}
            aside={
              form.recallable ? (
                <Button variant="outline" size="compact" asChild>
                  <Link to={`/algorithms/cards/${encodeURIComponent(card)}/recall/${encodeURIComponent(form.slug)}`}>
                    {RECALL_THIS}
                  </Link>
                </Button>
              ) : undefined
            }
          >
            <div className="space-y-stack pt-3">
              <PythonCode code={form.code} />
              {form.notes && <Markdown>{form.notes}</Markdown>}
            </div>
          </Disclosure>
        </div>
      </div>
    </PanelFrame>
  )
}
