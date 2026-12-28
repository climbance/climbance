import type { Answered } from '@/lab/answered'
import type { Box, Layout, Route } from '@/lab/layout'
import type { Point } from '@/lab/parts'

// a copy of a value on its way, or waiting at the input it reached
export type Travelling = { source: string; value: unknown; at: Point; moving: boolean }

// the copies on the canvas at a moment of the lab's clock:
// `web-app/pages/lab/README.md`, A running request. With `sliding` off, a copy
// shows only once it has arrived
export function travellingAt(layout: Layout, latest: Answered | null, clock: number, sliding: boolean): Travelling[] {
  if (latest?.state !== 'running') return []
  return latest.deliveries.flatMap(({ source, worker, input, sent, arrives }) => {
    const moving = clock < arrives
    if (clock < sent || (moving && !sliding)) return []
    // taken by its function, which has started
    if (latest.traces.some((trace) => trace.worker === worker && trace.started !== null)) return []
    const connection = layout.connections.find(
      (each) => each.source === source && each.worker === worker && each.input === input,
    )
    if (!connection) return []
    // the answer rests past the end of its line
    const route = worker === null ? [...connection.route, layout.answer] : connection.route
    const at = along(route, moving ? (clock - sent) / (arrives - sent) : 1)
    const value = source in latest.inputs ? latest.inputs[source] : latest.traces.find((trace) => trace.worker === source)?.output
    return [{ source, value, at, moving }]
  })
}

// whether time alone changes the drawing before the engine's next word
export const underWay = (latest: Answered | null, clock: number) =>
  latest?.state === 'running' &&
  (latest.deliveries.some(({ arrives }) => clock < arrives) ||
    latest.traces.some(({ calls }) => calls.some(({ state, due }) => state === 'waiting' && clock < due)))

const CURVE = 16

// a route as straight steps, close enough to its curves
export function stepsOf(route: Route): Point[] {
  const points = route.slice(0, 1)
  route.slice(1).forEach((to, index) => {
    const from = route[index]
    // as `drawConnection` draws it: every second stretch is a curve
    const steps = index % 2 && from.y !== to.y ? CURVE : 1
    for (let step = 1; step <= steps; step++) {
      const [t, u] = [step / steps, 1 - step / steps]
      const middle = (from.x + to.x) / 2
      points.push(
        steps === 1
          ? to
          : {
              x: u ** 3 * from.x + 3 * u * t * middle + t ** 3 * to.x,
              y: (u ** 3 + 3 * u ** 2 * t) * from.y + (3 * u * t ** 2 + t ** 3) * to.y,
            },
      )
    }
  })
  return points
}

// the point a share of the way along a route, by length
export function along(route: Route, share: number): Point {
  const points = stepsOf(route)
  const lengths = points.slice(1).map((to, index) => Math.hypot(to.x - points[index].x, to.y - points[index].y))
  let left = share * lengths.reduce((sum, each) => sum + each, 0)
  for (const [index, length] of lengths.entries()) {
    if (left <= length && length > 0) {
      const [from, to] = [points[index], points[index + 1]]
      return { x: from.x + ((to.x - from.x) * left) / length, y: from.y + ((to.y - from.y) * left) / length }
    }
    left -= length
  }
  return points.at(-1)!
}

const HALF = 9

// the labels a copy lies over, by their place in the layout
export const coveredBy = (items: Travelling[], labels: Box[]) =>
  labels.flatMap(({ x, y, width, height }, index) =>
    items.some(({ at }) => at.x + HALF > x && at.x - HALF < x + width && at.y + HALF > y && at.y - HALF < y + height)
      ? [index]
      : [],
  )

const KEY = 'climb.lab.movement'

// the author's choice in this browser, and otherwise the system's
export function movementChosen(): boolean {
  try {
    const kept = localStorage.getItem(KEY)
    if (kept !== null) return kept === 'on'
  } catch {
    // a browser refusing storage follows the system
  }
  return !matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function keepMovement(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // the choice lasts until the page is left
  }
}
