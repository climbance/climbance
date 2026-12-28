import type { Lab } from '@/api/client'
import type { Edited } from '@/lab/edits'
import { GRID } from '@/lab/layout'
import type { Point } from '@/lab/parts'
import { sourceOf, type Wired } from '@/lab/wires'

// functions placed on the canvas: `web-app/pages/lab/placing.md`

// the connections of these functions, which come back with them
export const linesOf = ({ connections, output }: Wired, ids: string[]) => ({
  connections: connections.filter(({ source, worker }) => ids.includes(source) || ids.includes(worker)),
  answer: output !== null && ids.includes(output) ? output : null,
})

// as `climb.lab.placing` writes it
const passing = (input: string) => `def run(${input}):\n    return ${input}\n`

// the functions that hold a new function's code and receive nothing, by id
export const untouchedIn = (parts: Iterable<Edited>, wired: Wired): string[] =>
  [...parts].flatMap(({ part: { id }, text, applied }) => {
    if (applied?.inputs.length !== 1) return []
    const [{ name }] = applied.inputs
    const same = text === passing(name) && applied.text === text
    return same && sourceOf(wired, { worker: id, input: name }) === null ? [id] : []
  })

// how far a function's centre is right of the line that enters it
const ENTRY = 41
const MOST = 10_000

// the step of the grid a function stands on, by its centre, or by the end of
// the connection it is placed on
export function stepAt({ x, y }: Point, enters: boolean): Point {
  const step = (at: number) => Math.max(-MOST, Math.min(MOST, Math.round(at / GRID)))
  return { x: step(enters ? x + ENTRY : x), y: step(y) }
}

// the lab's parts that every reader of the page holds already, by id
export const presentIn = (lab: Lab, workers: string[], ...held: Record<string, unknown>[]) => ({
  inputs: lab.inputs.map(({ id }) => id),
  workers: workers.filter((id) => held.every((each) => id in each)),
})
