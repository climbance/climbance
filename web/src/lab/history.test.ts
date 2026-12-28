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

it('keeps a change whose undo was refused, and drops one overtaken by another', async () => {
  const history = new History()
  let answer: (done: boolean) => void = () => {}
  const step = () => new Promise<boolean>((resolve) => (answer = resolve))
  const says = async (done: boolean) => {
    answer(done)
    await Promise.resolve()
    return history.snapshot()
  }
  history.did({ name: 'rename', undo: step, redo: step })
  history.undo()
  expect(await says(false)).toEqual({ undo: 'rename', redo: null })
  history.undo()
  expect(await says(true)).toEqual({ undo: null, redo: 'rename' })
  history.redo()
  expect(await says(true)).toEqual({ undo: 'rename', redo: null })
  history.undo()
  history.did({ name: 'move', undo: () => {}, redo: () => {} })
  expect(await says(true)).toEqual({ undo: 'move', redo: null })
})

it('keeps the latest hundred changes', () => {
  const { history, set, value } = counting()
  for (let to = 1; to <= 101; to++) set(to)
  for (let press = 0; press < 200; press++) history.undo()
  expect(value()).toBe(1)
})

it('drops a change whose step can never be taken, and reaches the one before', () => {
  const { history, set, value } = counting()
  set(1)
  history.did({ name: 'gone', undo: () => false, redo: () => false })
  history.undo()
  expect([value(), history.snapshot()]).toEqual([1, { undo: 'to 1', redo: null }])
  history.undo()
  expect(value()).toBe(0)
})

it('asks before a step that would end a check, and takes it on a yes', () => {
  const history = new History()
  const undone: string[] = []
  const change = (name: string, ends: boolean) => ({ name, ends, undo: () => void undone.push(name), redo: () => {} })
  let go = () => {}
  history.guard((step) => void (go = step))
  history.did(change('connect', true))
  history.did(change('move', false))
  history.undo()
  history.undo()
  expect(undone).toEqual(['move'])
  go()
  expect(undone).toEqual(['move', 'connect'])
})
