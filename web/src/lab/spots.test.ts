import { expect, it } from 'vitest'

import { copiesAt, middleOf } from '@/lab/copying'
import type { Drawn, Places } from '@/lab/layout'
import { freeSpot } from '@/lab/spots'

const SYSTEM: Drawn = {
  inputs: ['text'],
  workers: { a: '', b: '' },
  connections: [],
  output: null,
  names: { text: 'text', a: 'splitter', b: 'ranker' },
  takes: { a: [{ name: 'x', optional: false }], b: [] },
}
const PLACES: Places = { parts: { text: { x: 0, y: 0 }, a: { x: 15, y: 0 }, b: { x: 30, y: 0 } }, answer: { x: 45, y: 0 } }

it('leaves a new function where nothing is, and moves it off a part', () => {
  expect(freeSpot(SYSTEM, PLACES, {}, { x: 15, y: 40 })).toEqual({ x: 15, y: 40 })
  const { x, y } = freeSpot(SYSTEM, PLACES, {}, { x: 15, y: 0 })
  expect(Math.max(Math.abs(x - 15), Math.abs(y))).toBeGreaterThanOrEqual(5)
  expect(Math.max(Math.abs(x - 15), Math.abs(y))).toBeLessThan(12)
})

it('leaves the lines clear', () => {
  const wired = { ...SYSTEM, connections: [{ source: 'text', worker: 'a', input: 'x' }] }
  const far = { ...PLACES, parts: { ...PLACES.parts, text: { x: -60, y: 0 } } }
  expect(freeSpot(SYSTEM, far, {}, { x: -25, y: 0 })).toEqual({ x: -25, y: 0 })
  expect(Math.abs(freeSpot(wired, far, {}, { x: -25, y: 0 }).y)).toBeGreaterThanOrEqual(3)
})

it('finds room for several copies as they stand', () => {
  const ids = ['a', 'b']
  const at = (step: { x: number; y: number }) => copiesAt(PLACES, ids, step)
  const { a, b } = at(freeSpot(SYSTEM, PLACES, {}, middleOf(PLACES, ids), { ids, at }))
  expect([b.x - a.x, b.y - a.y]).toEqual([15, 0])
  expect(Math.abs(a.y)).toBeGreaterThanOrEqual(5)
})
