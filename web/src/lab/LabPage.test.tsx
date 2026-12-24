// @vitest-environment happy-dom
import { LAB_WORDS, NOT_FOUND } from '@climb/core'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { LabStarter, LabSystem, SystemRun } from '@/api/client'
import { LabPage } from '@/lab/LabPage'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))
vi.mock('@/components/AccountMenu', () => ({ AccountMenu: () => null }))
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => null }))
// a press types into the editor, and the text it opened with reads back
vi.mock('@/components/CodeEditor', () => ({
  CodeEditor: ({ initial, onChange }: { initial: () => string; onChange: (code: string) => void }) => (
    <button data-editor onClick={() => onChange('edited')}>
      {initial()}
    </button>
  ),
}))

const system = (workers: string[], links: [string, string][], output: string): LabSystem => ({
  inputs: ['text'],
  workers: Object.fromEntries(workers.map((name) => [name, `code of ${name}`])),
  connections: links.map(([source, worker]) => ({ source, worker, input: `from_${source}` })),
  output,
})
const SINGLE = system(['a'], [['text', 'a']], 'a')
const CHAIN = system(['a', 'b'], [['text', 'a'], ['a', 'b']], 'b')
const BRANCHES = system(
  ['a', 'b', 'c'],
  [['text', 'a'], ['text', 'b'], ['a', 'c'], ['b', 'c']],
  'c',
)

// each worker returns its own code and what it received, so an edit shows
// downstream. `failing` names a worker that fails, ending the request
function ran(asked: LabSystem, inputs: Record<string, unknown>, failing?: string): SystemRun {
  const values: Record<string, unknown> = { ...inputs }
  const traces: SystemRun['traces'] = []
  for (const worker of Object.keys(asked.workers)) {
    const given = Object.fromEntries(
      asked.connections.filter((each) => each.worker === worker).map((each) => [each.input, values[each.source]]),
    )
    const failed = worker === failing
    values[worker] = `${asked.workers[worker]}(${Object.values(given).join()})`
    traces.push({
      worker, revision: 'r', inputs: given as never, output: failed ? null : (values[worker] as string),
      error: failed ? 'KeyError: 1' : null, simulated_seconds: 0.25,
    })
    if (failed) return { revision: 'r', output: null, error: 'KeyError: 1', traces }
  }
  return { revision: 'r', output: values[asked.output] as string, error: null, traces }
}

let cleanup = async () => {}
beforeEach(() => {
  sessionStorage.clear()
  api.POST.mockReset()
  api.POST.mockImplementation(async (_: string, { body }: { body: LabStarter }) => ({
    data: ran(body.system, body.inputs),
  }))
})
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function render(shown: LabSystem | null, inputs: LabStarter['inputs'] = { text: 'hello' }) {
  api.GET.mockImplementation(async (path: string) => {
    if (path === '/api/me') return { data: { features: shown ? ['lab'] : [] } }
    return shown ? { data: { system: shown, inputs } } : { error: { detail: 'Not Found' } }
  })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<MemoryRouter><LabPage /></MemoryRouter>))
  cleanup = async () => {
    await act(async () => root.unmount())
    host.remove()
    cleanup = async () => {}
  }
  const all = <T extends Element>(css: string) => [...host.querySelectorAll<T>(css)]
  return {
    host,
    editors: () => all<HTMLElement>('[data-editor]'),
    operations: () => all<HTMLElement>('li[aria-label]'),
    edit: (at: number) => act(async () => all<HTMLElement>('[data-editor]')[at].click()),
    type: (text: string) =>
      act(async () => {
        const field = host.querySelector('textarea')!
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text)
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }),
    send: () =>
      act(async () =>
        all<HTMLElement>('button').find((each) => each.textContent === LAB_WORDS.send)!.click(),
      ),
  }
}

const tags = (operation: Element) => [...operation.querySelectorAll('[data-tone]')].map((tag) => tag.textContent)
const { code, inputs, output } = LAB_WORDS.changed

