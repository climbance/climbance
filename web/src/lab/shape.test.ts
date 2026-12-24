import { expect, it } from 'vitest'

import { shapeOf } from '@/lab/shape'

it.each([
  ['a report', 'text'],
  ['', 'text'],
  ['5', 'text'],
  ['{"a": 1}', 'text'],
  [{ a: 1 }, 'record'],
  [{}, 'record'],
  [['a', 'b'], 'list'],
  [[], 'list'],
  [6.5, 'number'],
  [0, 'number'],
  [true, 'other'],
  [false, 'other'],
  [null, 'other'],
])('draws %j as %s', (value, shape) => {
  expect(shapeOf(value)).toBe(shape)
})
