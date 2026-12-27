import { expect, it } from 'vitest'

import type { LabSystem } from '@/api/client'
import { arranged } from '@/lab/arrange'
import { GRID, layoutSystem, type Box, type Layout } from '@/lab/layout'
import type { Tier } from '@/lab/tiers'

// each link reads `source worker input`
function system(inputs: string[], workers: string[], links: string[], output: string): LabSystem {
  return {
    inputs,
    workers: Object.fromEntries(workers.map((name) => [name, ''])),
    connections: links.map((link) => {
      const [source, worker, input] = link.split(' ')
      return { source, worker, input }
    }),
    output,
    names: Object.fromEntries([...inputs, ...workers].map((id) => [id, id])),
  }
}

// as a new lab is drawn
const placed = (shown: LabSystem, answer: string, tiers: Record<string, Tier[]> = {}) =>
  layoutSystem(shown, answer, tiers, arranged(shown, answer, tiers))

const LONG = 'a_name_far_longer_than_the_room_the_diagram_keeps_for_one'
const SYSTEMS: Record<string, LabSystem> = {
  'a single worker': system(['text'], ['count'], ['text count text'], 'count'),
  'the starter': system(
    ['report', 'question'],
    ['splitter', 'ranker'],
    ['report splitter report', 'splitter ranker passages', 'question ranker question'],
    'ranker',
  ),
  'five workers that branch': system(
    ['report', 'question'],
    ['split', 'clean', 'rank', 'count', 'reply'],
    [
      'report split report', 'split clean parts', 'split rank passages', 'question rank question',
      'split count parts', 'clean reply parts', 'rank reply best', 'count reply total', 'question reply question',
    ],
    'reply',
  ),
  'a connection skipping three columns': system(
    ['text'],
    ['a', 'b', 'c', 'd'],
    ['text a text', 'a b x', 'b c x', 'c d x', 'text d text'],
    'd',
  ),
  'an output other workers receive': system(
    ['text'],
    ['a', 'b', 'c'],
    ['text a text', 'a b x', 'b c x'],
    'a',
  ),
  'a worker with eight inputs': system(
    Array.from({ length: 8 }, (_, i) => `input${i}`),
    ['all', 'alone'],
    Array.from({ length: 8 }, (_, i) => `input${i} all input${i}`),
    'all',
  ),
  'names past their room': system([LONG], [`${LONG}_1`, `${LONG}_2`], [`${LONG} ${LONG}_1 ${LONG}`, `${LONG}_1 ${LONG}_2 ${LONG}`], `${LONG}_2`),
}

const round = ({ x, y }: { x: number; y: number }, half: number, tall = half): Box => ({
  x: x - half, y: y - tall, width: half * 2, height: tall * 2,
})
const meet = (one: Box, other: Box) =>
  one.x < other.x + other.width - 0.01 && other.x < one.x + one.width - 0.01 &&
  one.y < other.y + other.height - 0.01 && other.y < one.y + one.height - 0.01

// everything drawn but the connections. `of` names the part a value rests at
function boxes(layout: Layout) {
  return [
    ...layout.inputs.map(({ id, at }) => ({ name: `input ${id}`, box: round(at, 9), of: null })),
    ...layout.workers.map(({ id, at }) => ({ name: `worker ${id}`, box: round(at, 37, 31), of: null })),
    ...layout.workers.flatMap(({ id, models }) =>
      models.map(({ tier, at, radius }) => ({ name: `${tier} model of ${id}`, box: round(at, radius), of: null })),
    ),
    ...layout.workers.flatMap(({ id, output }) =>
      output ? [{ name: `output of ${id}`, box: round(output, 9), of: id }] : [],
    ),
    { name: 'the answer', box: round(layout.answer, 9), of: null },
    ...layout.labels.map((label) => ({ name: `label ${label.text}`, box: label as Box, of: null })),
  ]
}

// each system as it is, with a model under every function, and with two
const each = Object.entries(SYSTEMS).flatMap(([name, shown]) =>
  ([[], ['small'], ['small', 'large']] as Tier[][]).map((tiers): [string, LabSystem, Record<string, Tier[]>] => [
    [name, ...tiers].join(', '),
    shown,
    Object.fromEntries(Object.keys(shown.workers).map((worker) => [worker, tiers])),
  ]),
)

it.each(each)('draws %s with no part or name over another', (_, shown, tiers) => {
  const drawn = boxes(placed(shown, 'Answer', tiers))
  const over = drawn.flatMap((one, index) =>
    drawn.slice(index + 1).filter((other) => meet(one.box, other.box)).map((other) => [one.name, other.name]),
  )
  expect(over).toEqual([])
})

