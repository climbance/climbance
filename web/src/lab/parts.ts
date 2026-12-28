import type { Shape } from '@/lab/shape'

export type Point = { x: number; y: number }

const TOKENS = {
  fill: '--card',
  rest: '--lab-rest',
  active: '--lab-active',
  failed: '--destructive',
  line: '--input',
} as const
export type Colours = Record<keyof typeof TOKENS, string>

// `scale` is screen pixels per unit, the display's density included. A worker
// is about 64 units wide
export type Pen = { g: CanvasRenderingContext2D; colours: Colours; scale: number }

// read through a computed colour: a canvas takes no var() or light-dark()
export function coloursOf(host: HTMLElement): Colours {
  const probe = host.ownerDocument.createElement('span')
  host.append(probe)
  const read = (token: string) => {
    probe.style.color = `var(${token})`
    return getComputedStyle(probe).color
  }
  const colours = Object.fromEntries(
    Object.entries(TOKENS).map(([name, token]) => [name, read(token)]),
  ) as Colours
  probe.remove()
  return colours
}

const SHOWN = 8 // lines of code
const CHAR = 1.75
const LINE = 5.9
const LEFT = -24
const KEYWORD = /^(def|for|in|if|not|return|import|from|while|else|class)$/

// code braces round the first lines of the worker's own code, centred on `at`.
// `lit` goes from 0 at rest to 1 at work
export function drawWorker(
  pen: Pen,
  at: Point,
  { failed, lit }: { failed: boolean; lit: number },
  code: string,
  zoom = 1,
) {
  const { g, colours } = pen
  const lines = code.trim().split('\n')
  const right = lines.length > SHOWN ? 25.4 : 26.5
  // marks turn into text as the worker is zoomed in
  const text = ramp(zoom, 1.3, 1.46)
  const marks = 1 - ramp(zoom, 1.22, 1.36)
  placed(g, at, () => {
    box(g, -29, -30, 58, 60, 11)
    fill(g, colours.fill)
    for (const side of [-1, 1]) {
      brace(g, side)
      stroke(g, failed ? colours.failed : colours.rest, 1.5)
      if (lit > 0) stroke(g, colours.active, 1.5 + lit, lit)
    }
    g.beginPath()
    g.rect(-28.5, -27, 57, 54)
    g.clip()
    const shown = lines.slice(0, SHOWN)
    shown.forEach((line, row) => {
      const y = (row - (shown.length - 1) / 2) * LINE
      if (marks > 0) drawMarks(pen, line, row, y, right, marks)
      if (text > 0) drawText(pen, line, y, right, text)
    })
    if (lines.length > SHOWN) {
      g.beginPath()
      g.moveTo(27.4, -22)
      g.lineTo(27.4, -22 + (44 * SHOWN) / lines.length)
      stroke(g, colours.rest, hairline(pen, 0.8), 0.4)
    }
  })
}

function drawMarks({ g, colours }: Pen, line: string, row: number, y: number, right: number, alpha: number) {
  for (const [index, word] of [...line.matchAll(/\S+/g)].entries()) {
    const x = LEFT + word.index * CHAR
    const width = Math.min(word[0].length * CHAR - 1.1, right - x)
    if (width <= 0.6) continue
    box(g, x, y - 0.9, width, 1.8, 0.9)
    // uneven, so two workers' code tells them apart
    fill(g, colours.rest, alpha * (index ? 0.4 + 0.3 * vary(row, index) : 0.9))
  }
}

function drawText({ g, colours }: Pen, line: string, y: number, right: number, alpha: number) {
  g.textAlign = 'left'
  g.fillStyle = colours.rest
  for (const word of line.matchAll(/[A-Za-z_]+|[^\sA-Za-z_]+/g)) {
    const x = LEFT + word.index * CHAR
    if (x + word[0].length * CHAR > right + 1) continue
    const keyword = KEYWORD.test(word[0])
    // the interface's mono face sets a character 0.6 of its size wide
    g.font = `${keyword ? 700 : 500} ${CHAR / 0.6}px 'JetBrains Mono Variable', monospace`
    faded(g, alpha * (keyword ? 1 : 0.85), () => g.fillText(word[0], x, y + CHAR * 0.55))
  }
}

