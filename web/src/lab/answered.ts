import { LAB_WORDS } from '@climb/core'

import type { LabRequest, ModelCall, Trace } from '@/api/client'
import type { Edited } from '@/lab/edits'
import type { Naming } from '@/lab/names'
import { keyOf } from '@/lab/part'

// one request as the engine recorded it, which may still be running, and when
// this page heard it, on the browser's own clock
export type Answered = LabRequest & { heard: number }
export const heard = (request: LabRequest): Answered => ({ ...request, heard: performance.now() })

// the lab's simulated time. It counts up from what the engine said, and never
// past the moment the engine gave
export const clockOf = ({ state, clock, clock_until, heard }: Answered) =>
  state === 'running' ? Math.min(clock_until, clock + (performance.now() - heard) / 1000) : clock

// simulated seconds a function stays lit after it returns. Most take a few
// milliseconds, which nobody would see
const FADE = 0.6

// the call a function waits on, and how much of its simulated wait has passed
export function waitOf(clock: number, { state }: Answered, trace?: Trace) {
  const call = state === 'running' && trace?.state === 'working' && trace.calls.find((each) => each.state === 'waiting')
  if (!call || clock < call.sent) return null
  const share = call.due > call.sent ? (clock - call.sent) / (call.due - call.sent) : 1
  return { tier: call.tier, share: Math.min(1, share) }
}

// how brightly a function is lit, from 0 to 1
export function litAt(clock: number, { state }: Answered, trace?: Trace) {
  if (state !== 'running' || !trace) return 0
  if (trace.state === 'working') return 1
  return trace.state === 'finished' && trace.ended !== null
    ? Math.max(0, 1 - (clock - trace.ended) / FADE)
    : 0
}

// the operations whose code ran to its end, by worker. The others are still to
// run, or never will
export const tracesOf = (latest: Answered | null) =>
  new Map(
    latest?.traces
      .filter(({ state }) => state === 'finished' || state === 'failed')
      .map((trace) => [trace.worker, trace]),
  )

// the workers whose value rests beside them. The Answer place holds the value of
// the one that answered, for as long as it stays connected there
export const restingOf = (latest: Answered | null, output: string | null | undefined) =>
  new Set(
    [...tracesOf(latest).values()]
      .filter(({ worker, error }) => error == null && !(worker === output && worker === latest!.system.output))
      .map(({ worker }) => worker),
  )

// the operation whose value the Answer place holds, until the next request
export function answeringOf(latest: Answered | null) {
  const trace = latest?.state === 'finished' && latest.system.output != null && traceOf(latest.system.output, latest)
  return trace && trace.error == null ? trace : null
}

export const traceOf = (worker: string, latest: Answered) => tracesOf(latest).get(worker)

export type Tokens = { input: number; output: number }
// none where the provider reported none
export const tokensOf = ({ input_tokens, output_tokens }: ModelCall): Tokens | null =>
  input_tokens == null || output_tokens == null ? null : { input: input_tokens, output: output_tokens }

// the tokens of each tier the request called, over the calls the page sees.
// `whole` is false where a call that ended reported none
export function usageOf({ traces }: Answered) {
  const tiers = new Map<ModelCall['tier'], { tokens: Tokens | null; whole: boolean }>()
  for (const call of traces.flatMap(({ calls }) => calls)) {
    if (call.state === 'waiting') continue
    const { tokens: sum, whole } = tiers.get(call.tier) ?? { tokens: null, whole: true }
    const more = tokensOf(call)
    tiers.set(call.tier, {
      tokens: more ? { input: (sum?.input ?? 0) + more.input, output: (sum?.output ?? 0) + more.output } : sum,
      whole: whole && more !== null,
    })
  }
  return [...tiers].map(([tier, usage]) => ({ tier, ...usage }))
}

const reported = ({ traces }: Answered) => traces.flatMap(({ calls }) => calls).filter(tokensOf).length

// a slow answer about an earlier request never replaces a later one
export function newer(held: Answered | null, read: Answered) {
  if (!held) return read
  // two reads of one request can arrive the other way round
  if (held.id === read.id) {
    if (held.state === 'running') return read.state !== 'running' || read.clock >= held.clock ? read : held
    // a call outlives a cancelled request, and reports its tokens later
    return read.state !== 'running' && reported(read) > reported(held) ? read : held
  }
  return Date.parse(read.created_at) >= Date.parse(held.created_at) ? read : held
}

// why a function did not run, or null where it was not left out
export function idleWhy(worker: string, latest: Pick<Answered, 'idle'>, names: Naming): string | null {
  const found = latest.idle.find((each) => each.worker === worker)
  if (!found) return null
  if (found.missing.length > 0) return LAB_WORDS.idle.missing(names[worker], found.missing)
  return `${LAB_WORDS.idle.waits(names[worker], names[found.cause])} ${idleWhy(found.cause, latest, names)}`
}

// why a finished request has no answer, or null where it has one. A function
// that returned None did answer
export function unansweredWhy(latest: Answered, names: Naming): string | null {
  if (latest.state !== 'finished' || latest.deliveries.some(({ worker }) => worker === null)) return null
  const { output } = latest.system
  const cause = latest.idle.find(({ worker }) => worker === output)?.cause
  const why = cause === undefined ? LAB_WORDS.idle.unconnected : idleWhy(cause, latest, names)
  return LAB_WORDS.idle.answer(why!)
}

// the parts marked on the canvas, by key: a function whose draft differs from
// its applied code, and an input that differs from what the latest request ran
export function editedParts(
  parts: ReadonlyMap<string, Edited>,
  inputs: Answered['inputs'],
  latest: Answered | null,
  // a check sent the latest request, with the inputs of a case
  checked = false,
): Set<string> {
  const differs = ({ part: { of, id }, text, saved, applied }: Edited) => {
    if (of === 'worker') return text !== applied?.text
    if (checked) return false
    // the history keeps no input's first text
    if (!latest) return saved.version > 1 || text !== saved.text
    return JSON.stringify(inputs[id]) !== JSON.stringify(latest.inputs[id])
  }
  return new Set([...parts.values()].filter(differs).map(({ part }) => keyOf(part)))
}
