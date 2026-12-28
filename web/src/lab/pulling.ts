import { LAB_WORDS } from '@climb/core'

import { PORT_STEP, portsOf, type Box, type Drawn, type Layout } from '@/lab/layout'
import type { Place } from '@/lab/part'
import type { Point } from '@/lab/parts'
import { sameEnd, sourceOf, type End, type SourceChange } from '@/lab/wires'

// a connection being pulled: a new one from `source`, or the end of one
export type Pull = { source: string; from: End | null }
// what the pointer is over. A `part` takes no connection
export type Target = { of: 'end'; end: End } | { of: 'plus'; id: string } | { of: 'worker'; id: string } | { of: 'canvas' } | { of: 'part' }
// what letting go does, in words and as changes. `end` is where the line lands,
// and `places` that it asks what to place there
export type Outcome = { says: string | null; name?: 'connect' | 'move' | 'delete'; changes: SourceChange[]; end?: End; adds?: Adds; places?: true }
// a parameter the worker's draft is given for the connection
export type Adds = { worker: string; input: string }
// the name a new input would have, or why the draft takes none
export type Adding = (worker: string, source: string) => { name: string } | { why: string }

export const ANSWER: End = { worker: null, input: null }
const WORDS = LAB_WORDS.pull

// how far around a ring a drop still lands on it. As tall as the step between
// two inputs, so their areas meet
const RING = { left: 10, right: 6, up: 17, down: 7 }

export type Area = { end: End; at: Point; box: Box; loose: boolean }

// each end a connection can have, and the area around it that takes a drop
export function endsOf({ workers, answer, labels }: Layout): Area[] {
  // the inputs' names stand in the order of the inputs
  const names = labels.filter(({ of }) => of !== 'name')
  const inputs = workers.flatMap(({ id, ports }) => ports.map((port) => ({ id, ...port })))
  const at = { x: answer.x - 14, y: answer.y }
  return [
    ...inputs.map(({ id, input, loose, at }, index) => {
      const left = Math.min(names[index].x, at.x - RING.left)
      const box = { x: left, y: at.y - RING.up, width: at.x + RING.right - left, height: RING.up + RING.down }
      return { end: { worker: id, input }, at, box, loose }
    }),
    { end: ANSWER, at, box: { x: at.x - 14, y: at.y - 12, width: 16, height: 24 }, loose: false },
  ]
}

const within = ({ x, y }: Point, box: Box) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height

export type Plus = { id: string; at: Point }

// where each worker that makes no loop offers a new input: below the others. An
// untouched one offers the input it has
export const plusesOf = (system: Drawn, pull: Pull, { workers }: Layout): Plus[] =>
  workers
    .filter(({ id }) => !system.untouched?.includes(id) && !loops(system, pull, { worker: id, input: null }))
    .map(({ id, at, ports }) => {
      const lowest = Math.max(...ports.map((port) => port.at.y))
      return { id, at: { x: at.x - 41, y: ports.length > 0 ? lowest + PORT_STEP : at.y } }
    })

export function targetAt(at: Point, ends: Area[], places: Place[], pluses: Plus[] = []): Target {
  const plus = pluses.find((each) => Math.hypot(at.x - each.at.x, at.y - each.at.y) < 12)
  if (plus) return { of: 'plus', id: plus.id }
  const area = ends.find(({ box }) => within(at, box))
  if (area) return { of: 'end', end: area.end }
  // the last one drawn lies on top
  const over = places.findLast(({ box }) => within(at, box))?.part
  if (!over) return { of: 'canvas' }
  if (over.of === 'answer') return { of: 'end', end: ANSWER }
  return over.of === 'worker' ? { of: 'worker', id: over.id } : { of: 'part' }
}

export function outcomeOf(system: Drawn, pull: Pull, target: Target, adding?: Adding): Outcome {
  const { source, from } = pull
  const nothing = (says: string | null): Outcome => ({ says, changes: [] })
  const stays: Outcome = { says: WORDS.stays, changes: [], end: from ?? undefined }
  const freed = from ? [{ ...from, old: source, new: null }] : []
  if (target.of === 'part') return nothing(null)
  if (target.of === 'canvas') return from ? { says: WORDS.deletes, name: 'delete', changes: freed } : { says: LAB_WORDS.place.here, changes: [], places: true }
  if (target.of === 'plus') {
    const given = adding?.(target.id, source) ?? { why: WORDS.broken }
    if ('why' in given) return nothing(given.why)
    const adds = { worker: target.id, input: given.name }
    return { says: WORDS.adds(given.name), name: from ? 'move' : 'connect', changes: [...freed, { ...adds, old: null, new: source }], adds }
  }
  if (from && (target.of === 'end' ? sameEnd(target.end, from) : target.id === from.worker)) return stays

  const end = target.of === 'end' ? target.end : firstEmpty(system, target.id)
  if (!end) return nothing(WORDS.full)
  if (end.worker === null && system.inputs.includes(source)) return nothing(WORDS.noInput)
  if (end.worker !== null && !takes(system, end))
    return nothing(system.waits?.[end.worker]?.[end.input!] !== undefined ? LAB_WORDS.waiting.pointed : WORDS.gone)
  const held = sourceOf(system, end)
  if (held === source) return nothing(WORDS.same)
  if (loops(system, pull, end)) return nothing(WORDS.loop)
  return {
    says: held !== null ? WORDS.replaces(system.names[held]) : end.input === null ? WORDS.answers : WORDS.connects(end.input),
    name: from ? 'move' : 'connect',
    changes: [...freed, { ...end, old: held, new: source }],
    end,
  }
}

// the empty ends a pull can go to
export const openTo = (system: Drawn, pull: Pull, ends: Area[]) =>
  ends.filter(({ end, loose }) => !loose && sourceOf(system, end) === null && outcomeOf(system, pull, { of: 'end', end }).changes.length > 0)

// the source an end has, and those a new connection to it could start at
export const sourcesOf = (system: Drawn, end: End): string[] =>
  [...system.inputs, ...Object.keys(system.workers)].filter(
    (source) => sourceOf(system, end) === source || outcomeOf(system, { source, from: null }, { of: 'end', end }).changes.length > 0,
  )

const takes = (system: Drawn, { worker, input }: End) => system.takes[worker!].some(({ name }) => name === input)

function firstEmpty(system: Drawn, id: string): End | null {
  const port = portsOf(system, id).find(({ source, optional }) => source === null && !optional)
  return port ? { worker: id, input: port.input } : null
}

// whether the source waits for the worker the end belongs to. As in the engine,
// a connection to an input the code lost counts for nothing
function loops(system: Drawn, { source, from }: Pull, end: End): boolean {
  if (end.worker === null) return false
  const lines = system.connections.filter(
    (each) => takes(system, each) && !sameEnd(each, end) && !(from && sameEnd(each, from)),
  )
  const reached = new Set([end.worker])
  for (const worker of reached) for (const each of lines) if (each.source === worker) reached.add(each.worker)
  return reached.has(source)
}
