import type { Box, Route } from '@/lab/layout'
import type { Point } from '@/lab/parts'

// `of` names the one source whose connections pass through
export type Obstacle = { box: Box; of?: string }
// `lead` is how far an end runs level before the connection may bend
type End = Point & { lead: number }
type Asked = { source: string; from: End; to: End }

const BENDS = [48, 32, 16]
const STEP = 8
// how far past an end a detour looks for room to bend
const REACH = 96
const CLEAR = 10

// each connection with the points it is drawn through. It bends once where
// that is free, passes round the parts in its way otherwise, and crosses them
// where there is no way round
export function routed<T extends Asked>(asked: T[], obstacles: Obstacle[]): (T & { route: Route })[] {
  // the level stretches drawn so far: two sources sharing one read as one line
  const drawn: { source: string; y: number; from: number; to: number }[] = []
  return asked.map((each) => {
    const { source, from, to } = each
    const start = from.x + from.lead
    const end = to.x - to.lead
    const inWay = obstacles.flatMap(({ box, of }) => (of === undefined || of !== source ? [box] : []))
    const free = (x: number, right: number, y: number, bottom: number) =>
      !inWay.some((box) => x < box.x + box.width && box.x < right && y < box.y + box.height + 1 && box.y - 1 < bottom)
    const level = (y: number, x: number, right: number) =>
      x >= right ||
      (free(x, right, y, y) &&
        !drawn.some((line) => line.source !== source && Math.abs(line.y - y) < 4 && line.from < right && x < line.to))
    const bends = (x: number, width: number, one: number, other: number) =>
      free(x, x + width, Math.min(one, other), Math.max(one, other))

    const once = (): Route | null => {
      for (const width of [Math.min(BENDS[0], end - start), ...BENDS.slice(1)])
        for (let x = end - width; width >= BENDS.at(-1)! && x >= start; x -= STEP)
          if (bends(x, width, from.y, to.y) && level(from.y, start, x) && level(to.y, x + width, end))
            return [from, { x, y: from.y }, { x: x + width, y: to.y }, to]
      return null
    }
    const twice = (): Route | null => {
      const far = (y: number) => Math.abs(y - from.y) + Math.abs(y - to.y)
      const heights = inWay
        .filter((box) => box.x < end && start < box.x + box.width)
        .flatMap((box) => [box.y - CLEAR, box.y + box.height + CLEAR])
        .sort((one, other) => far(one) - far(other))
      for (const width of BENDS)
        for (const y of heights) {
          let [left, right] = [start, end - width]
          while (left < start + REACH && !(bends(left, width, from.y, y) && level(from.y, start, left))) left += STEP
          while (right > end - REACH && !(bends(right, width, y, to.y) && level(to.y, right + width, end))) right -= STEP
          if (left >= start + REACH || right <= end - REACH || left + width > right) continue
          if (level(y, left + width, right))
            return [from, { x: left, y: from.y }, { x: left + width, y }, { x: right, y }, { x: right + width, y: to.y }, to]
        }
      return null
    }

    const found = once() ?? twice() ?? [from, { x: start, y: from.y }, { x: end, y: to.y }, to]
    const route = found.map(({ x, y }) => ({ x, y }))
    for (let index = 0; index < route.length; index += 2)
      drawn.push({ source, y: route[index].y, from: route[index].x, to: route[index + 1].x })
    return { ...each, route }
  })
}
