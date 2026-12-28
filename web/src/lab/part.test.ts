import { expect, it } from 'vitest'

import { arranged } from '@/lab/arrange'
import { layoutSystem, type Drawn } from '@/lab/layout'
import { keyOf, placesOf } from '@/lab/part'

const system: Drawn = {
  inputs: ['text', 'question'],
  // listed out of the order a request reaches them
  workers: { last: '', first: '' },
  connections: [
    { source: 'text', worker: 'first', input: 'text' },
    { source: 'first', worker: 'last', input: 'found' },
    { source: 'question', worker: 'last', input: 'question' },
  ],
  takes: { first: [{ name: 'text', optional: false }], last: [{ name: 'found', optional: false }, { name: 'question', optional: false }] },
  output: 'last',
  names: { text: 'text', question: 'question', last: 'last', first: 'first' },
}
const layout = layoutSystem(system, 'Answer', {}, arranged(system, 'Answer'))

it('lists the parts in the order a request reaches them, an output after its worker', () => {
  const keys = (resting: string[]) => placesOf(layout, new Set(resting)).map(({ part }) => keyOf(part))
  expect(keys([]).slice(2)).toEqual(['worker-first', 'worker-last', 'answer-'])
  expect(keys([]).slice(0, 2).sort()).toEqual(['input-question', 'input-text'])
  expect(keys(['first']).slice(2)).toEqual(['worker-first', 'output-first', 'worker-last', 'answer-'])
})

it('gives each press its part, its name and at least 24 units', () => {
  for (const { part, box } of placesOf(layout, new Set(['first']))) {
    expect(Math.min(box.width, box.height), keyOf(part)).toBeGreaterThanOrEqual(24)
    if (part.of !== 'worker') continue
    const { at } = layout.workers.find(({ id }) => id === part.id)!
    expect(box.x).toBeLessThanOrEqual(at.x - 37)
    expect(box.y + box.height).toBe(at.y + 31)
  }
})
