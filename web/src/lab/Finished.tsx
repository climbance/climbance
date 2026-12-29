import { LAB_START, nextLabel, nextScenario } from '@climb/core'
import { Link } from 'react-router'

import { useLoaded } from '@/api/useLoaded'
import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { offered } from '@/lab/offered'
import { StartPress } from '@/lab/StartPress'
import { useStarting } from '@/lab/starting'
import { LAB_PATH } from '@/lib/navSections'

// under the goal of a finished challenge, with what to do next
export function Finished({ scenario }: { scenario: string }) {
  const { data } = useLoaded(offered, 'next')
  const starting = useStarting()
  const next = data && nextScenario(data.scenarios, data.labs, scenario)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-3 py-2">
      <p className="min-w-0 flex-1">
        <span className="font-medium text-verdict-passed">{LAB_START.reached}</span>
        {next && ` ${nextLabel(next)}: ${next.scenario.title}`}
      </p>
      {next &&
        (next.lab ? (
          <Button variant="outline" asChild>
            <Link to={`${LAB_PATH}/${next.lab.id}`} aria-label={`${LAB_START.proceed}: ${next.scenario.title}`}>
              {LAB_START.proceed}
            </Link>
          </Button>
        ) : (
          <StartPress scenario={next.scenario} starting={starting}>
            {LAB_START.start}
          </StartPress>
        ))}
      {starting.failed && <ErrorLine>{starting.failed}</ErrorLine>}
    </div>
  )
}
