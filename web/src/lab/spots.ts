import { LAB_WORDS } from '@climb/core'

import { GRID, itemRoom, layoutSystem, portsOf, workerRoom, type Box, type Drawn, type Places, type Room } from '@/lab/layout'
import { stepsOf } from '@/lab/movement'
import type { Point } from '@/lab/parts'
import type { Tier } from '@/lab/tiers'

// how many steps of the grid away a free spot is looked for
const FAR = 200
// what stays clear between two parts
const APART = 12

const boxAt = (at: Point, { up, down, left, right }: Room): Box => ({
  x: at.x * GRID - left,
  y: at.y * GRID - up,
  width: left + right,
  height: up + down,
})
const between = (one: Point, other: Point): Box => ({
  x: Math.min(one.x, other.x),
  y: Math.min(one.y, other.y),
  width: Math.abs(one.x - other.x),
  height: Math.abs(one.y - other.y),
})
const meet = (one: Box, other: Box) =>
  one.x < other.x + other.width + APART &&
  other.x < one.x + one.width + APART &&
  one.y < other.y + other.height + APART &&
  other.y < one.y + one.height + APART

// a new function, as the engine names it and with its one input
const NEW = workerRoom('function_00', [{ input: 'value', optional: false, loose: false, source: null, y: 0 }], [])

// the step of the grid nearest to `near` where a new function covers no part or line, or
// the copies of `ids` with their middle there: `web-app/pages/lab/placing.md`
export function freeSpot(
  system: Drawn,
  places: Places,
  tiers: Record<string, Tier[]>,
  near: Point,
  copies: { ids: string[]; at: (step: Point) => Record<string, Point> } | null = null,
): Point {
  const { parts, answer } = places
  const roomOf = (id: string) => workerRoom(system.names[id], portsOf(system, id), tiers[id] ?? [])
  // a line would else run through the name of what is placed on it
  const lines = layoutSystem(system, LAB_WORDS.answer, tiers, places).connections.flatMap(({ route }) => {
    const points = stepsOf(route)
    return points.slice(1).map((to, index) => between(points[index], to))
  })
  const taken = [
    ...lines,
    ...system.inputs.map((id) => boxAt(parts[id], itemRoom(system.names[id]))),
    ...Object.keys(system.workers).map((id) => boxAt(parts[id], roomOf(id))),
    boxAt(answer, itemRoom(LAB_WORDS.answer)),
  ]
  const free = (step: Point) => {
    const at = copies?.at(step)
    const own = at && copies ? copies.ids.map((id) => boxAt(at[id], roomOf(id))) : [boxAt(step, NEW)]
    return !own.some((box) => taken.some((other) => meet(box, other)))
  }
  for (let ring = 0; ring <= FAR; ring++) {
    const found = around(near, ring).filter(free)
    const away = ({ x, y }: Point) => Math.hypot(x - near.x, y - near.y)
    if (found.length > 0) return found.reduce((best, each) => (away(each) < away(best) ? each : best))
  }
  return near
}

// the steps at this distance along either axis, those below first
function around({ x, y }: Point, ring: number): Point[] {
  if (ring === 0) return [{ x, y }]
  const span = Array.from({ length: 2 * ring + 1 }, (_, index) => index - ring)
  return [
    ...span.map((by) => ({ x: x + by, y: y + ring })),
    ...span.map((by) => ({ x: x + ring, y: y + by })),
    ...span.map((by) => ({ x: x - ring, y: y + by })),
    ...span.map((by) => ({ x: x + by, y: y - ring })),
  ]
}
