import { expect, it } from 'vitest'

import type { Lab } from '@/api/client'
import { retyped } from '@/lab/draft'

it('retypes the inputs whose value differs, by their kind', () => {
  const lab = { inputs: [{ id: 'a', kind: 'text' }, { id: 'b', kind: 'json' }, { id: 'c', kind: 'json' }] } as Lab
  const typed = { a: 'old', b: '{"n":1}', c: '{' }
  expect(retyped(lab, typed, { a: 'new', b: { n: 1 }, c: [1] })).toEqual([
    { id: 'a', before: 'old', after: 'new' },
    { id: 'c', before: '{', after: '[\n  1\n]' },
  ])
})
