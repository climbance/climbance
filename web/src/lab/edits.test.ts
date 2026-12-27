// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { Lab } from '@/api/client'
import { Edits, type Account, type Editable } from '@/lab/edits'

const A: Editable = { of: 'worker', id: 'a' }
const TEXT: Editable = { of: 'input', id: 'text' }

// an account two devices can reach
function held() {
  const parts = new Map([
    ['a', { text: 'code', version: 1 }],
    ['text', { text: 'hello', version: 1 }],
  ])
  const lab = (id = 'l1'): Lab => ({
    id, user_id: 'u-4f9c2a', created_at: '', scenario: 'open-lab', client_id: null, clock: 0, output: 'a', connections: [], places: { parts: {} },
    workers: [{ id: 'a', name: 'first', code: parts.get('a')!.text, version: parts.get('a')!.version }],
    inputs: [{ id: 'text', name: 'words', kind: 'text', ...parts.get('text')! }],
  })
  const save = vi.fn<Account['save']>(async (_, { id }, text, version) => {
    if (parts.get(id)!.version !== version) return null
    parts.set(id, { text, version: version + 1 })
    return version + 1
  })
  const open = (id?: string) => new Edits(lab(id), { read: async () => lab(id), save })
  return { parts, save, open }
}
const shown = (edits: Edits, name = 'worker-a') => edits.parts.get(name)!

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})
afterEach(() => vi.useRealTimers())

it('saves once the typing pauses, not at each key', async () => {
  const { save, open } = held()
  const edits = open()
  for (const text of ['c', 'co', 'cod']) {
    edits.edit(A, text)
    await vi.advanceTimersByTimeAsync(500)
  }
  expect(save).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(500)
  expect(save.mock.calls).toEqual([['l1', A, 'cod', 1]])
  expect(edits.status(shown(edits))).toBe('saved')
  expect(localStorage.length).toBe(0)
})

it('saves what was typed while a save ran', async () => {
  const { parts, save, open } = held()
  const edits = open()
  edits.edit(A, 'first')
  const saving = edits.flush()
  edits.edit(A, 'second')
  await saving
  expect(save.mock.calls.map(([, , text, version]) => [text, version])).toEqual([['first', 1], ['second', 2]])
  expect(parts.get('a')).toEqual({ text: 'second', version: 3 })
})

it('keeps an edit through a lost connection and a closed tab', async () => {
  const { parts, save, open } = held()
  const edits = open()
  save.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  edits.edit(A, 'mine')
  await edits.flush()
  expect(edits.status(shown(edits))).toBe('unsaved')

  const later = open()
  expect(shown(later).text).toBe('mine')
  // another lab opened on this browser sees none of it
  expect(shown(open('l2')).text).toBe('code')
  const stop = later.start()
  await vi.advanceTimersByTimeAsync(0)
  expect(parts.get('a')!.text).toBe('mine')
  stop()
})

it('tries again on its own after a failure', async () => {
  const { parts, save, open } = held()
  const edits = open()
  save.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  edits.edit(A, 'mine')
  await edits.flush()
  await vi.advanceTimersByTimeAsync(10_000)
  expect(parts.get('a')!.text).toBe('mine')
  expect(edits.failed).toBeNull()
})

it('asks about a part both devices edited, also after a reload', async () => {
  const { parts, open } = held()
  const edits = open()
  parts.set('a', { text: 'theirs', version: 2 })
  edits.edit(A, 'mine')
  await edits.flush()
  expect(shown(edits)).toMatchObject({ text: 'mine', conflict: { text: 'theirs' } })

  const later = open()
  expect(shown(later)).toMatchObject({ text: 'mine', conflict: { text: 'theirs' } })
  await later.flush()
  expect(parts.get('a')!.text).toBe('theirs')
  later.choose(A, true)
  await later.flush()
  expect(parts.get('a')).toEqual({ text: 'mine', version: 3 })
})

it('takes another device’s edit of a part left alone here', async () => {
  const { parts, open } = held()
  const edits = open()
  parts.set('a', { text: 'theirs', version: 2 })
  edits.edit(TEXT, 'mine')
  await edits.refresh()
  expect(shown(edits)).toMatchObject({ text: 'theirs', replaced: 1 })
  expect(edits.conflicts()).toEqual([])
  expect(parts.get('text')!.text).toBe('mine')
  expect(edits.versions()).toEqual({ workers: { a: 2 }, inputs: { text: 2 } })
})

it('stops at a refusal that names no newer version', async () => {
  const { save, open } = held()
  const edits = open()
  save.mockResolvedValue(null)
  edits.edit(A, 'mine')
  await edits.flush()
  expect(save).toHaveBeenCalledTimes(1)
  expect(edits.failed).toContain('Reload')
})
