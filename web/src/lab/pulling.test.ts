import { LAB_WORDS } from '@climb/core'
import { expect, it } from 'vitest'

import { layoutSystem, type Drawn } from '@/lab/layout'
import { placesOf } from '@/lab/part'
import { ANSWER, endsOf, openTo, outcomeOf, plusesOf, sourcesOf, targetAt, type Pull, type Target } from '@/lab/pulling'

const WORDS = LAB_WORDS.pull
const takes = (...names: string[]) => names.map((name) => ({ name, optional: false }))
// text -> a.x, a -> b.x, b answers. b.y and c are empty, and b.old is loose
const SYSTEM: Drawn = {
  inputs: ['text'],
  workers: { a: '', b: '', c: '' },
  connections: [
    { source: 'text', worker: 'a', input: 'x' },
    { source: 'a', worker: 'b', input: 'x' },
    { source: 'text', worker: 'b', input: 'old' },
  ],
  output: 'b',
  names: { text: 'the text', a: 'splitter', b: 'ranker', c: 'judge' },
  takes: { a: takes('x'), b: takes('x', 'y'), c: [{ name: 'spare', optional: true }, ...takes('z')] },
}
const LAYOUT = layoutSystem(SYSTEM, 'Answer', {}, {
  parts: { text: { x: 0, y: 0 }, a: { x: 15, y: 0 }, b: { x: 30, y: 0 }, c: { x: 30, y: 20 } },
  answer: { x: 45, y: 0 },
})
const at = (worker: string, input: string): Target => ({ of: 'end', end: { worker, input } })
const from = (source: string): Pull => ({ source, from: null })
const MOVED: Pull = { source: 'a', from: { worker: 'b', input: 'x' } }

it.each<[string, Pull, Target, string | null, unknown[]]>([
  ['an empty input', from('a'), at('b', 'y'), WORDS.connects('y'), [{ worker: 'b', input: 'y', old: null, new: 'a' }]],
  ['a taken input', from('text'), at('b', 'x'), WORDS.replaces('splitter'), [{ worker: 'b', input: 'x', old: 'a', new: 'text' }]],
  ['a body, past its optional input', from('a'), { of: 'worker', id: 'c' }, WORDS.connects('z'), [{ worker: 'c', input: 'z', old: null, new: 'a' }]],
  ['a body with no empty input', from('text'), { of: 'worker', id: 'a' }, WORDS.full, []],
  ['the input it feeds already', from('a'), at('b', 'x'), WORDS.same, []],
  ['a loop', from('b'), at('a', 'x'), WORDS.loop, []],
  ['itself', from('c'), { of: 'worker', id: 'c' }, WORDS.loop, []],
  ['the answer', from('c'), { of: 'end', end: ANSWER }, WORDS.replaces('ranker'), [{ ...ANSWER, old: 'b', new: 'c' }]],
  ['the answer, from a lab input', from('text'), { of: 'end', end: ANSWER }, WORDS.noInput, []],
  ['a lost input', from('a'), at('b', 'old'), WORDS.gone, []],
  ['empty canvas', from('a'), { of: 'canvas' }, LAB_WORDS.place.here, []],
  ['another part', MOVED, { of: 'part' }, null, []],
  ['its own input', MOVED, at('b', 'x'), WORDS.stays, []],
  ['the body it ended at', MOVED, { of: 'worker', id: 'b' }, WORDS.stays, []],
  ['empty canvas, with an end', MOVED, { of: 'canvas' }, WORDS.deletes, [{ worker: 'b', input: 'x', old: 'a', new: null }]],
  ['another input, with an end', MOVED, at('c', 'z'), WORDS.connects('z'), [
    { worker: 'b', input: 'x', old: 'a', new: null },
    { worker: 'c', input: 'z', old: null, new: 'a' },
  ]],
  ['a lost input’s end, to empty canvas', { source: 'text', from: { worker: 'b', input: 'old' } }, { of: 'canvas' }, WORDS.deletes, [
    { worker: 'b', input: 'old', old: 'text', new: null },
  ]],
])('says what a drop on %s does', (_, pull, target, says, changes) => {
  expect(outcomeOf(SYSTEM, pull, target)).toMatchObject({ says, changes })
})

