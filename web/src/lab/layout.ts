import type { Lab, LabSystem } from '@/api/client'
import type { Point } from '@/lab/parts'
import { routed, type Obstacle } from '@/lab/route'
import type { Tier } from '@/lab/tiers'

// the step of the grid the places count in, in the units `parts.ts` draws in
export const GRID = 16
// the widths of a character are the interface's mono face at the name's and
// the input's type size
export const NAME = { char: 7.8, height: 20, most: 132 }
const INPUT = { char: 7.2, height: 16, most: 96 }
const WORKER = { half: 37, top: 31, port: 41 }
// a model hangs below its function, on a line of this length
const MODEL = { radius: { small: 20, large: 31 }, line: 16, gap: 12 }
const ITEM = { half: 9, port: 14 }
export const PORT_STEP = 24
const MARGIN = 24

export type Model = { tier: Tier; at: Point; radius: number }
export type Box = { x: number; y: number; width: number; height: number }
export type Label = Box & { text: string; of: 'name' | 'input' | 'loose' | 'waiting' }
// straight between points 0 and 1, a curve from 1 to 2, straight again from
// 2 to 3, and so on
export type Route = Point[]

// the box holds everything drawn, and can start left of and above zero
export type Layout = Box & {
  inputs: { id: string; at: Point }[]
  // `output` is where the worker's value rests
  workers: { id: string; at: Point; ports: (Omit<Port, 'y'> & { at: Point })[]; output: Point; models: Model[] }[]
  answer: Point
  labels: Label[]
  // both ends are ids. `worker` is null on the connection to the answer
  connections: { source: string; worker: string | null; input: string | null; loose: boolean; waits?: string; route: Route }[]
}

// every part's place by its id, and the answer's, in steps of the grid
export type Places = { parts: Record<string, Point>; answer: Point }

// a system as the canvas draws it. `takes` holds the inputs of each worker's
// applied code
export type Drawn = LabSystem & {
  takes: Record<string, Lab['workers'][number]['inputs']>
  // by worker, the inputs its draft alone has and a connection waits for, each
  // with the name the draft gives it now
  waits?: Record<string, Record<string, string>>
  // the workers that still hold a new one's code and receive nothing
  untouched?: string[]
}

// one input of a worker, `y` from the worker's centre. A loose one has a
// connection, and the applied code lacks the input. `waits` is the name a draft
// gives such an input
export type Port = { input: string; optional: boolean; loose: boolean; waits?: string; source: string | null; y: number }

// the inputs of the code in its order, then the loose ones, apart
export function portsOf({ takes, connections, waits }: Drawn, id: string): Port[] {
  const into = connections.filter(({ worker }) => worker === id)
  const own = (takes[id] ?? []).map(({ name, optional = false }, index, { length }) => ({
    input: name,
    optional,
    loose: false,
    source: into.find(({ input }) => input === name)?.source ?? null,
    y: (index - (length - 1) / 2) * PORT_STEP,
  }))
  const below = own.length > 0 ? own.at(-1)!.y + PORT_STEP * 1.5 : 0
  const loose = into
    .filter(({ input }) => !own.some((each) => each.input === input))
    .map(({ input, source }, index) => ({ input, optional: false, loose: true, waits: waits?.[id]?.[input], source, y: below + index * PORT_STEP }))
  return [...own, ...loose]
}

// how far a part and its names reach from its centre
export type Room = { up: number; down: number; left: number; right: number }