it.each([
  ['a single worker', SINGLE, [[code, output]]],
  ['a chain', CHAIN, [[code, output], [inputs, output]]],
  ['branches', BRANCHES, [[code, output], [], [inputs, output]]],
])('shows %s, and what an edit to its first worker changed', async (_, shown, changed) => {
  const page = await render(shown)
  expect(page.editors().map((each) => each.textContent)).toEqual(Object.values(shown.workers))

  await page.send()
  expect(page.operations().map((each) => each.getAttribute('aria-label'))).toEqual(Object.keys(shown.workers))
  expect(page.operations().flatMap(tags)).toEqual([])

  await page.edit(0)
  await page.send()
  expect(page.operations().map(tags)).toEqual(changed)
  const first = page.operations()[0].textContent
  expect(first).toContain('code of a(hello)')
  expect(first).toContain('edited(hello)')
  expect(first).toContain('0.25 → 0.25 simulated s')
})

it('names every part and connected input on the canvas', async () => {
  const page = await render(CHAIN)
  const names = [...page.host.querySelectorAll(`[aria-label=${LAB_WORDS.system}] p`)].map((each) => each.textContent)
  expect(names).toEqual(['text', 'a', 'b', LAB_WORDS.answer, 'from_text', 'from_a'])
})

it('opens the request on a send, with the focus on its press', async () => {
  const page = await render(SINGLE)
  const request = page.host.querySelector<HTMLElement>('#panel-request')!
  expect(request.hidden).toBe(true)
  await page.send()
  expect(request.hidden).toBe(false)
  expect(document.activeElement?.textContent).toBe(LAB_WORDS.send)
})

it('marks a changed input, so another question does not read as an edit', async () => {
  const page = await render(SINGLE)
  await page.send()
  await page.type('other')
  await page.send()
  expect(tags(page.operations()[0])).toEqual([inputs, output])
})

it('shows a failing worker, and the workers the request never reached', async () => {
  const page = await render(CHAIN)
  await page.send()
  api.POST.mockImplementationOnce(async (_: string, { body }: { body: LabStarter }) => ({
    data: ran(body.system, body.inputs, 'a'),
  }))
  await page.send()
  expect(page.host.textContent).toContain(LAB_WORDS.noAnswer)
  const [failed, unreached] = page.operations().map((each) => each.textContent)
  expect(failed).toContain('KeyError: 1')
  expect(unreached).toContain(LAB_WORDS.notReached)
})

it('says why a system was refused, and keeps the traces it had', async () => {
  // as Chrome answers it
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const page = await render(SINGLE)
  await page.send()
  api.POST.mockResolvedValueOnce({ error: { detail: 'a has no connection to its input n.' } })
  await page.send()
  expect(page.host.querySelector('[role=alert]')?.textContent).toBe('a has no connection to its input n.')
  expect(page.operations()).toHaveLength(1)

  await page.send()
  expect(page.host.querySelector('[role=alert]')).toBeNull()
})

it('reads an input as JSON where its sample is no text', async () => {
  const page = await render(SINGLE, { text: 3 })
  await page.type('{')
  await page.send()
  expect(api.POST).not.toHaveBeenCalled()
  expect(page.host.textContent).toContain(LAB_WORDS.notJson)

  await page.type('[1]')
  await page.send()
  expect(api.POST.mock.calls[0][1].body.inputs).toEqual({ text: [1] })
})

it('reopens on the draft, and drops the draft of another system', async () => {
  const page = await render(CHAIN)
  await page.edit(1)
  await cleanup()
  const reopened = await render(CHAIN)
  expect(reopened.editors().map((each) => each.textContent)).toEqual(['code of a', 'edited'])
  await cleanup()
  expect((await render(SINGLE)).editors()[0].textContent).toBe('code of a')
})

it('reads as a missing page to a user the lab does not answer', async () => {
  const page = await render(null)
  expect(page.editors()).toEqual([])
  expect(page.host.querySelector('h1')?.textContent).toBe(NOT_FOUND)
})
