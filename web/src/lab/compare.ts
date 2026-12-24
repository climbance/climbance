import type { LabStarter, LabSystem, SystemRun, Trace } from '@/api/client'
import type { Ran } from '@/lab/draft'
import { keyOf, type Part } from '@/lab/part'

// one request the engine answered, with the system as it was sent
export type Answered = {
  at: number
  system: LabSystem
  inputs: LabStarter['inputs']
  run: SystemRun
}

export type Side = { code: string; trace: Trace }
export type Reading = 'code' | 'inputs' | 'output'
export type Step = { worker: string; latest?: Side; previous?: Side; changed: Reading[] }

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

// what a name's mark says: an edit no request ran yet, or a value that differs
// between the two latest requests
export type Mark = 'edited' | 'moved'

// each marked part by its key. An edit's mark stands over an earlier result's
export function marksOf(
  draft: Ran,
  ran: Ran,
  latest?: Answered,
  previous?: Answered,
): Map<string, Mark> {
  const marks = new Map<string, Mark>()
  const mark = (of: Part['of'], names: string[], as: Mark) =>
    names.forEach((name) => marks.set(keyOf({ of, name }), as))
  if (latest && previous) {
    mark('input', differing(latest.inputs, previous.inputs, latest.system.inputs), 'moved')
    // by what it returned: an edit without an effect marks nothing
    const returned = steps(latest, previous).filter(({ changed }) => changed.includes('output'))
    mark('worker', returned.map(({ worker }) => worker), 'moved')
    const [now, before] = [latest.run, previous.run]
    if (!same([now.output, now.error], [before.output, before.error])) mark('answer', [''], 'moved')
  }
  mark('input', differing(draft.inputs, ran.inputs, Object.keys(ran.inputs)), 'edited')
  mark('worker', differing(draft.workers, ran.workers, Object.keys(ran.workers)), 'edited')
  return marks
}

const differing = (one: Record<string, unknown>, other: Record<string, unknown>, names: string[]) =>
  names.filter((name) => !same(one[name], other[name]))

const sides = ({ system, run }: Answered) =>
  new Map(
    run.traces.map((trace) => [trace.worker, { code: system.workers[trace.worker], trace }]),
  )

function changed(one: Side, other: Side): Reading[] {
  const parts: Reading[] = []
  if (one.code !== other.code) parts.push('code')
  if (!same(one.trace.inputs, other.trace.inputs)) parts.push('inputs')
  if (!same([one.trace.output, one.trace.error], [other.trace.output, other.trace.error]))
    parts.push('output')
  return parts
}
