import { LAB_WORDS } from '@climb/core'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { Lab } from '@/api/client'
import { reversed, Wires, type SourceChange } from '@/lab/wires'

const api = vi.hoisted(() => ({ PUT: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))

const LINE = { source: 'text', worker: 'a', input: 'x' }
const lab = (connections = [LINE], output: string | null = 'a') => ({ id: 'l1', connections, output }) as unknown as Lab
const ADD: SourceChange[] = [{ worker: 'b', input: 'y', old: null, new: 'a' }]
const MOVE: SourceChange[] = [
  { worker: 'a', input: 'x', old: 'text', new: null },
  { worker: 'b', input: 'y', old: null, new: 'text' },
]
const saved = (connections: unknown[], output: string | null = 'a') => ({ data: { connections, output }, response: { status: 200 } })
const status = (status: number) => ({ error: { detail: 'why' }, response: { status } })

beforeEach(() => {
  vi.useFakeTimers()
  api.PUT.mockReset()
})
afterEach(() => void vi.useRealTimers())

it('shows a change at once, and sends each input with its old and new source', async () => {
  const wires = new Wires(lab())
  api.PUT.mockResolvedValue(saved([{ source: 'text', worker: 'b', input: 'y' }]))
  const done = wires.change(MOVE)
  expect(wires.snapshot().connections).toEqual([{ source: 'text', worker: 'b', input: 'y' }])
  expect(await done).toBeNull()
  expect(api.PUT.mock.calls[0][1].body).toEqual({ inputs: MOVE })
  api.PUT.mockResolvedValue(saved([], null))
  await wires.change([{ worker: null, input: null, old: 'a', new: null }])
  expect(api.PUT.mock.calls[1][1].body).toEqual({ inputs: [], answer: { old: 'a', new: null } })
  expect(wires.snapshot().output).toBeNull()
})

it('keeps a change through a failure and a reread, and tries it again', async () => {
  const wires = new Wires(lab())
  const stop = wires.start()
  api.PUT.mockRejectedValueOnce(new TypeError()).mockResolvedValueOnce(status(503))
  const done = wires.change(ADD)
  await vi.advanceTimersByTimeAsync(0)
  wires.rereading()(lab())
  expect(wires.snapshot().connections).toHaveLength(2)
  // a send asks for the change to be saved first
  expect(await wires.settled()).toBe('why')
  api.PUT.mockResolvedValue(saved([LINE, { source: 'a', worker: 'b', input: 'y' }]))
  await vi.advanceTimersByTimeAsync(10_000)
  expect(await done).toBeNull()
  expect(api.PUT).toHaveBeenCalledTimes(3)
  expect(await wires.settled()).toBeNull()
  stop()
})

it('takes a refused change back and says why', async () => {
  const wires = new Wires(lab())
  api.PUT.mockResolvedValueOnce(status(409)).mockResolvedValueOnce(status(422))
  const [moved, loop] = [wires.change(ADD), wires.change(ADD)]
  expect(await wires.settled()).toBe(LAB_WORDS.rewired)
  expect(await Promise.all([moved, loop])).toEqual([LAB_WORDS.rewired, 'why'])
  expect(wires.snapshot().connections).toEqual([LINE])
})

it('ignores a read that a save overtook', async () => {
  const wires = new Wires(lab())
  const hear = wires.rereading()
  api.PUT.mockResolvedValue(saved([]))
  await wires.change([{ worker: 'a', input: 'x', old: 'text', new: null }])
  hear(lab())
  expect(wires.snapshot().connections).toEqual([])
})

it('fits a reversed change only while the inputs hold what it made', () => {
  const wires = new Wires(lab())
  expect(wires.fits(MOVE)).toBe(true)
  expect(wires.fits(reversed(MOVE))).toBe(false)
})