// the system drawn with each part at its place, wherever that is
export function layoutSystem(
  system: Drawn,
  answerName: string,
  tiers: Record<string, Tier[]>,
  places: Places,
): Layout {
  const at = (id: string): Point => ({ x: places.parts[id].x * GRID, y: places.parts[id].y * GRID })
  const answer = { x: places.answer.x * GRID, y: places.answer.y * GRID }

  const inputs = system.inputs.map((id) => ({ id, at: at(id), room: itemRoom(system.names[id]) }))
  const workers = Object.keys(system.workers).map((id) => {
    const { x, y } = at(id)
    const ports = portsOf(system, id)
    const room = workerRoom(system.names[id], ports, tiers[id] ?? [])
    return {
      id,
      at: { x, y },
      room,
      ports: ports.map(({ y: down, ...port }) => ({ ...port, at: { x: x - WORKER.port, y: y + down } })),
      output: { x: x + WORKER.port + ITEM.half + 5, y },
      models: modelsAt({ x, y: y + room.down }, tiers[id] ?? []),
    }
  })

  const named = (name: string, { x, y }: Point, { up }: Room): Label => {
    const width = widthOf(name, NAME)
    return { text: name, of: 'name', x: x - width / 2, y: y - up, width, height: NAME.height }
  }
  const labels = [
    ...[...inputs, ...workers].map(({ id, at, room }) => named(system.names[id], at, room)),
    named(answerName, answer, itemRoom(answerName)),
    ...workers.flatMap(({ ports }) =>
      ports.map(({ input, loose, waits, at }): Label => {
        const text = waits ?? input
        const width = widthOf(text, INPUT)
        return { text, of: waits !== undefined ? 'waiting' : loose ? 'loose' : 'input', x: at.x - 6 - width, y: at.y - 2 - INPUT.height, width, height: INPUT.height }
      }),
    ),
  ]

  const obstacles: Obstacle[] = [
    ...[...inputs.map(({ at }) => at), answer].map((each) => ({ box: around(each, ITEM.half) })),
    ...workers.flatMap(({ id, at, output, models }) => [
      { box: around(at, WORKER.half, WORKER.top) },
      ...models.map((model) => ({ box: around(model.at, model.radius) })),
      // a worker's own value rests on the start of its connections
      { box: around(output, ITEM.half), of: id },
    ]),
    ...labels.map((box) => ({ box })),
  ]
  const starts = new Map([
    ...inputs.map(({ id, at: { x, y } }) => [id, { x: x + ITEM.port, y, lead: 6 }] as const),
    ...workers.map(({ id, at: { x, y } }) => [id, { x: x + WORKER.port, y, lead: ITEM.half * 2 + 8 }] as const),
  ])
  const routes = routed(
    [
      ...workers.flatMap(({ id, ports }) =>
        ports.flatMap(({ input, loose, waits, source, at }) =>
          source === null ? [] : [{ link: { source, worker: id, input, loose, waits }, to: { ...at, lead: 6 + widthOf(waits ?? input, INPUT) } }],
        ),
      ),
      ...(system.output == null
        ? []
        : [{ link: { source: system.output, worker: null, input: null, loose: false, waits: undefined }, to: { x: answer.x - ITEM.port, y: answer.y, lead: 6 } }]),
    ].map(({ link, to }) => ({ link, source: link.source, from: starts.get(link.source)!, to })),
    obstacles,
  )

  const connections = routes.map(({ link, route }) => ({ ...link, route }))
  return {
    ...holding([...obstacles.map(({ box }) => box), ...connections.flatMap(({ route }) => route.map((point) => around(point, 0)))]),
    inputs: inputs.map(({ id, at }) => ({ id, at })),
    workers: workers.map(({ id, at, ports, output, models }) => ({ id, at, ports, output, models })),
    answer,
    labels,
    connections,
  }
}

// where the connections of an input or a worker start
export function startOf({ inputs, workers }: Layout, id: string): Point {
  const input = inputs.find((each) => each.id === id)
  const { x, y } = input ? input.at : workers.find((each) => each.id === id)!.at
  return { x: x + (input ? ITEM.port : WORKER.port), y }
}

const widthOf = (text: string, { char, most }: typeof NAME) => Math.min(most, Math.ceil(text.length * char) + 2)
const around = ({ x, y }: Point, half: number, tall = half): Box => ({ x: x - half, y: y - tall, width: half * 2, height: tall * 2 })

function holding(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x)) - MARGIN
  const y = Math.min(...boxes.map((box) => box.y)) - MARGIN
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) + MARGIN - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) + MARGIN - y,
  }
}

export function itemRoom(name: string): Room {
  const side = Math.max(ITEM.port, widthOf(name, NAME) / 2)
  return { up: ITEM.half + 4 + NAME.height, down: ITEM.half, left: side, right: side }
}

export function workerRoom(name: string, ports: Port[], tiers: Tier[]): Room {
  const side = Math.max(widthOf(name, NAME), rowOf(tiers)) / 2
  const heights = ports.map(({ y }) => y)
  return {
    // the name stands clear of the braces and of the top input's name
    up: Math.max(WORKER.top + 4, 2 + INPUT.height - Math.min(0, ...heights)) + NAME.height,
    down: Math.max(WORKER.top, ...heights.map((y) => y + 4)) + (tiers.length > 0 ? MODEL.line + tallest(tiers) : 0),
    left: Math.max(side, ...ports.map(({ input, waits }) => WORKER.port + 6 + widthOf(waits ?? input, INPUT))),
    right: Math.max(side, WORKER.port + ITEM.half * 2 + 8),
  }
}

const tallest = (tiers: Tier[]) => Math.max(...tiers.map((tier) => MODEL.radius[tier] * 2))
const rowOf = (tiers: Tier[]) =>
  tiers.reduce((sum, tier) => sum + MODEL.radius[tier] * 2, 0) + Math.max(0, tiers.length - 1) * MODEL.gap

// side by side, level at the top. `foot` is the lowest point of the part
function modelsAt(foot: Point, tiers: Tier[]): Model[] {
  let x = foot.x - rowOf(tiers) / 2
  return tiers.map((tier) => {
    const radius = MODEL.radius[tier]
    const model = { tier, at: { x: x + radius, y: foot.y - tallest(tiers) + radius }, radius }
    x += radius * 2 + MODEL.gap
    return model
  })
}
