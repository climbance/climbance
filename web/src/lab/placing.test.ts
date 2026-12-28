import { expect, it } from 'vitest'

import type { Edited } from '@/lab/edits'
import { linesOf, stepAt, untouchedIn } from '@/lab/placing'

const NEW = 'def run(value):\n    return value\n'
const part = (text: string, code = text, inputs = ['value']): Edited => ({
  part: { of: 'worker', id: 'a' },
  text,
  saved: { text, version: 1 },
  applied: { text: code, revision: 1, inputs: inputs.map((name) => ({ name, optional: false })) },
  replaced: 0,
})
const line = { source: 'text', worker: 'a', input: 'value' }
const NONE = { connections: [], output: null }

it('tells a new function from one with other code or a connection', () => {
  expect(untouchedIn([part(NEW)], NONE)).toEqual(['a'])
  expect(untouchedIn([part(NEW)], { ...NONE, connections: [line] })).toEqual([])
  expect(untouchedIn([part(`${NEW}# mine`, NEW)], NONE)).toEqual([])
  expect(untouchedIn([part(NEW, 'def run(value): ...')], NONE)).toEqual([])
  expect(untouchedIn([part(NEW, NEW, ['value', 'more'])], NONE)).toEqual([])
})

it('finds the connections that go with a function', () => {
  const out = { source: 'a', worker: 'b', input: 'n' }
  const other = { source: 'text', worker: 'b', input: 'm' }
  expect(linesOf({ connections: [line, out, other], output: 'a' }, ['a'])).toEqual({ connections: [line, out], answer: 'a' })
})

it('stands a function on the grid, right of the connection that enters it', () => {
  expect(stepAt({ x: 100, y: 23 }, false)).toEqual({ x: 6, y: 1 })
  expect(stepAt({ x: 100, y: 23 }, true)).toEqual({ x: 9, y: 1 })
  expect(stepAt({ x: 1e9, y: 0 }, false).x).toBe(10_000)
})
