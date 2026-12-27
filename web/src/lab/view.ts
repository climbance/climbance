import type { Box } from '@/lab/layout'
import type { Point } from '@/lab/parts'

export type Size = { width: number; height: number }
// where the system's origin stands in the canvas, in pixels, and the pixels
// one unit of the system takes
export type View = Point & { scale: number }

// a worker is 64 units wide: under 48 px its marks blur
const OPENING = { least: 0.75, most: 1.2 }
const LEAST = 0.1
const MOST = 8
// how much of the system stays in the canvas however far it is panned
const KEPT = 64

const within = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value))
const whole = (system: Size, canvas: Size) =>
  Math.min(canvas.width / system.width, canvas.height / system.height)

function centred(system: Box, canvas: Size, scale: number): View {
  return {
    x: (canvas.width - system.width * scale) / 2 - system.x * scale,
    y: (canvas.height - system.height * scale) / 2 - system.y * scale,
    scale,
  }
}

// the whole system, however small it reads
export const fitted = (system: Box, canvas: Size): View =>
  centred(system, canvas, within(whole(system, canvas), LEAST, OPENING.most))

// a system too large to read whole opens on its inputs, at the left
export function opening(system: Box, canvas: Size): View {
  const view = centred(system, canvas, within(whole(system, canvas), OPENING.least, OPENING.most))
  return { ...view, x: Math.max(0 - system.x * view.scale, view.x) }
}

export const panned = (view: View, by: Point): View => ({ ...view, x: view.x + by.x, y: view.y + by.y })

// the unit under `at` stays under it
export function zoomed(view: View, at: Point, factor: number): View {
  const scale = within(view.scale * factor, LEAST, MOST)
  const grown = scale / view.scale
  return { scale, x: at.x - (at.x - view.x) * grown, y: at.y - (at.y - view.y) * grown }
}

// the view moved back where the system would leave the canvas
export function kept(view: View, system: Box, canvas: Size): View {
  const axis = (at: number, start: number, length: number, room: number) => {
    const edge = Math.min(KEPT, length, room)
    return within(at, edge - length - start, room - edge - start)
  }
  return {
    ...view,
    x: axis(view.x, system.x * view.scale, system.width * view.scale, canvas.width),
    y: axis(view.y, system.y * view.scale, system.height * view.scale, canvas.height),
  }
}

const CLEAR = 16
// moved just enough that a part under the keyboard shows whole
export function revealing(view: View, box: Point & Size, canvas: Size): View {
  const axis = (at: number, start: number, length: number, room: number) => {
    const from = at + start * view.scale
    const past = from + length * view.scale + CLEAR - room
    return from < CLEAR || past > from - CLEAR ? at + CLEAR - from : at - Math.max(0, past)
  }
  return {
    ...view,
    x: axis(view.x, box.x, box.width, canvas.width),
    y: axis(view.y, box.y, box.height, canvas.height),
  }
}