it('counts no loop through the connection being moved, or through a lost input', () => {
  // a -> b.x moved away leaves b free to feed a
  const lines = [...SYSTEM.connections, { source: 'b', worker: 'c', input: 'z' }]
  const pull: Pull = { source: 'b', from: { worker: 'c', input: 'z' } }
  expect(outcomeOf({ ...SYSTEM, connections: lines }, pull, at('a', 'x')).says).toBe(WORDS.loop)
  const lost = { ...SYSTEM, connections: [{ source: 'a', worker: 'b', input: 'old' }] }
  expect(outcomeOf(lost, from('b'), at('a', 'x')).says).toBe(WORDS.connects('x'))
})

it('takes a drop on an input’s ring or name, a body, and the answer', () => {
  const [ends, places] = [endsOf(LAYOUT), placesOf(LAYOUT, new Set(['a']))]
  const on = (x: number, y: number) => targetAt({ x, y }, ends, places)
  const ring = ends.find(({ end }) => end.worker === 'c' && end.input === 'spare')!.at
  expect(on(ring.x, ring.y)).toEqual(at('c', 'spare'))
  expect(on(ring.x - 20, ring.y - 8)).toEqual(at('c', 'spare'))
  expect(on(30 * 16, 20 * 16)).toEqual({ of: 'worker', id: 'c' })
  expect(on(45 * 16, 0)).toEqual({ of: 'end', end: ANSWER })
  expect(on(0, 0)).toEqual({ of: 'part' })
  expect(on(15 * 16, 200)).toEqual({ of: 'canvas' })
})

it('opens the empty inputs that make no loop', () => {
  const open = (source: string) => openTo(SYSTEM, from(source), endsOf(LAYOUT)).map(({ end }) => `${end.worker}.${end.input}`)
  expect(open('text')).toEqual(['b.y', 'c.spare', 'c.z'])
  expect(open('b')).toEqual(['c.spare', 'c.z'])
})

it('offers a new input below the others, but to no function it would loop through', () => {
  const pluses = plusesOf(SYSTEM, from('b'), LAYOUT)
  expect(pluses.map(({ id }) => id)).toEqual(['c'])
  const [{ at: plus }] = pluses
  const target = targetAt(plus, endsOf(LAYOUT), placesOf(LAYOUT, new Set()), pluses)
  expect(target).toEqual({ of: 'plus', id: 'c' })
  expect(outcomeOf(SYSTEM, from('b'), target, () => ({ name: 'ranker' }))).toEqual({
    says: WORDS.adds('ranker'),
    name: 'connect',
    changes: [{ worker: 'c', input: 'ranker', old: null, new: 'b' }],
    adds: { worker: 'c', input: 'ranker' },
  })
  expect(outcomeOf(SYSTEM, from('b'), target, () => ({ why: WORDS.broken }))).toEqual({ says: WORDS.broken, changes: [] })
})

it('takes no connection to an input that waits for its code', () => {
  const waits = { ...SYSTEM, waits: { b: { old: 'old' } } }
  expect(outcomeOf(waits, from('a'), at('b', 'old')).says).toBe(LAB_WORDS.waiting.pointed)
})

it('offers no second input on a function no one has touched', () => {
  expect(plusesOf({ ...SYSTEM, untouched: ['c'] }, from('b'), LAYOUT)).toEqual([])
})

it('lists the sources an input can have, with no loop and no lab input for the answer', () => {
  expect(sourcesOf(SYSTEM, { worker: 'a', input: 'x' })).toEqual(['text', 'c'])
  expect(sourcesOf(SYSTEM, { worker: 'b', input: 'x' })).toEqual(['text', 'a', 'c'])
  expect(sourcesOf(SYSTEM, ANSWER)).toEqual(['a', 'b', 'c'])
  // the code has no such input, so it can only lose its line
  expect(sourcesOf(SYSTEM, { worker: 'b', input: 'old' })).toEqual(['text'])
})
