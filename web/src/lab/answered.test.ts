import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { LabRequest, ModelCall, Trace } from '@/api/client'
import { answeringOf, clockOf, heard, litAt, newer, restingOf, usageOf, waitOf } from '@/lab/answered'

const request = (given: Partial<LabRequest>) =>
  heard({ traces: [] as Trace[], id: 'r1', created_at: '2026-12-24T10:00:00Z', state: 'running', clock: 4, clock_until: 5, ...given } as LabRequest)

let now = 1000
beforeEach(() => void vi.spyOn(performance, 'now').mockImplementation(() => now))
afterEach(() => void vi.restoreAllMocks())

it('counts the time up to the moment the engine gave, and no further', () => {
  const running = request({})
  expect(clockOf(running)).toBe(4)
  now += 400
  expect(clockOf(running)).toBeCloseTo(4.4)
  now += 60_000
  expect(clockOf(running)).toBe(5)
  expect(clockOf(request({ state: 'finished' }))).toBe(4)
})

it('lights a function at work, and fades it once it has returned', () => {
  const running = request({})
  const trace = (given: Partial<Trace>) => given as Trace
  expect(litAt(4, running, trace({ state: 'receiving', ended: null }))).toBe(0)
  expect(litAt(4, running, trace({ state: 'working', ended: null }))).toBe(1)
  const done = trace({ state: 'finished', ended: 4 })
  expect(litAt(4, running, done)).toBe(1)
  expect(litAt(4.3, running, done)).toBeCloseTo(0.5)
  expect(litAt(5, running, done)).toBe(0)
  // an ended request leaves nothing lit
  expect(litAt(4, request({ state: 'finished' }), done)).toBe(0)
})

it('keeps the later of two reads of one request', () => {
  const [early, late, done] = [request({}), request({ clock: 4.5 }), request({ state: 'finished' })]
  expect(newer(early, late)).toBe(late)
  expect(newer(late, early)).toBe(late)
  expect(newer(late, done)).toBe(done)
  expect(newer(done, late)).toBe(done)
})

const calling = (...calls: Partial<ModelCall>[]) => ({
  traces: [{ calls: calls.map((call) => ({ tier: 'small', state: 'answered', input_tokens: null, output_tokens: null, ...call })) } as Trace],
})

it('takes the tokens an ended request reports late', () => {
  const ended = (call: Partial<ModelCall>) => request({ state: 'cancelled', ...calling({ state: 'unanswered', ...call }) })
  const [before, after] = [ended({}), ended({ input_tokens: 7, output_tokens: 9 })]
  expect(newer(before, after)).toBe(after)
  expect(newer(after, before)).toBe(after)
})

it('sums the tokens by tier, and says where a call reported none', () => {
  const used = { input_tokens: 7, output_tokens: 9 }
  expect(usageOf(request({}))).toEqual([])
  expect(usageOf(request(calling(used, used, { state: 'failed' }, { ...used, tier: 'large' }, { state: 'waiting' })))).toEqual([
    { tier: 'small', tokens: { input: 14, output: 18 }, whole: false },
    { tier: 'large', tokens: { input: 7, output: 9 }, whole: true },
  ])
  expect(usageOf(request(calling({ state: 'failed' })))).toEqual([{ tier: 'small', tokens: null, whole: false }])
})

it('tells how much of a call\'s wait has passed, and stays full while the reply is late', () => {
  const [trace] = calling({ state: 'waiting', sent: 4, due: 8 }).traces
  const at = (clock: number, given: Partial<Trace> = {}, state: LabRequest['state'] = 'running') =>
    waitOf(clock, request({ state }), { ...trace, state: 'working', ...given })
  expect(at(6)).toEqual({ tier: 'small', share: 0.5 })
  expect(at(9)).toEqual({ tier: 'small', share: 1 })
  expect(at(3)).toBeNull()
  expect(at(6, { calls: [] })).toBeNull()
  // a cancelled request leaves nothing waiting
  expect(at(6, {}, 'cancelled')).toBeNull()
})

it('rests the answer at its place alone, until another function is connected there', () => {
  const traces = ['a', 'b'].map((worker) => ({ worker, state: 'finished', error: null, output: worker }) as Trace)
  const answered = request({ state: 'finished', traces, system: { output: 'b' } as LabRequest['system'] })
  expect([...restingOf(answered, 'b')]).toEqual(['a'])
  expect([...restingOf(answered, 'a')]).toEqual(['a', 'b'])
  expect(answeringOf(answered)?.worker).toBe('b')
  expect(answeringOf(request({ traces, system: answered.system }))).toBeNull()
  expect(answeringOf(request({ state: 'finished', traces: [], system: answered.system }))).toBeNull()
})
