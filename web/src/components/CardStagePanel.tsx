import { PROBES_TITLE, rungRecordLabel, type CardPanel, type PanelAct } from '@climb/core'
import { Link } from 'react-router'

import type { Studied } from '@/api/client'
import { Panel } from '@/components/Panel'
import { ProblemList } from '@/components/ProblemRow'
import { ProgressBar } from '@/components/ProgressBar'
import { StepStrip } from '@/components/StepStrip'
import { Button } from '@/components/ui/button'

// a started card's panel in the right column: the step, its goal, the one
// next act and the counts. `web-app/pages/cards/card/`
export function CardStagePanel({
  panel,
  probes,
  slug,
  rungPath,
}: {
  panel: CardPanel
  probes: Studied['probes']
  slug: string
  rungPath: (problemSlug: string) => string
}) {
  const to = (act: PanelAct) =>
    act.kind === 'problem'
      ? rungPath(act.problemSlug)
      : `/algorithms/cards/${encodeURIComponent(slug)}/recall${act.template ? `/${encodeURIComponent(act.template)}` : ''}`

  return (
    <Panel>
      <StepStrip view={panel.steps} line={false} />

      <div className="space-y-2">
        <h2 className="text-body font-semibold">{panel.goal}</h2>
        {panel.bar && (
          <>
            <ProgressBar value={panel.bar.value} total={panel.bar.total} label={panel.bar.label} />
            <p className="text-meta tabular-nums">{panel.bar.text}</p>
          </>
        )}
        {panel.line && <p className="text-meta text-muted-foreground">{panel.line}</p>}
      </div>

      {/* the act's object on a line of its own, so a long title cannot push the press past the column */}
      {panel.next && (
        <div className="space-y-2">
          <p className="eyebrow text-muted-foreground">{panel.next.eyebrow}</p>
          <p className="font-semibold">{panel.next.title}</p>
          <Button asChild className="w-full">
            <Link to={to(panel.next.act)}>{panel.next.label}</Link>
          </Button>
        </div>
      )}

      {panel.secondary && (
        <Button variant="outline" className="w-full" asChild>
          <Link to={to(panel.secondary.act)}>{panel.secondary.label}</Link>
        </Button>
      )}

      <p className="text-meta text-muted-foreground">{panel.counts}</p>

      {/* drawn at the start, never from the ladder, so they read apart from the forms */}
      {probes.length > 0 && (
        <div className="space-y-2">
          <p className="eyebrow text-muted-foreground">{PROBES_TITLE}</p>
          <ProblemList
            dense
            rows={probes.map((one) => ({
              key: one.problem.id,
              to: rungPath(one.problem.slug),
              title: one.problem.title,
              difficulty: one.problem.difficulty ?? null,
              // a check once solved, and no mark for an attempt: `web-app/pages/cards/card/`
            status: one.solved ? { mark: 'solved', label: rungRecordLabel(true) } : null,
            }))}
          />
        </div>
      )}
    </Panel>
  )
}