it.each(each)('draws %s with no connection through a part or a name', (_, shown, tiers) => {
  const layout = placed(shown, 'Answer', tiers)
  const through = layout.connections.flatMap(({ source, route }) =>
    route.slice(1).flatMap((point, index) => {
      const before = route[index]
      const stretch = {
        x: before.x, y: Math.min(before.y, point.y) - 0.1,
        width: point.x - before.x, height: Math.abs(before.y - point.y) + 0.2,
      }
      // a worker's own value rests on the start of its connection
      return boxes(layout).filter(({ box, of }) => of !== source && meet(stretch, box)).map(({ name }) => [source, name])
    }),
  )
  expect(through).toEqual([])
})

it.each(each)('draws %s from left to right, the answer last, inside its size', (_, shown, tiers) => {
  const layout = placed(shown, 'Answer', tiers)
  const x = new Map([...layout.inputs, ...layout.workers].map(({ id, at }) => [id, at.x]))
  for (const { source, worker } of shown.connections) expect(x.get(source)).toBeLessThan(x.get(worker)!)
  expect(Math.max(...x.values())).toBeLessThan(layout.answer.x)
  for (const { box } of boxes(layout)) {
    expect(box.x).toBeGreaterThanOrEqual(layout.x)
    expect(box.y).toBeGreaterThanOrEqual(layout.y)
    expect(box.x + box.width).toBeLessThanOrEqual(layout.x + layout.width)
    expect(box.y + box.height).toBeLessThanOrEqual(layout.y + layout.height)
  }
  expect(layout.connections).toHaveLength(shown.connections.length + 1)
})

it('draws a chain of workers level', () => {
  const { workers, answer } = placed(SYSTEMS['a single worker'], 'Answer')
  expect(answer.y).toBeCloseTo(workers[0].at.y)
  const starter = placed(SYSTEMS['the starter'], 'Answer')
  expect(starter.workers[0].at.y).toBeCloseTo(starter.inputs[0].at.y)
})

it('rests the output once, at the answer', () => {
  const { workers } = placed(SYSTEMS['the starter'], 'Answer')
  expect(workers.map(({ output }) => output === null)).toEqual([false, true])
})

it('hangs the models under their function, the larger for the large one', () => {
  const { workers } = placed(SYSTEMS['the starter'], 'Answer', { splitter: ['small', 'large'] })
  const [{ at, models }, ranker] = workers
  expect(ranker.models).toEqual([])
  expect(models.map(({ tier }) => tier)).toEqual(['small', 'large'])
  expect(models[1].radius).toBeGreaterThan(models[0].radius)
  for (const model of models) expect(model.at.y - model.radius).toBeGreaterThan(at.y + 31)
})

it('draws each part at its place, and moves nothing when a function gains a model', () => {
  const shown = SYSTEMS['the starter']
  const { parts, answer } = arranged(shown, 'Answer')
  const places = { parts: { ...parts, splitter: { x: -7, y: 20 } }, answer }
  const before = layoutSystem(shown, 'Answer', {}, places)
  const after = layoutSystem(shown, 'Answer', { ranker: ['large'] }, places)
  expect(before.workers[0].at).toEqual({ x: -7 * GRID, y: 20 * GRID })
  const stands = ({ inputs, workers, answer }: Layout) => [...inputs, ...workers].map(({ at }) => at).concat(answer)
  expect(stands(after)).toEqual(stands(before))
})

// a learner can put a part anywhere, also left of what it receives from
it('joins the ends of every connection however the parts stand', () => {
  for (const shown of Object.values(SYSTEMS)) {
    const ids = [...shown.inputs, ...Object.keys(shown.workers)]
    const places = {
      parts: Object.fromEntries(ids.map((id, index) => [id, { x: ((index * 7) % 11) * 4 - 20, y: ((index * 5) % 7) * 3 }])),
      answer: { x: -30, y: 2 },
    }
    const { connections, workers, answer } = layoutSystem(shown, 'Answer', {}, places)
    expect(connections).toHaveLength(shown.connections.length + 1)
    for (const { worker, route } of connections) {
      expect(route.length % 2).toBe(0)
      const ends = worker === null ? [{ x: answer.x - 14, y: answer.y }] : workers.find(({ id }) => id === worker)!.ports
      expect(ends).toContainEqual(route.at(-1))
      // level, but for the curves
      for (let index = 0; index < route.length; index += 2) expect(route[index].y).toBe(route[index + 1].y)
    }
  }
})
