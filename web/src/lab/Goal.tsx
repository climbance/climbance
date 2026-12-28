import { LAB_WORDS } from '@climb/core'
import { ChevronRight } from 'lucide-react'

import { Disclosure } from '@/components/Disclosure'
import { goalFolded, keepGoalFolded } from '@/lab/folded'
import { cn } from '@/lib/utils'

// `web-app/pages/lab/goal.md`
export interface Asked {
  description: string
  goal: string
  requirements: string[]
}

export function Goal({ lab, asked: { description, goal, requirements } }: { lab: string; asked: Asked }) {
  return (
    <section aria-label={LAB_WORDS.goal} className="shrink-0 rounded-lg bg-card text-meta">
      <Disclosure
        defaultOpen={!goalFolded(lab)}
        onOpenChange={(open) => keepGoalFolded(lab, !open)}
        className="items-center gap-1 rounded-lg px-3 py-2"
        summary={(open) => (
          <>
            <ChevronRight className={cn('size-4 shrink-0 transition-transform', open && 'rotate-90')} />
            <span className="shrink-0 font-medium">{LAB_WORDS.goal}</span>
            {!open && <span className="ml-2 min-w-0 truncate text-muted-foreground">{goal}</span>}
          </>
        )}
      >
        <div className="flex flex-col gap-1 px-3 pb-3 sm:max-h-60 sm:overflow-auto">
          <p className="text-muted-foreground">{description}</p>
          <p className="font-medium">{goal}</p>
          {requirements.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5">
              {requirements.map((each) => (
                <li key={each}>{each}</li>
              ))}
            </ul>
          )}
        </div>
      </Disclosure>
    </section>
  )
}
