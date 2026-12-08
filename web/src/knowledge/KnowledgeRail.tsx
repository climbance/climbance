import {
  HOW_INTRO,
  HOW_IT_WORKS,
  HOW_LINES,
  PASSED_HEAD,
  YOUR_PROGRESS,
  type OverviewProgress,
} from '@climb/core'

import { Panel, Stat } from '@/components/Panel'
import { ProgressBar } from '@/components/ProgressBar'

// the overview's right column, in the panel Algorithms' Overview uses: how
// studying goes before the first answer, then where the learner stands
export function KnowledgeHow() {
  return (
    <Panel>
      <h2 className="text-title font-semibold">{HOW_IT_WORKS}</h2>
      <p className="text-meta text-muted-foreground">{HOW_INTRO}</p>
      <dl className="space-y-3 border-t pt-3">
        {HOW_LINES.map((row) => (
          <div key={row.label} className="space-y-1">
            <dt className="font-semibold">{row.label}</dt>
            <dd className="text-meta text-muted-foreground">{row.line}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

export function KnowledgeProgress({ progress }: { progress: OverviewProgress }) {
  return (
    <Panel>
      <h2 className="text-title font-semibold">{YOUR_PROGRESS}</h2>
      <Stat value={`${progress.passed} / ${progress.total}`} label={PASSED_HEAD} />
      {progress.total > 0 && <ProgressBar value={progress.passed} total={progress.total} label={PASSED_HEAD} />}
      <dl className="space-y-2 border-t pt-3 text-meta">
        {progress.rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-2">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="font-semibold tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}
