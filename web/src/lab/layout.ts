import type { LabSystem } from '@/api/client'
import type { Point } from '@/lab/parts'
import type { Tier } from '@/lab/tiers'

// in the units `parts.ts` draws in. The widths of a character are the
// interface's mono face at the name's and the input's type size
const NAME = { char: 7.8, height: 20, most: 132 }
const INPUT = { char: 7.2, height: 16, most: 96 }
const WORKER = { half: 37, top: 31, port: 41 }
// a model hangs below its function, on a line of this length
const MODEL = { radius: { small: 20, large: 31 }, line: 16, gap: 12 }
const ITEM = { half: 9, port: 14 }
const PORT_STEP = 24
const GUTTER = 48
const GAP = 16
const MARGIN = 24

export type Model = { tier: Tier; at: Point; radius: number }
export type Box = { x: number; y: number; width: number; height: number }
export type Label = Box & { text: string; of: 'name' | 'input' }
// straight between points 0 and 1, a curve from 1 to 2, straight again from
// 2 to 3, and so on: a curve only ever crosses the gap between two columns
export type Route = Point[]

export type Layout = {
  width: number
  height: number
  inputs: { id: string; at: Point }[]
  // `output` is where the worker's value rests, null where the answer holds it
  workers: { id: string; at: Point; ports: Point[]; output: Point | null; models: Model[] }[]
  answer: Point
  labels: Label[]
  // both ends are ids. `worker` is null on the connection to the answer
  connections: { source: string; worker: string | null; input: string | null; route: Route }[]
}

type Link = Pick<Layout['connections'][number], 'source' | 'worker' | 'input'>
// `up`, `down`, `left` and `right` are the room a node keeps round its centre
type Node = {
  column: number
  lane: boolean
  up: number
  down: number
  left: number
  right: number
  x: number
  y: number
  into: { from: Node; link?: Link }[]
  onto: Node[]
}

