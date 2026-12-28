import { insertsHeld, type Inserting, type Line } from '@/lab/inserting'
import { portsOf, type Drawn, type Places } from '@/lab/layout'
import type { Point } from '@/lab/parts'

// functions copied on the canvas: `web-app/pages/lab/placing.md`, Copying
// functions

// a copy by the id the page minted, of the function `of`
export type Copy = { id: string; of: string; place: Point }

// where the copies stand with their middle at this step of the grid, and the
// originals' arrangement kept
export function copiesAt({ parts }: Places, ids: string[], at: Point): Record<string, Point> {
  const middle = (axis: 'x' | 'y') => {
    const all = ids.map((id) => parts[id][axis])
    return Math.round((Math.min(...all) + Math.max(...all)) / 2)
  }
  const by = { x: at.x - middle('x'), y: at.y - middle('y') }
  return Object.fromEntries(ids.map((id) => [id, { x: parts[id].x + by.x, y: parts[id].y + by.y }]))
}

// these functions alone, with the connections between them
export function among(system: Drawn, ids: string[]): Drawn {
  const kept = ({ source, worker }: Drawn['connections'][number]) => ids.includes(source) && ids.includes(worker)
  const workers = Object.fromEntries(ids.map((id) => [id, system.workers[id]]))
  return { ...system, inputs: [], workers, connections: system.connections.filter(kept), output: null }
}

// a copy alone starts with every input empty
export const insertsCopy = (system: Drawn, line: Line, of: string, id: string): Inserting =>
  insertsHeld(system, line, id, portsOf({ ...system, connections: [] }, of))
