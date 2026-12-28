import { expect, it } from 'vitest'

import { appliedRenames, draftRenames, following, seenNow, waitsOf, type Drafted, type Seen } from '@/lab/waiting'

const input = (name: string) => ({ name, optional: false })
const TAKES = { a: [input('q')] }
const line = (name: string, source = 'text') => ({ source, worker: 'a', input: name })
const WIRED = { connections: [line('q'), line('new')], output: null }

// the waits after each draft in turn
function typed(...drafts: (string[] | null)[]) {
  let seen: Seen = {}
  return drafts.map((draft) => {
    const drafted: Drafted = { a: draft }
    seen = seenNow(seen, WIRED, TAKES, drafted)
    return waitsOf(WIRED, TAKES, drafted, seen).a ?? {}
  })
}

it('waits for an input the draft alone has, and for no other', () => {
  expect(typed(['q', 'new'])).toEqual([{ new: 'new' }])
  expect(typed(['q'])).toEqual([{}])
  expect(waitsOf({ connections: [line('q')], output: null }, TAKES, { a: ['q', 'new'] }, {})).toEqual({})
})

it('follows the name through a half typed line and an empty one', () => {
  expect(typed(['q', 'new'], ['q', 'ne'], null, ['q'], ['q', 'd'], ['q', 'docs'])).toEqual([
    { new: 'new' }, { new: 'ne' }, { new: 'new' }, {}, { new: 'd' }, { new: 'docs' },
  ])
})

it('loses a name whose place is unclear', () => {
  expect(typed(['q', 'new'], ['q', 'x', 'y']).at(-1)).toEqual({})
})

it('moves a renamed input’s connection to the new name, where that is free', () => {
  expect(draftRenames({ a: { new: 'docs', same: 'same' } })).toEqual([{ worker: 'a', from: 'new', to: 'docs' }])
  expect(following(WIRED, [{ worker: 'a', from: 'new', to: 'docs' }])).toEqual([
    { worker: 'a', input: 'new', old: 'text', new: null },
    { worker: 'a', input: 'docs', old: null, new: 'text' },
  ])
  expect(following(WIRED, [{ worker: 'a', from: 'q', to: 'new' }])).toEqual([])
})

it('tells a renamed input from one a connection waited for', () => {
  expect(appliedRenames(WIRED, 'a', ['q'], ['question', 'new'])).toEqual([{ worker: 'a', from: 'q', to: 'question' }])
  expect(appliedRenames(WIRED, 'a', ['q'], ['q', 'new'])).toEqual([])
})