// parts from left to right by what each receives from, the answer last
export function layoutSystem(system: LabSystem, answerName: string, tiers: Record<string, Tier[]> = {}): Layout {
  const links: Link[] = [
    ...system.connections,
    { source: system.output, worker: null, input: null },
  ]
  const columnOf = ranks(system)
  const last = Math.max(...columnOf.values()) + 1
  const columns: Node[][] = Array.from({ length: last + 1 }, () => [])
  const add = (column: number, room: Pick<Node, 'up' | 'down' | 'left' | 'right'>, lane = false) => {
    const node: Node = { column, lane, ...room, x: 0, y: 0, into: [], onto: [] }
    columns[column].push(node)
    return node
  }

  const nodes = new Map<string, Node>()
  for (const id of system.inputs) nodes.set(id, add(0, itemRoom(system.names[id])))
  for (const id of Object.keys(system.workers)) {
    const inputs = system.connections.filter(({ worker }) => worker === id)
    nodes.set(id, add(columnOf.get(id)!, workerRoom(system.names[id], inputs.map(({ input }) => input), tiers[id] ?? [])))
  }
  const answer = add(last, itemRoom(answerName))

  // a connection skipping columns holds a free lane in each, which the
  // connections from one source share
  const lanes = new Map<string, Node>()
  for (const link of links) {
    let from = nodes.get(link.source)!
    const to = link.worker === null ? answer : nodes.get(link.worker)!
    for (let column = from.column + 1; column < to.column; column++) {
      const key = JSON.stringify([link.source, column])
      let lane = lanes.get(key)
      if (!lane) {
        lane = add(column, { up: 8, down: 8, left: 0, right: 0 }, true)
        lanes.set(key, lane)
        join(from, lane)
      }
      from = lane
    }
    join(from, to, link)
  }

  order(columns)
  place(columns)

  const top = Math.min(...columns.flat().map((node) => node.y - node.up)) - MARGIN
  for (const node of columns.flat()) node.y -= top
  let x = MARGIN
  const edges = columns.map((column) => {
    const left = Math.max(...column.map((node) => node.left))
    const right = Math.max(...column.map((node) => node.right))
    for (const node of column) node.x = x + left
    const edge = { left: x, right: x + left + right }
    x = edge.right + GUTTER
    return edge
  })

  const connections = [...nodes.values(), answer].flatMap((node) =>
    node.into.map(({ from, link }, index) => {
      const port = { x: node.x - (node === answer ? ITEM.port : WORKER.port), y: portY(node, index) }
      const route: Route = [{ x: edges[node.column].left, y: port.y }, port]
      let source = from
      for (; source.lane; source = source.into[0].from)
        route.unshift(
          { x: edges[source.column].left, y: source.y },
          { x: edges[source.column].right, y: source.y },
        )
      const out = source.x + (source.column === 0 ? ITEM.port : WORKER.port)
      route.unshift({ x: out, y: source.y }, { x: edges[source.column].right, y: source.y })
      return { ...link!, route }
    }),
  )
  const named = (name: string, node: Node): Label => {
    const width = widthOf(name, NAME)
    return { text: name, of: 'name', x: node.x - width / 2, y: node.y - node.up, width, height: NAME.height }
  }
  return {
    width: x - GUTTER + MARGIN,
    height: Math.max(...columns.flat().map((node) => node.y + node.down)) + MARGIN,
    inputs: system.inputs.map((id) => ({ id, at: at(nodes.get(id)!) })),
    workers: Object.keys(system.workers).map((id) => {
      const node = nodes.get(id)!
      return {
        id,
        at: at(node),
        ports: node.into.map((_, index) => ({ x: node.x - WORKER.port, y: portY(node, index) })),
        output: id === system.output ? null : { x: node.x + WORKER.port + ITEM.half + 5, y: node.y },
        models: modelsAt(node, tiers[id] ?? []),
      }
    }),
    answer: at(answer),
    labels: [
      ...[...nodes].map(([id, node]) => named(system.names[id], node)),
      named(answerName, answer),
      ...connections.flatMap(({ input, route }) => {
        if (input === null) return []
        const port = route.at(-1)!
        const width = widthOf(input, INPUT)
        return [
          { text: input, of: 'input' as const, x: port.x - 6 - width, y: port.y - 2 - INPUT.height, width, height: INPUT.height },
        ]
      }),
    ],
    connections,
  }
}

const at = ({ x, y }: Node): Point => ({ x, y })
const widthOf = (text: string, { char, most }: typeof NAME) => Math.min(most, Math.ceil(text.length * char) + 2)
const portY = (node: Node, index: number) => node.y + (index - (node.into.length - 1) / 2) * PORT_STEP

function join(from: Node, to: Node, link?: Link) {
  to.into.push({ from, link })
  from.onto.push(to)
}

function itemRoom(name: string) {
  const side = Math.max(ITEM.port, widthOf(name, NAME) / 2)
  return { up: ITEM.half + 4 + NAME.height, down: ITEM.half, left: side, right: side }
}

function workerRoom(name: string, inputs: string[], tiers: Tier[]) {
  const side = Math.max(widthOf(name, NAME), rowOf(tiers)) / 2
  const ports = ((inputs.length - 1) / 2) * PORT_STEP
  return {
    // the name stands clear of the braces and of the top input's name
    up: Math.max(WORKER.top + 4, ports + 2 + INPUT.height) + NAME.height,
    down: Math.max(WORKER.top, ports + 4) + (tiers.length > 0 ? MODEL.line + tallest(tiers) : 0),
    left: Math.max(side, ...inputs.map((input) => WORKER.port + 6 + widthOf(input, INPUT))),
    right: Math.max(side, WORKER.port + ITEM.half * 2 + 8),
  }
}

const tallest = (tiers: Tier[]) => Math.max(...tiers.map((tier) => MODEL.radius[tier] * 2))
const rowOf = (tiers: Tier[]) =>
  tiers.reduce((sum, tier) => sum + MODEL.radius[tier] * 2, 0) + Math.max(0, tiers.length - 1) * MODEL.gap

