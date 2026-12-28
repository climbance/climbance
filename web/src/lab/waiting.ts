import type { Lab } from '@/api/client'
import { renamesOf } from '@/lab/parameters'
import { sourceOf, type SourceChange, type Wired } from '@/lab/wires'

// what a connection to an input its worker's applied code lacks waits for:
// `web-app/pages/lab/canvas.md`, An input added to the code

export type Takes = Record<string, Lab['workers'][number]['inputs']>
// the parameters of each worker's draft, or null where its first line is broken
export type Drafted = Record<string, string[] | null>
// the draft's parameters as last read with every waiting connection's among them
export type Seen = Record<string, string[]>
export type Waits = Record<string, Record<string, string>>
export type Renamed = { worker: string; from: string; to: string }

export const looseIn = ({ connections }: Wired, takes: Takes) =>
  connections.filter(({ worker, input }) => takes[worker] && !takes[worker].some(({ name }) => name === input))

// each waiting input with the name its draft gives it now. One in neither the
// draft nor the applied code waits for nothing
export function waitsOf(wired: Wired, takes: Takes, drafted: Drafted, seen: Seen): Waits {
  const waits: Waits = {}
  for (const { worker, input } of looseIn(wired, takes)) {
    const now = nameNow(input, drafted[worker], seen[worker] ?? [])
    if (now !== undefined) (waits[worker] ??= {})[input] = now
  }
  return waits
}

function nameNow(input: string, draft: string[] | null, seen: string[]): string | undefined {
  // half typed, it says nothing yet
  if (draft === null) return seen.includes(input) ? input : undefined
  return draft.includes(input) ? input : renamesOf(seen, draft).get(input)
}

// what is seen once every waiting input stands in its draft under its own name
export function seenNow(seen: Seen, wired: Wired, takes: Takes, drafted: Drafted): Seen {
  const loose = looseIn(wired, takes)
  const next = Object.fromEntries(
    Object.entries(drafted).map(([worker, draft]) => {
      const known = seen[worker] ?? []
      // a connection the code had lost before stays lost
      const waiting = loose.filter((each) => each.worker === worker && known.includes(each.input))
      return [worker, draft && waiting.every(({ input }) => draft.includes(input)) ? draft : known]
    }),
  )
  return JSON.stringify(next) === JSON.stringify(seen) ? seen : next
}

// the waiting inputs the draft has renamed
export const draftRenames = (waits: Waits): Renamed[] =>
  Object.entries(waits).flatMap(([worker, names]) =>
    Object.entries(names).flatMap(([from, to]) => (from === to ? [] : [{ worker, from, to }])),
  )

// the connected inputs that newly applied code renamed. An input a connection
// already waited for is new, and no other one's name
export function appliedRenames(wired: Wired, worker: string, before: string[], after: string[]): Renamed[] {
  const fresh = after.filter((input) => before.includes(input) || sourceOf(wired, { worker, input }) === null)
  return [...renamesOf(before, fresh)].map(([from, to]) => ({ worker, from, to }))
}

// moves the connection of each to its new name
export const following = (wired: Wired, renamed: Renamed[]): SourceChange[] =>
  renamed.flatMap(({ worker, from, to }) => {
    const source = sourceOf(wired, { worker, input: from })
    if (source === null || sourceOf(wired, { worker, input: to }) !== null) return []
    return [
      { worker, input: from, old: source, new: null },
      { worker, input: to, old: null, new: source },
    ]
  })
