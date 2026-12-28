import { LAB_WORDS } from '@climb/core'
import { expect, it } from 'vitest'

import { insertsHeld, insertsNew, isFree, lineAt, type Line } from '@/lab/inserting'
import { GRID, layoutSystem, type Drawn } from '@/lab/layout'

const input = (name: string, optional = false) => ({ name, optional })
// text -> a.x, a -> b.x, b answers. a.old is lost by the code, and the others
// are free
const SYSTEM: Drawn = {
  inputs: ['text'],
  workers: { a: '', b: '' },
  connections: [
    { source: 'text', worker: 'a', input: 'x' },
    { source: 'a', worker: 'b', input: 'x' },
    { source: 'text', worker: 'b', input: 'old' },
  ],
  output: 'b',
  names: { text: 'text', a: 'splitter', b: 'ranker', free: 'free' },
  takes: {
    a: [input('x')],
    b: [input('x')],
    several: [input('spare', true), input('first'), input('second')],
    spare: [input('spare', true), input('more', true)],
    none: [],
  },
}
const LAYOUT = layoutSystem(SYSTEM, 'Answer', {}, {
  parts: { text: { x: 0, y: 0 }, a: { x: 15, y: 0 }, b: { x: 30, y: 0 } },
  answer: { x: 45, y: 0 },
})
const middle = (from: number, to: number) => ({ x: ((from + to) / 2) * GRID, y: 0 })
const LINE: Line = { source: 'a', end: { worker: 'b', input: 'x' }, route: [] }
const LAST: Line = { source: 'b', end: { worker: null, input: null }, route: [] }

it('finds the line under a function, to the Answer too', () => {
  expect(lineAt(middle(15, 30), LAYOUT)).toMatchObject({ source: 'a', end: LINE.end })
  expect(lineAt(middle(30, 45), LAYOUT)).toMatchObject({ source: 'b', end: LAST.end })
  expect(lineAt({ ...middle(15, 30), y: 3 * GRID }, LAYOUT)).toBeNull()
})

it('finds no line that waits for its code, or that the code lost', () => {
  const lost = LAYOUT.connections.map((each) => ({ ...each, loose: true }))
  expect(lineAt(middle(15, 30), { ...LAYOUT, connections: lost })).toBeNull()
})

it.each([
  ['several', 'first'],
  ['spare', 'spare'],
])('leads the line through a function with inputs of kind %s, at %s', (id, port) => {
  expect(insertsHeld(SYSTEM, LINE, id)).toEqual({
    says: LAB_WORDS.place.inserts('splitter', 'ranker'),
    line: LINE,
    changes: [
      { worker: 'b', input: 'x', old: 'a', new: id },
      { worker: id, input: port, old: null, new: 'a' },
    ],
  })
})

it('inserts no function without inputs, and says so', () => {
  expect(insertsHeld(SYSTEM, LINE, 'none')).toEqual({ says: LAB_WORDS.place.noInput, line: null, changes: [] })
})

it('names the Answer at the end of its line', () => {
  expect(insertsNew(SYSTEM, LAST).says).toBe(LAB_WORDS.place.inserts('ranker', LAB_WORDS.answer))
  expect(insertsHeld(SYSTEM, LAST, 'several').changes[0]).toEqual({ ...LAST.end, old: 'b', new: 'several' })
})

it('takes a function for free without any line, to the Answer or a part', () => {
  expect(['a', 'b', 'several'].map((id) => isFree(SYSTEM, id))).toEqual([false, false, true])
  expect(isFree({ ...SYSTEM, connections: [] }, 'b')).toBe(false)
})