// side by side under the function, level at the top
function modelsAt(node: Node, tiers: Tier[]): Model[] {
  let x = node.x - rowOf(tiers) / 2
  return tiers.map((tier) => {
    const radius = MODEL.radius[tier]
    const model = { tier, at: { x: x + radius, y: node.y + node.down - tallest(tiers) + radius }, radius }
    x += radius * 2 + MODEL.gap
    return model
  })
}

// each part's column: inputs in the first, a worker one past its last source
function ranks(system: LabSystem): Map<string, number> {
  const found = new Map(system.inputs.map((id) => [id, 0]))
  const rank = (id: string): number => {
    const known = found.get(id)
    if (known !== undefined) return known
    const sources = system.connections.filter(({ worker }) => worker === id)
    const column = 1 + Math.max(0, ...sources.map(({ source }) => rank(source)))
    found.set(id, column)
    return column
  }
  Object.keys(system.workers).forEach(rank)
  return found
}

const mean = (values: number[]) => values.reduce((sum, each) => sum + each, 0) / values.length

// each column sorted by the mean place of its neighbours, in turn from both
// sides, which leaves few connections crossing
function order(columns: Node[][]) {
  const settle = (column: Node[], sides: (node: Node) => Node[]) => {
    const wanted = new Map(
      column.map((node) => {
        const beside = sides(node)
        return [node, beside.length > 0 ? mean(beside.map((each) => each.y)) : node.y]
      }),
    )
    column.sort((one, other) => wanted.get(one)! - wanted.get(other)!)
    number(column)
  }
  // `y` holds a node's place in its column, as a share, until `place`
  const number = (column: Node[]) => column.forEach((node, index) => (node.y = (index + 0.5) / column.length))
  columns.forEach(number)
  for (let sweep = 0; sweep < 4; sweep++) {
    columns.slice(1).forEach((column) => settle(column, (node) => node.into.map(({ from }) => from)))
    columns.slice(0, -1).reverse().forEach((column) => settle(column, (node) => node.onto))
  }
  for (const node of columns.flat()) node.into.sort((one, other) => one.from.y - other.from.y)
}

// the heights at which each input would be level with its source
const sources = (node: Node) =>
  node.into.map(({ from }, index) => from.y - (portY(node, index) - node.y))

// each node as near its neighbours' height as the nodes above and below allow
function place(columns: Node[][]) {
  for (const column of columns) pack(column, column.map(() => 0))
  for (let sweep = 0; sweep < 8; sweep++)
    for (const column of sweep % 2 ? [...columns].reverse() : columns)
      pack(
        column,
        column.map((node) => {
          const beside = [
            ...sources(node),
            ...node.onto.flatMap((to) =>
              to.into.flatMap(({ from }, index) => (from === node ? [portY(to, index)] : [])),
            ),
          ]
          return beside.length > 0 ? mean(beside) : node.y
        }),
      )
  // last, each node level with its sources alone, so a lone connection is straight
  for (const column of columns.slice(1))
    pack(column, column.map((node) => (node.into.length > 0 ? mean(sources(node)) : node.y)))
}

// the heights nearest the wanted ones that keep the order and the room:
// neighbours that would overlap move as one block, to the mean of their wishes
function pack(column: Node[], wanted: number[]) {
  let depth = 0
  const depths = column.map((node, index) => {
    if (index > 0) depth += column[index - 1].down + GAP + node.up
    return depth
  })
  const blocks: number[][] = []
  for (const [index, wish] of wanted.entries()) {
    let block = [wish - depths[index]]
    while (blocks.length > 0 && mean(blocks.at(-1)!) > mean(block)) block = [...blocks.pop()!, ...block]
    blocks.push(block)
  }
  blocks
    .flatMap((block) => block.map(() => mean(block)))
    .forEach((height, index) => (column[index].y = height + depths[index]))
}
