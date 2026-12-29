import type { OfferedScenario } from '@climb/core'

import { Button } from '@/components/ui/button'
import type { Starting } from '@/lab/starting'

// creates a lab from the scenario and opens it
export function StartPress({
  scenario,
  starting,
  hero = false,
  quiet = false,
  children,
}: {
  scenario: OfferedScenario
  starting: Starting
  hero?: boolean
  quiet?: boolean
  children: string
}) {
  return (
    <Button
      size={hero ? 'hero' : 'default'}
      variant={hero ? 'default' : quiet ? 'ghost' : 'outline'}
      busy={starting.busy === scenario.id}
      disabled={starting.busy !== null}
      onClick={() => starting.start(scenario.id)}
      aria-label={`${children}: ${scenario.title}`}
    >
      {children}
    </Button>
  )
}
