import type { LabSystem } from '@/api/client'
import { GRID, itemRoom, linksOf, PORT_STEP, workerRoom, type Places, type Room } from '@/lab/layout'
import type { Tier } from '@/lab/tiers'

const GUTTER = 48
const GAP = 16

type Node = Room & {
  column: number
  lane: boolean
  x: number
  y: number
  into: { from: Node }[]
  onto: Node[]
}

// where the parts of a lab stand until the learner moves them: from left to
// right by what each receives from, the answer last
export function arranged(system: LabSystem, answerName: string, tiers: Record<string, Tier[]> = {}): Places {
  const columnOf = ranks(system)
  const last = Math.max(0, ...columnOf.values()) + 1
  const columns: Node[][] = Array.from({ length: last + 1 }, () => [])
  const add = (column: number, room: Room, lane = false) => {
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
  // connections from one source share, so there is room to draw it
  const lanes = new Map<string, Node>()
  for (const link of linksOf(system)) {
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
    join(from, to)
  }

  order(columns)
  place(columns)

  const top = Math.min(...columns.flat().map((node) => node.y - node.up))
  let x = 0
  for (const column of columns) {
    const left = Math.max(0, ...column.map((node) => node.left))
    for (const node of column) {
      node.x = x + left
      node.y -= top
    }
    x += left + Math.max(0, ...column.map((node) => node.right)) + GUTTER
  }
  const at = (node: Node) => ({ x: Math.round(node.x / GRID), y: Math.round(node.y / GRID) })
  return { parts: Object.fromEntries([...nodes].map(([id, node]) => [id, at(node)])), answer: at(answer) }
}

const portY = (node: Node, index: number) => node.y + (index - (node.into.length - 1) / 2) * PORT_STEP

function join(from: Node, to: Node) {
  to.into.push({ from })
  from.onto.push(to)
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
