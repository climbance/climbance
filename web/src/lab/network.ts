import type { Model } from '@/lab/layout'
import { circle, faded, fill, hairline, placed, ramp, stroke, vary, type Pen, type Point } from '@/lab/parts'

// in the units of the large model, whose frame has this radius
const FRAME = 31
const LAYERS = [4, 7, 9, 9, 7, 4]
const TICKS = 72
// the waves that cross the network in one wait
const WAVES = 3

const NODES = LAYERS.flatMap((count, layer) =>
  Array.from({ length: count }, (_, index) => ({ x: (layer - 2.5) * 8.6, y: (index - (count - 1) / 2) * 4.7, layer })),
)
const LINKS = NODES.flatMap((from, a) =>
  NODES.flatMap((to, b) =>
    to.layer === from.layer + 1 && Math.abs(from.y - to.y) < 13 ? [{ from, to, seed: vary(a, b) }] : [],
  ),
)

// a model under its function, on a line from the braces. `share` is how much
// of a call's wait has passed, null between calls. With `moves` off, the
// network lights as a whole and only the ring fills
export function drawModel(pen: Pen, worker: Point, { at, radius }: Model, share: number | null, moves: boolean) {
  const { g, colours } = pen
  const from = { x: worker.x + Math.max(-14, Math.min(14, at.x - worker.x)), y: worker.y + 31 }
  const top = at.y - radius
  const middle = (from.y + top) / 2
  g.beginPath()
  g.moveTo(from.x, from.y)
  g.bezierCurveTo(from.x, middle, at.x, middle, at.x, top)
  stroke(g, colours.line, 1.1)
  placed(g, at, () => {
    const scale = radius / FRAME
    g.scale(scale, scale)
    const drawn = { ...pen, scale: pen.scale * scale }
    circle(g, 0, 0, FRAME)
    fill(g, colours.fill)
    stroke(g, share === null ? colours.rest : colours.active, (share === null ? 1.1 : 2) / scale)
    drawRing(drawn, share)
    drawNetwork(drawn, share, moves)
  })
}

function drawRing(pen: Pen, share: number | null) {
  const { g, colours } = pen
  for (let tick = 0; tick < TICKS; tick++) {
    const angle = ((tick + 0.5) / TICKS) * Math.PI * 2 - Math.PI / 2
    const [x, y] = [Math.cos(angle), Math.sin(angle)]
    const passed = share !== null && tick / TICKS < share
    const inner = passed ? 25.6 : tick % 6 ? 27.9 : 27
    g.beginPath()
    g.moveTo(x * 28.9, y * 28.9)
    g.lineTo(x * inner, y * inner)
    stroke(g, passed ? colours.active : colours.rest, hairline(pen, passed ? 1.4 : 0.55), passed ? 1 : 0.4)
  }
}

function drawNetwork(pen: Pen, share: number | null, moves: boolean) {
  const { g, colours } = pen
  const run = (share ?? 0) * WAVES
  const wave = Math.floor(run)
  // the layer the wave is at, from before the first to past the last
  const front = (run % 1) * 6.4 - 0.7
  const heat = (layer: number, seed: number, width: number) => {
    if (share === null) return 0
    if (!moves) return 0.8
    return Math.exp(-(((front - layer) / width) ** 2)) * ramp(vary(seed * 99, wave), 0.2, 0.6)
  }
  for (const { from, to, seed } of LINKS) {
    const half = (from.x + to.x) / 2
    const hot = heat(from.layer + 0.5, seed, 0.75)
    g.beginPath()
    g.moveTo(from.x, from.y)
    g.bezierCurveTo(half, from.y, half, to.y, to.x, to.y)
    stroke(g, colours.rest, hairline(pen, 0.32), 0.13 + 0.2 * seed)
    if (hot > 0.03) stroke(g, colours.active, hairline(pen, 0.5), hot * 0.6)
  }
  NODES.forEach(({ x, y, layer }, index) => {
    const hot = heat(layer, index + 1, 0.6)
    circle(g, x, y, 1.15 + hot * 0.6)
    fill(g, colours.rest)
    if (hot > 0.03) faded(g, hot, () => fill(g, colours.active))
  })
}
