// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { Lab } from '@/api/client'
import { Edits, type Account, type Editable, type Applied } from '@/lab/edits'

const A: Editable = { of: 'worker', id: 'a' }
const TEXT: Editable = { of: 'input', id: 'text' }

// an account two devices can reach
function held() {
  const parts = new Map([
    ['a', { text: 'code', version: 1 }],
    ['text', { text: 'hello', version: 1 }],
  ])
  // each code applied, in the order of its revisions
  const codes = ['code']
  let code: Applied = { text: 'code', revision: 1, inputs: [] }
  const lab = (id = 'l1'): Lab => ({
    id, user_id: 'u-4f9c2a', created_at: '', scenario: 'open-lab', client_id: null, clock: 0, output: 'a', connections: [], places: { parts: {} },
    workers: [{ id: 'a', name: 'first', code: code.text, worker_revision: code.revision, inputs: code.inputs, draft: parts.get('a')!.text, draft_version: parts.get('a')!.version }],
    inputs: [{ id: 'text', name: 'words', kind: 'text', ...parts.get('text')! }],
  })
  const save = vi.fn<Account['save']>(async (_, { id }, text, version) => {
    if (parts.get(id)!.version !== version) return null
    parts.set(id, { text, version: version + 1 })
    return version + 1
  })
  const apply = vi.fn<Account['apply']>(async (_, { id }, version, revision) => {
    const { text, version: now } = parts.get(id)!
    if (now !== version || code.revision !== revision) return null
    if (text === 'broken') return { refused: 'line 1' }
    if (!codes.includes(text)) codes.push(text)
    if (text !== code.text) code = { text, revision: codes.indexOf(text) + 1, inputs: [{ name: text, optional: false }] }
    return code
  })
  const read = vi.fn<Account['read']>(async (id) => lab(id))
  const open = (id?: string) => new Edits(lab(id), { read, save, apply })
  return { parts, read, save, apply, open }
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
  expect(edits.versions()).toEqual({ workers: { a: 1 }, inputs: { text: 2 } })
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

it('applies the saved draft, and the text a request runs stays until then', async () => {
  const { save, apply, open } = held()
  const edits = open()
  edits.edit(A, 'mine')
  await edits.flush()
  expect(shown(edits)).toMatchObject({ text: 'mine', applied: { text: 'code', revision: 1 } })
  expect(await edits.apply(A)).toEqual({ ended: 'applied' })
  // with the inputs of the code it applied
  expect(shown(edits).applied).toEqual({ text: 'mine', revision: 2, inputs: [{ name: 'mine', optional: false }] })
  expect(edits.versions().workers).toEqual({ a: 2 })
  // nothing is left to apply
  await edits.apply(A)
  expect([save, apply].map((each) => each.mock.calls.length)).toEqual([1, 1])
})

it('applies what was typed during an apply with the next one', async () => {
  const { apply, open } = held()
  const edits = open()
  edits.edit(A, 'first')
  const first = edits.apply(A)
  await edits.flush()
  edits.edit(A, 'second')
  await Promise.all([first, edits.apply(A)])
  expect(apply.mock.calls.map(([, , version]) => version)).toEqual([2, 3])
  expect(shown(edits).applied).toMatchObject({ text: 'second', revision: 3 })
})

it('keeps code applied during a read that lacks it, also where its revision is an earlier one', async () => {
  const { read, open } = held()
  const edits = open()
  const typed = async (text: string) => {
    edits.edit(A, text)
    await edits.apply(A)
  }
  await typed('second')
  // the lab as it is now, answered late
  const late = await read('l1')
  let answer!: (lab: Lab) => void
  read.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  const reading = edits.refresh()
  await typed('code')
  answer(late)
  await reading
  expect(shown(edits).applied).toMatchObject({ text: 'code', revision: 1 })
  // a later read is newer than the apply
  read.mockResolvedValueOnce(late)
  await edits.refresh()
  expect(shown(edits).applied).toMatchObject({ text: 'second', revision: 2 })
})

it('keeps the draft where an apply is refused or fails', async () => {
  const { parts, save, apply, open } = held()
  const edits = open()
  edits.edit(A, 'broken')
  expect(await edits.apply(A)).toEqual({ ended: 'refused', why: 'line 1', text: 'broken' })
  edits.edit(A, 'mended')
  apply.mockRejectedValueOnce(new Error('The lab is busy.'))
  expect(await edits.apply(A)).toEqual({ ended: 'failed', why: 'The lab is busy.' })
  expect(shown(edits)).toMatchObject({ text: 'mended', applied: { text: 'code' } })
  // a draft that is not saved is not applied
  edits.edit(A, 'offline')
  save.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  expect(await edits.apply(A)).toMatchObject({ ended: 'failed' })
  expect(apply).toHaveBeenCalledTimes(2)
  // another device's draft is shown before it is applied
  await edits.flush()
  parts.set('a', { text: 'theirs', version: 9 })
  expect(await edits.apply(A)).toEqual({ ended: 'moved' })
  expect(shown(edits).text).toBe('theirs')
})
