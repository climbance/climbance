// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'

import type { LabRequest } from '@/api/client'
import { heard } from '@/lab/answered'
import { arranged } from '@/lab/arrange'
import { layoutSystem, type Drawn } from '@/lab/layout'
import { along, coveredBy, keepMovement, movementChosen, travellingAt, underWay } from '@/lab/movement'

// `join` takes the question at once and the pages from `split`
const system: Drawn = {
  inputs: ['report', 'question'],
  workers: { split: '', join: '' },
  connections: [
    { source: 'report', worker: 'split', input: 'report' },
    { source: 'split', worker: 'join', input: 'pages' },
    { source: 'question', worker: 'join', input: 'question' },
  ],
  takes: { split: [{ name: 'report', optional: false }], join: [{ name: 'pages', optional: false }, { name: 'question', optional: false }] },
  output: 'join',
  names: { report: 'report', question: 'question', split: 'split', join: 'join' },
}
const layout = layoutSystem(system, 'Answer', {}, arranged(system, 'Answer'))
const routeTo = (worker: string | null, input: string | null) =>
  layout.connections.find((each) => each.worker === worker && each.input === input)!.route

const trace = (worker: string, started: number | null, output: unknown = null) => ({ worker, started, output, calls: [] as object[] })
const request = (given: object) =>
  heard({
    state: 'running', inputs: { report: 'a report', question: 'why?' },
    traces: [trace('split', null), trace('join', null)],
    deliveries: [
      { source: 'report', worker: 'split', input: 'report', sent: 10, arrives: 11 },
      { source: 'question', worker: 'join', input: 'question', sent: 10, arrives: 11 },
    ],
    ...given,
  } as unknown as LabRequest)
// `split` returned at 11, and its pages are on their way
const later = request({
  traces: [trace('split', 11, ['one', 'two']), trace('join', null)],
  deliveries: [...request({}).deliveries, { source: 'split', worker: 'join', input: 'pages', sent: 11, arrives: 12 }],
})

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

it('draws each copy where the clock says it is', () => {
  const [report, question] = travellingAt(layout, request({}), 10.5, true)
  expect(report).toMatchObject({ source: 'report', value: 'a report', moving: true })
  expect(report.at).toEqual(along(routeTo('split', 'report'), 0.5))
  expect(question.at).toEqual(along(routeTo('join', 'question'), 0.5))
  expect(travellingAt(layout, request({}), 10, true)[0].at).toEqual(routeTo('split', 'report')[0])
})

it('keeps a copy at its input until the function starts', () => {
  const [question, pages] = travellingAt(layout, later, 11.25, true)
  expect(question).toMatchObject({ source: 'question', moving: false, at: routeTo('join', 'question').at(-1) })
  expect(pages).toMatchObject({ source: 'split', value: ['one', 'two'], moving: true })

  const started = request({ ...later, traces: [trace('split', 11, []), trace('join', 12)] })
  expect(travellingAt(layout, started, 12, true)).toEqual([])
})

it('shows a copy only where it arrives with the movement off', () => {
  expect(travellingAt(layout, later, 11.25, false).map(({ source }) => source)).toEqual(['question'])
  // the drawing still changes as the pages arrive
  expect(underWay(later, 11.25)).toBe(true)
  expect(underWay(later, 12)).toBe(false)
})

it('draws no copy once the request has ended', () => {
  for (const state of ['finished', 'failed', 'cancelled', 'interrupted'])
    expect(travellingAt(layout, request({ state }), 10.5, true)).toEqual([])
  expect(travellingAt(layout, null, 0, true)).toEqual([])
})

it('ends a copy of the answer where the answer rests', () => {
  const answered = request({
    traces: [trace('split', 11, []), trace('join', 12, 'because')],
    deliveries: [{ source: 'join', worker: null, input: null, sent: 12, arrives: 13 }],
  })
  expect(travellingAt(layout, answered, 13, true)[0]).toMatchObject({ value: 'because', at: layout.answer })
})

it('moves along a route at one speed', () => {
  const route = routeTo('join', 'question')
  const points = Array.from({ length: 41 }, (_, step) => along(route, step / 40))
  const steps = points.slice(1).map((to, index) => Math.hypot(to.x - points[index].x, to.y - points[index].y))
  expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1.05)
  expect(points.at(-1)).toEqual(route.at(-1))
})

it('names the labels under a copy', () => {
  const at = routeTo('join', 'question').at(-1)!
  const [index, ...others] = coveredBy([{ source: 'question', value: '', at, moving: false }], layout.labels)
  expect(layout.labels[index].text).toBe('question')
  expect(layout.labels[index].of).toBe('input')
  expect(others).toEqual([])
})

it.each([[true, false], [false, true]])('follows the system until the author chooses (reduced: %s)', (matches, moves) => {
  vi.stubGlobal('matchMedia', () => ({ matches }))
  expect(movementChosen()).toBe(moves)
  keepMovement(!moves)
  expect(movementChosen()).toBe(!moves)
})

it('draws on while a call waits for its reply, and rests once it is due', () => {
  const calling = { ...trace('split', 11), calls: [{ state: 'waiting', sent: 11, due: 15 }] }
  const waiting = request({ deliveries: [], traces: [calling] })
  expect(underWay(waiting, 12)).toBe(true)
  expect(underWay(waiting, 15)).toBe(false)
})
