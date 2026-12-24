import type { LabRequest } from '@/api/client'
import type { Edited } from '@/lab/edits'
import { keyOf } from '@/lab/part'

// one request the engine answered, as it recorded it
export type Answered = LabRequest

export const traceOf = (worker: string, { traces }: Answered) =>
  traces.find((trace) => trace.worker === worker)

// a slow answer about an earlier request never replaces a later one
export const newer = (held: Answered | null, read: Answered) =>
  !held || Date.parse(read.created_at) >= Date.parse(held.created_at) ? read : held

// the parts differing from what the latest request ran, by key: the values on
// the canvas came from that code and those inputs. Before any request, the
// parts edited since the starter was copied
export function editedParts(
  parts: ReadonlyMap<string, Edited>,
  inputs: Answered['inputs'],
  latest: Answered | null,
): Set<string> {
  const differs = ({ part: { of, name }, text, saved }: Edited) => {
    if (!latest) return saved.version > 1 || text !== saved.text
    if (of === 'worker') return text !== latest.system.workers[name]
    return JSON.stringify(inputs[name]) !== JSON.stringify(latest.inputs[name])
  }
  return new Set([...parts.values()].filter(differs).map(({ part }) => keyOf(part)))
}
