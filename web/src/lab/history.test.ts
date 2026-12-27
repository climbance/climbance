import { expect, it, vi } from 'vitest'

import { History } from '@/lab/history'

// a number the changes set
function counting() {
  const history = new History()
  let value = 0
  const set = (to: number, run?: string) => {
    const from = value
    value = to
    history.did({ name: `to ${to}`, undo: () => void (value = from), redo: () => void (value = to) }, run)
  }
  return { history, set, value: () => value }
}

it('takes back the latest change, and does it again until another is made', () => {
  const { history, set, value } = counting()
  set(1)
  set(2)
  history.undo()
  expect([value(), history.snapshot()]).toEqual([1, { undo: 'to 1', redo: 'to 2' }])
  history.redo()
  expect(value()).toBe(2)
  history.undo()
  set(5)
  history.redo()
  expect([value(), history.snapshot()]).toEqual([5, { undo: 'to 5', redo: null }])
})

it('takes back a run as one, until a pause, another run or an undo', () => {
  vi.useFakeTimers()
  try {
    const { history, set, value } = counting()
    set(1, 'a')
    set(2, 'a')
    set(3, 'b')
    set(4, 'b')
    vi.advanceTimersByTime(1000)
    set(5, 'b')
    const seen = [1, 2, 3].map(() => (history.undo(), value()))
    expect(seen).toEqual([4, 2, 0])
    history.redo()
    expect(value()).toBe(2)
    set(6, 'a')
    history.undo()
    expect(value()).toBe(2)
  } finally {
    vi.useRealTimers()
  }
})

it('keeps the latest hundred changes', () => {
  const { history, set, value } = counting()
  for (let to = 1; to <= 101; to++) set(to)
  for (let press = 0; press < 200; press++) history.undo()
  expect(value()).toBe(1)
})
