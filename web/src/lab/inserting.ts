import { LAB_WORDS } from '@climb/core'

import { portsOf, type Drawn, type Layout, type Route } from '@/lab/layout'
import { stepsOf } from '@/lab/movement'
import type { Point } from '@/lab/parts'
import type { End, SourceChange } from '@/lab/wires'

// a function let go on a connection: `web-app/pages/lab/placing.md`, Inserting a
// function

export type Line = { source: string; end: End; route: Route }

// how near a connection the middle of a function has to be. More than half a
// step of the grid, which the function stands on
const NEAR = 12

// the connection under the middle of a function. One that waits for its code,
// or that the code lost, takes none. Of two on one stretch, the one on top
export function lineAt(at: Point, { connections }: Layout): Line | null {
  let found: Line | null = null
  let nearest = NEAR
  for (const { source, worker, input, loose, route } of connections) {
    const away = loose ? Infinity : distance(at, stepsOf(route))
    if (away <= nearest) [found, nearest] = [{ source, end: { worker, input }, route }, away]
  }
  return found
}

// whether nothing is connected to the function, which alone can be inserted
export const isFree = ({ connections, output }: Drawn, id: string) =>
  output !== id && !connections.some(({ source, worker }) => source === id || worker === id)

export type Inserting = { says: string; line: Line | null; changes: SourceChange[] }

const says = (system: Drawn, { source, end }: Line) =>
  LAB_WORDS.place.inserts(system.names[source], end.worker === null ? LAB_WORDS.answer : system.names[end.worker])

export const insertsNew = (system: Drawn, line: Line): Inserting => ({ says: says(system, line), line, changes: [] })

// the first empty required input takes the line, or else the first optional one
export function insertsHeld(system: Drawn, line: Line, id: string): Inserting {
  const ports = portsOf(system, id)
  const port = ports.find(({ optional }) => !optional) ?? ports[0]
  if (!port) return { says: LAB_WORDS.place.noInput, line: null, changes: [] }
  return { says: says(system, line), line, changes: [takes(line, id), { worker: id, input: port.input, old: null, new: line.source }] }
}

// the line then starts at the function
export const takes = ({ source, end }: Line, id: string): SourceChange => ({ ...end, old: source, new: id })

const distance = (at: Point, points: Point[]) =>
  Math.min(
    ...points.slice(1).map((to, index) => {
      const from = points[index]
      const [x, y] = [to.x - from.x, to.y - from.y]
      const length = x * x + y * y
      const share = length === 0 ? 0 : Math.max(0, Math.min(1, ((at.x - from.x) * x + (at.y - from.y) * y) / length))
      return Math.hypot(at.x - from.x - share * x, at.y - from.y - share * y)
    }),
  )