function brace(g: CanvasRenderingContext2D, side: number) {
  g.beginPath()
  g.moveTo(side * 21, -31)
  g.bezierCurveTo(side * 31, -31, side * 30, -25, side * 30, -17)
  g.bezierCurveTo(side * 30, -7, side * 30, -2, side * 37, 0)
  g.bezierCurveTo(side * 30, 2, side * 30, 7, side * 30, 17)
  g.bezierCurveTo(side * 30, 25, side * 31, 31, side * 21, 31)
}

// a thin line from an output, its small dot, to a named input, its ring.
// `route` alternates straight and curved, as `layout.ts` gives. A `loose` one
// ends in a red cross
export function drawConnection({ g, colours }: Pen, route: Point[], loose: boolean) {
  const to = route[route.length - 1]
  follow(g, route)
  stroke(g, colours.line, 1.1)
  drawStart({ g, colours }, route[0])
  if (loose) {
    g.beginPath()
    for (const side of [-1, 1]) {
      g.moveTo(to.x - 3.4, to.y - side * 3.4)
      g.lineTo(to.x + 3.4, to.y + side * 3.4)
    }
    return stroke(g, colours.failed, 1.6)
  }
  drawRing({ g, colours }, to, false)
  circle(g, to.x, to.y, 1.3)
  fill(g, colours.rest, 0.5)
}

function follow(g: CanvasRenderingContext2D, route: Point[]) {
  g.beginPath()
  g.moveTo(route[0].x, route[0].y)
  route.slice(1).forEach((point, index) => {
    const before = route[index]
    const middle = (before.x + point.x) / 2
    if (index % 2) g.bezierCurveTo(middle, before.y, middle, point.y, point.x, point.y)
    else g.lineTo(point.x, point.y)
  })
}

// a connection that would take the function over it
export function drawTaking({ g, colours }: Pen, route: Point[]) {
  follow(g, route)
  stroke(g, colours.active, 2.4)
}

// a connection that waits for its code: whole, and short of the input
export function drawWaiting({ g, colours }: Pen, route: Point[]) {
  const to = route[route.length - 1]
  follow(g, [...route.slice(0, -1), { x: to.x - 10, y: to.y }])
  stroke(g, colours.active, 1.4)
  drawStart({ g, colours }, route[0])
}

// where a connection starts, or can be pulled from
export function drawStart({ g, colours }: Pick<Pen, 'g' | 'colours'>, { x, y }: Point) {
  circle(g, x, y, 2.6)
  fill(g, colours.rest)
}

// a connection still held by the pointer
export function drawPulled({ g, colours }: Pen, from: Point, to: Point) {
  follow(g, [from, { x: from.x + 6, y: from.y }, { x: to.x - 6, y: to.y }, to])
  stroke(g, colours.active, 1.6)
  for (const end of [from, to]) {
    circle(g, end.x, end.y, 2.6)
    fill(g, colours.active)
  }
}

// an input, empty until a connection fills it
export function drawRing({ g, colours }: Pick<Pen, 'g' | 'colours'>, { x, y }: Point, faint: boolean) {
  circle(g, x, y, 3.6)
  fill(g, colours.fill)
  stroke(g, colours.rest, 1.1, faint ? 0.45 : 1)
}

// joins the inputs of a worker that has several, drawn under their rings
export function drawRail({ g, colours }: Pen, ports: Point[]) {
  if (ports.length < 2) return
  g.beginPath()
  g.moveTo(ports[0].x, ports[0].y)
  g.lineTo(ports[ports.length - 1].x, ports[ports.length - 1].y)
  stroke(g, colours.rest, 1.1)
}

