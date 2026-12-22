import type { LabSystem, SystemRun, Trace } from '@/api/client'

// one request the engine answered, with the system as it was sent
export type Answered = { at: number; system: LabSystem; run: SystemRun }

export type Side = { code: string; trace: Trace }
export type Part = 'code' | 'inputs' | 'output'
export type Step = { worker: string; latest?: Side; previous?: Side; changed: Part[] }

const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other)

// each operation of the latest request in order, then the previous request's
// that the latest never reached
export function steps(latest: Answered, previous?: Answered): Step[] {
  const now = sides(latest)
  const before = previous ? sides(previous) : new Map<string, Side>()
  return [...new Set([...now.keys(), ...before.keys()])].map((worker) => {
    const [one, other] = [now.get(worker), before.get(worker)]
    return { worker, latest: one, previous: other, changed: one && other ? changed(one, other) : [] }
  })
}

const sides = ({ system, run }: Answered) =>
  new Map(
    run.traces.map((trace) => [trace.worker, { code: system.workers[trace.worker], trace }]),
  )

function changed(one: Side, other: Side): Part[] {
  const parts: Part[] = []
  if (one.code !== other.code) parts.push('code')
  if (!same(one.trace.inputs, other.trace.inputs)) parts.push('inputs')
  if (!same([one.trace.output, one.trace.error], [other.trace.output, other.trace.error]))
    parts.push('output')
  return parts
}
