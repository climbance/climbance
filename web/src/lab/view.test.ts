import { expect, it } from 'vitest'

import { fitted, kept, opening, panned, zoomed, revealing } from '@/lab/view'

const SYSTEM = { x: 0, y: 0, width: 600, height: 200 }
const DESK = { width: 800, height: 700 }
const PHONE = { width: 370, height: 600 }

it.each([
  ['in', 1.5],
  ['out', 0.5],
  ['in past the most', 100],
  ['out past the least', 0.001],
])('zooms %s round a point, which stays on the same part', (_, factor) => {
  const [view, at] = [{ x: 30, y: -20, scale: 1.1 }, { x: 210, y: 90 }]
  const part = (seen: typeof view) => [(at.x - seen.x) / seen.scale, (at.y - seen.y) / seen.scale]
  const after = zoomed(view, at, factor)
  expect(after.scale).not.toBe(view.scale)
  part(after).forEach((each, axis) => expect(each).toBeCloseTo(part(view)[axis]))
})

it('opens on the whole system, centred', () => {
  expect(opening(SYSTEM, DESK)).toEqual({ x: 40, y: 230, scale: 1.2 })
  expect(fitted(SYSTEM, DESK)).toEqual(opening(SYSTEM, DESK))
})

it('opens a system too wide to read on its inputs, and fits it whole when asked', () => {
  expect(opening(SYSTEM, PHONE)).toMatchObject({ x: 0, scale: 0.75 })
  const { x, scale } = fitted(SYSTEM, PHONE)
  expect(x).toBeCloseTo(0)
  expect(SYSTEM.width * scale).toBeCloseTo(PHONE.width)
})

it('shows a system the same wherever it starts', () => {
  const moved = { ...SYSTEM, x: -300, y: 50 }
  for (const canvas of [DESK, PHONE])
    for (const [shown, before] of [opening, fitted].map((view) => [view(moved, canvas), view(SYSTEM, canvas)])) {
      expect(shown.x - 300 * shown.scale).toBeCloseTo(before.x)
      expect(shown.y + 50 * shown.scale).toBeCloseTo(before.y)
    }
  const far = kept({ x: 1e4, y: -1e4, scale: 1 }, moved, DESK)
  expect(far).toMatchObject({ x: 736 + 300, y: -136 - 50 })
})

it.each([
  [{ x: 1e4, y: 1e4 }, { x: 736, y: 636 }],
  [{ x: -1e4, y: -1e4 }, { x: -536, y: -136 }],
])('keeps part of the system in the canvas, panned by %j', (by, at) => {
  expect(kept(panned({ x: 0, y: 0, scale: 1 }, by), SYSTEM, DESK)).toMatchObject(at)
})

it('moves just enough to show a part whole', () => {
  const canvas = { width: 400, height: 300 }
  const view = { x: 0, y: 0, scale: 2 }
  const at = (x: number, y: number) => revealing(view, { x, y, width: 50, height: 20 }, canvas)
  expect(at(50, 50)).toEqual(view)
  expect(at(200, 50)).toEqual({ x: -116, y: 0, scale: 2 })
  expect(at(-30, 160)).toEqual({ x: 76, y: -76, scale: 2 })
  // too wide to show whole, it shows from its start
  expect(revealing(view, { x: 100, y: 50, width: 900, height: 20 }, canvas).x).toBe(-184)
})
