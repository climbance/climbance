import { LAB_START, LAB_WORDS } from '@climb/core'
import { ChevronRight } from 'lucide-react'

import type { LabCheck } from '@/api/client'
import { Disclosure } from '@/components/Disclosure'
import { Tag } from '@/components/Tag'
import { Button } from '@/components/ui/button'
import { metIn, noteOf, resultOf } from '@/lab/checked'
import { Finished } from '@/lab/Finished'
import { goalFolded, keepGoalFolded } from '@/lab/folded'
import { cn } from '@/lib/utils'

// `web-app/pages/lab/goal.md`
export interface Asked {
  // the scenario's
  id: string
  description: string
  goal: string
  requirements: string[]
  // whether the lab can be checked
  has_cases: boolean
}

const TONE: Partial<Record<LabCheck['state'], string>> = { passed: 'text-verdict-passed', failed: 'text-verdict-wrong' }

export function Goal({
  lab,
  asked: { id, description, goal, requirements, has_cases },
  check,
  free,
  onCheck,
  onReport,
}: {
  lab: string
  asked: Asked
  check: LabCheck | null
  // the lab runs nothing, so a check can start
  free: boolean
  onCheck: () => void
  // opens the check's report
  onReport: () => void
}) {
  const note = noteOf(check)
  return (
    <section aria-label={LAB_WORDS.goal} className="shrink-0 rounded-lg bg-card text-meta">
      <Disclosure
        defaultOpen={!goalFolded(lab)}
        onOpenChange={(open) => keepGoalFolded(lab, !open)}
        className="min-w-0 items-center gap-1 rounded-lg px-3 py-2"
        aside={
          has_cases && (
            <div className="flex items-center gap-3 pr-2 max-sm:w-full max-sm:justify-between max-sm:pb-2 max-sm:pl-3">
              <span role="status" className={cn('tabular-nums', check && !check.outdated && TONE[check.state])}>
                {check && check.state !== 'running' && check.cases.length > 0 ? (
                  <button type="button" onClick={onReport} className="touch-target relative underline underline-offset-4">
                    {resultOf(check)}
                  </button>
                ) : (
                  check && resultOf(check)
                )}
              </span>
              <Button variant="outline" busy={check?.state === 'running'} disabled={!free} onClick={onCheck}>
                {LAB_WORDS.check.start}
              </Button>
            </div>
          )
        }
        summary={(open) => (
          <>
            <ChevronRight className={cn('size-4 shrink-0 transition-transform', open && 'rotate-90')} />
            <span className="shrink-0 font-medium">{LAB_WORDS.goal}</span>
            {check?.finished && <Tag>{LAB_START.finished}</Tag>}
            {!open && <span className="ml-2 min-w-0 truncate text-muted-foreground">{goal}</span>}
          </>
        )}
      >
        <div className="flex flex-col gap-1 px-3 pb-3 sm:max-h-60 sm:overflow-auto">
          <p className="text-muted-foreground">{description}</p>
          <p className="font-medium">{goal}</p>
          {requirements.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5">
              {requirements.map((each) => {
                const met = metIn(check, each)
                return (
                  <li key={each}>
                    {each}
                    {met && <span className="block text-muted-foreground">{met}</span>}
                  </li>
                )
              })}
            </ul>
          )}
          {note && <p>{note}</p>}
        </div>
        {check?.finished && <Finished scenario={id} />}
      </Disclosure>
    </section>
  )
}
