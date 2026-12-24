import type { LabStarter, LabSystem, SystemRun } from '@/api/client'
import type { Ran } from '@/lab/draft'
import { keyOf } from '@/lab/part'

// one request the engine answered, with the system as it was sent
export type Answered = { system: LabSystem; inputs: LabStarter['inputs']; run: SystemRun }

export const traceOf = (worker: string, { run }: Answered) =>
  run.traces.find((trace) => trace.worker === worker)

// the parts edited since a request last ran them, by key: the values on the
// canvas came from the code and the inputs before the edit
export function editedParts(draft: Ran, ran: Ran): Set<string> {
  const differing = (of: 'workers' | 'inputs') =>
    Object.keys(ran[of]).filter((name) => JSON.stringify(draft[of][name]) !== JSON.stringify(ran[of][name]))
  return new Set([
    ...differing('inputs').map((name) => keyOf({ of: 'input', name })),
    ...differing('workers').map((name) => keyOf({ of: 'worker', name })),
  ])
}
