import type { Box, Layout, Places } from '@/lab/layout'
import type { Point } from '@/lab/parts'

// what a press on the canvas opens: a worker, or a value where it rests. An
// output has its worker's id, and the answer an empty one
export type Part = { of: 'input' | 'worker' | 'output' | 'answer'; id: string }

export const keyOf = ({ of, id }: Part) => `${of}-${id}`

// what moves when this part is dragged: an output stands beside its worker
export const movableOf = ({ of, id }: Part) => keyOf({ of: of === 'output' ? 'worker' : of, id })

// the new places of the parts with these keys, `by` steps of the grid away
export function movedBy({ parts, answer }: Places, keys: ReadonlySet<string>, by: Point): { parts: Places['parts']; answer?: Point } {
  const to = ({ x, y }: Point) => ({ x: x + by.x, y: y + by.y })
  const moves = (id: string) => keys.has(keyOf({ of: 'input', id })) || keys.has(keyOf({ of: 'worker', id }))
  return {
    parts: Object.fromEntries(Object.entries(parts).flatMap(([id, at]) => (moves(id) ? [[id, to(at)]] : []))),
    ...(keys.has(keyOf({ of: 'answer', id: '' })) && { answer: to(answer) }),
  }
}

const WORKER = { half: 37, down: 31 }
// wider than the item it holds, which is 18 units
const ITEM = { half: 12, down: 12 }
// the room a name's mark takes beside it
const MARK = 10

export type Place = { part: Part; box: Box }

// each part with the box its press takes, its name included, in the order the
// request reaches them. `resting` names the workers whose output is drawn beside them
export function placesOf(layout: Layout, resting: ReadonlySet<string>): Place[] {
  const names = layout.labels.filter((label) => label.of === 'name')
  const named = (index: number, at: Point, { half, down }: typeof ITEM): Box => {
    const name = names[index]
    const x = Math.min(at.x - half, name.x - MARK)
    return {
      x,
      y: name.y,
      width: Math.max(at.x + half, name.x + name.width + MARK) - x,
      height: at.y + down - name.y,
    }
  }
  const before = layout.inputs.length
  // a stable sort: a worker's output is listed after it, so its press lies on top
  const placed: { at: Point; parts: Place[] }[] = [
    ...layout.inputs.map(({ id, at }, index) => ({
      at,
      parts: [{ part: { of: 'input' as const, id }, box: named(index, at, ITEM) }],
    })),
    ...layout.workers.map(({ id, at, output }, index) => ({
      at,
      parts: [
        { part: { of: 'worker' as const, id }, box: named(before + index, at, WORKER) },
        ...(resting.has(id) ? [{ part: { of: 'output' as const, id }, box: around(output) }] : []),
      ],
    })),
    {
      at: layout.answer,
      parts: [
        {
          part: { of: 'answer' as const, id: '' },
          box: named(before + layout.workers.length, layout.answer, ITEM),
        },
      ],
    },
  ]
  return placed.sort((one, other) => one.at.x - other.at.x || one.at.y - other.at.y).flatMap(({ parts }) => parts)
}

const around = ({ x, y }: Point): Box => ({
  x: x - ITEM.half,
  y: y - ITEM.half,
  width: ITEM.half * 2,
  height: ITEM.half * 2,
})
