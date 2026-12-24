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

// each worker's code, by name
export type Codes = Record<string, string>

// the code an edit is measured against, and discarded to
export const ranCode = (worker: string, latest: Answered | null, starter: Codes): string | undefined =>
  (latest?.system.workers ?? starter)[worker]

// the parts differing from what the latest request ran, by key: the values on
// the canvas came from that code and those inputs. Before any request, the
// parts differing from the starter
export function editedParts(
  parts: ReadonlyMap<string, Edited>,
  inputs: Answered['inputs'],
  latest: Answered | null,
  starter: Codes,
): Set<string> {
  const differs = ({ part: { of, name }, text, saved }: Edited) => {
    if (of === 'worker') return text !== ranCode(name, latest, starter)
    // the history keeps no input's first text
    if (!latest) return saved.version > 1 || text !== saved.text
    return JSON.stringify(inputs[name]) !== JSON.stringify(latest.inputs[name])
  }
  return new Set([...parts.values()].filter(differs).map(({ part }) => keyOf(part)))
}