// one value, centred on `at`. `seed` keeps an item's own marks as it moves
export function drawItem(pen: Pen, at: Point, shape: Shape, active: boolean, seed = 0) {
  const { g, colours } = pen
  const colour = active ? colours.active : colours.rest
  const outline = (width: number, alpha = 1) => {
    fill(g, colours.fill)
    stroke(g, colour, width, alpha)
  }
  const rows = (x: number, y: number, width: number, height: number, count: number) => {
    for (let row = 0; row < count; row++) {
      const last = row === count - 1
      g.beginPath()
      g.moveTo(x, y + (row * height) / (count - 1))
      g.lineTo(x + width * (last ? 0.45 : 0.72 + vary(seed, row) * 0.28), y + (row * height) / (count - 1))
      stroke(g, colour, hairline(pen, row ? 0.55 : 0.85), row ? 0.75 : 1)
    }
  }
  placed(g, at, () => {
    if (shape === 'text') {
      page(g)
      outline(0.65)
      g.beginPath()
      g.moveTo(2.3, -8.8)
      g.lineTo(2.3, -5.4)
      g.lineTo(5.7, -5.4)
      stroke(g, colour, hairline(pen, 0.45))
      rows(-3.6, -3.2, 7.2, 9.6, 4)
    } else if (shape === 'record') {
      box(g, -6.6, -6.6, 13.2, 13.2, 3)
      outline(0.7)
      for (const row of [-1, 0, 1]) {
        circle(g, -3.3, row * 3.75, 0.95)
        fill(g, colour)
        g.beginPath()
        g.moveTo(-1.2, row * 3.75)
        g.lineTo(-1.2 + 5.4 * (0.6 + vary(seed, row + 1) * 0.4), row * 3.75)
        stroke(g, colour, hairline(pen, 0.7), 0.75)
      }
    } else if (shape === 'list') {
      for (const card of [2, 1, 0]) {
        box(g, -6 + card * 1.3, -4.4 - card * 2.3, 10.4, 11, 2.2)
        outline(0.65, 1 - card * 0.25)
      }
      rows(-4, -1.6, 6.4, 5.4, 3)
    } else if (shape === 'number') {
      circle(g, 0, 0, 6.2)
      outline(0.7)
      g.beginPath()
      for (const side of [-1, 1]) {
        g.moveTo(side * 1.25 + 0.45, -3)
        g.lineTo(side * 1.25 - 0.45, 3)
        g.moveTo(-3, side * 1.2)
        g.lineTo(3, side * 1.2)
      }
      stroke(g, colour, 0.8)
    } else {
      box(g, -4.8, -4.8, 9.6, 9.6, 2.4)
      outline(0.7)
    }
  })
}

// a page with its top right corner folded
function page(g: CanvasRenderingContext2D) {
  const [w, h] = [5.7, 8.8]
  g.beginPath()
  g.moveTo(-w + 1.6, -h)
  g.lineTo(w - 3.4, -h)
  g.lineTo(w, -h + 3.4)
  g.arcTo(w, h, -w, h, 1.6)
  g.arcTo(-w, h, -w, -h, 1.6)
  g.arcTo(-w, -h, w, -h, 1.6)
  g.closePath()
}

export function placed(g: CanvasRenderingContext2D, at: Point, draw: () => void) {
  g.save()
  g.translate(at.x, at.y)
  g.lineCap = 'round'
  draw()
  g.restore()
}

export function faded(g: CanvasRenderingContext2D, alpha: number, draw: () => void) {
  const before = g.globalAlpha
  g.globalAlpha = before * alpha
  draw()
  g.globalAlpha = before
}

export function fill(g: CanvasRenderingContext2D, colour: string, alpha = 1) {
  g.fillStyle = colour
  faded(g, alpha, () => g.fill())
}

export function stroke(g: CanvasRenderingContext2D, colour: string, width: number, alpha = 1) {
  g.strokeStyle = colour
  g.lineWidth = width
  faded(g, alpha, () => g.stroke())
}

function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

export function circle(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
}

// never under half a screen pixel, where a line would fade out
export const hairline = ({ scale }: Pen, width: number) => Math.max(width, 0.5 / scale)

// the same number from 0 to 1 for the same pair, so a redraw does not flicker
export function vary(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}

export function ramp(value: number, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
