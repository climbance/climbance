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
  const part = (key: string) => host.querySelector<HTMLElement>(`#part-${key}`)!
  const open = (key: string) => act(async () => part(key).click())
  return {
    host,
    editors: () => all<HTMLElement>('[data-editor]'),
    part,
    open,
    names: () => all<HTMLElement>('[id^=part-]').map((each) => each.getAttribute('aria-label')),
    panel: () => host.querySelector<HTMLElement>(`[aria-label=${LAB_WORDS.panel}]`)!,
    strip: () => host.querySelector<HTMLElement>(`section[aria-label=${LAB_WORDS.answer}]`)!,
    edit: (at: number) => act(async () => all<HTMLElement>('[data-editor]')[at].click()),
    type: async (text: string) => {
      await open('input-text')
      await act(async () => {
        const field = host.querySelector('textarea')!
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text)
        field.dispatchEvent(new Event('input', { bubbles: true }))
      })
    },
    send: () =>
      act(async () =>
        all<HTMLElement>('button').find((each) => each.textContent === LAB_WORDS.send)!.click(),
      ),
  }
}

const tags = (panel: Element) => [...panel.querySelectorAll('[data-tone]')].map((tag) => tag.textContent)
const { code, inputs, output } = LAB_WORDS.changed
const say = LAB_WORDS.part
const press = (key: string, target: Element) =>
  act(async () => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))

it.each([
  ['a single worker', SINGLE, [[code, output]]],
  ['a chain', CHAIN, [[code, output], [inputs, output]]],
  ['branches', BRANCHES, [[code, output], [], [inputs, output]]],
])('opens each worker of %s, and says what an edit to the first changed', async (_, shown, changed) => {
  const page = await render(shown)
  expect(page.editors().map((each) => each.textContent)).toEqual(Object.values(shown.workers))
  const read = async () => {
    const all = []
    for (const name of Object.keys(shown.workers)) {
      await page.open(`worker-${name}`)
      all.push(tags(page.panel()))
    }
    return all
  }
  await page.send()
  expect((await read()).flat()).toEqual([])

  await page.edit(0)
  await page.send()
  expect(await read()).toEqual(changed)
  await page.open('worker-a')
  const first = page.panel().textContent
  expect(first).toContain('code of a(hello)')
  expect(first).toContain('edited(hello)')
  expect(first).toContain('0.25 → 0.25 simulated s')
})

it('names every part and connected input on the canvas', async () => {
  const page = await render(CHAIN)
  const names = [...page.host.querySelectorAll(`[aria-label=${LAB_WORDS.system}] p`)].map((each) => each.textContent)
  expect(names).toEqual(['text', 'a', 'b', LAB_WORDS.answer, 'from_text', 'from_a'])
})

it('opens nothing at first, then the pressed part alone', async () => {
  const page = await render(CHAIN)
  const editors = () => page.editors().filter((each) => !each.closest('[hidden]')).length
  expect(page.panel().textContent).toContain(LAB_WORDS.choose)
  expect(editors()).toBe(0)
  await page.open('worker-b')
  expect(editors()).toBe(1)
  expect(page.panel().querySelector('h2')?.textContent).toBe(say.worker('b'))
  expect(page.part('worker-b').getAttribute('aria-pressed')).toBe('true')
  await page.open('input-text')
  expect(editors()).toBe(0)
  expect(page.panel().querySelector('textarea')?.value).toBe('hello')
})

it('clears the selection on a click beside the parts, or Escape on the canvas', async () => {
  const page = await render(CHAIN)
  const canvas = page.host.querySelector<HTMLElement>(`[aria-label=${LAB_WORDS.system}]`)!
  await page.open('worker-a')
  await act(async () => canvas.click())
  expect(page.panel().textContent).toContain(LAB_WORDS.choose)
  await page.open('worker-a')
  await press('Escape', page.part('worker-a'))
  expect(page.panel().textContent).toContain(LAB_WORDS.choose)
})

it('opens a value where it rests, once a request made it', async () => {
  const page = await render(CHAIN)
  expect(page.names()).toEqual([say.input('text'), say.worker('a'), say.worker('b'), say.answer()])
  await page.send()
  expect(page.names()).toContain(say.output('a'))
  await page.open('output-a')
  expect(page.panel().textContent).toContain('code of a(hello)')
  await page.open('answer-')
  expect(page.panel().textContent).toContain('code of b(code of a(hello))')
})

it('takes the focus to an opened part, and back to its press on Escape', async () => {
  const page = await render(CHAIN)
  await page.open('worker-a')
  expect(document.activeElement).toBe(page.panel().querySelector('h2'))
  await press('Escape', document.activeElement!)
  expect(document.activeElement).toBe(page.part('worker-a'))
})

it('keeps the open part and the focus through a send', async () => {
  const page = await render(SINGLE)
  await page.open('worker-a')
  await page.send()
  expect(page.panel().querySelector('h2')?.textContent).toBe(say.worker('a'))
  await act(async () => (document.activeElement as HTMLElement).blur())
  await page.send()
  expect(document.activeElement?.textContent).toBe(LAB_WORDS.send)
})

it('reads the latest answer beside the previous one with no part open', async () => {
  const page = await render(SINGLE)
  await page.send()
  expect(page.strip().textContent).not.toContain(LAB_WORDS.previous)
  await page.edit(0)
  await page.send()
  const read = page.strip().textContent
  expect(read).toContain(`${LAB_WORDS.previous}code of a(hello)`)
  expect(read).toContain(`${LAB_WORDS.latest}edited(hello)`)
})

it('marks an edit until a request runs it, then each value that differs', async () => {
  const page = await render(BRANCHES)
  const marked = () =>
    [...page.host.querySelectorAll('[data-mark]')].map(
      (each) => `${each.parentElement!.textContent} ${each.getAttribute('data-mark')}`,
    )
  // before any request, against the starter
  await page.edit(1)
  expect(marked()).toEqual(['b edited'])
  expect(page.names()).toContain(`${say.worker('b')}, ${LAB_WORDS.marks.edited}`)
  await page.send()
  expect(marked()).toEqual([])

  await page.edit(0)
  await page.type('other')
  expect(marked()).toEqual(['text edited', 'a edited'])
  await page.type('hello')
  expect(marked()).toEqual(['a edited'])
  await page.send()
  expect(marked()).toEqual(['a moved', 'c moved', `${LAB_WORDS.answer} moved`])
  await page.send()
  expect(marked()).toEqual([])

  await page.type('other')
  await page.send()
  expect(marked()).toEqual(['text moved', 'a moved', 'b moved', 'c moved', `${LAB_WORDS.answer} moved`])
  await page.open('worker-a')
  expect(tags(page.panel())).toEqual([inputs, output])
})

it('marks no result where an edit changed none, and keeps the edit of a refused request', async () => {
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const page = await render(SINGLE)
  const marks = () => [...page.host.querySelectorAll('[data-mark]')].map((each) => each.getAttribute('data-mark'))
  await page.send()
  await page.edit(0)
  api.POST.mockResolvedValueOnce({ error: { detail: 'refused' } })
  await page.send()
  expect(marks()).toEqual(['edited'])
  // the new code returns what the old one did
  api.POST.mockImplementationOnce(async (_: string, { body }: { body: LabStarter }) => ({
    data: ran({ ...body.system, workers: SINGLE.workers }, body.inputs),
  }))
  await page.send()
  expect(marks()).toEqual([])
  await page.open('worker-a')
  expect(tags(page.panel())).toEqual([code])
})

it('shows a failing worker, and the workers the request never reached', async () => {
  const page = await render(CHAIN)
  await page.send()
  await page.open('output-a')
  api.POST.mockImplementationOnce(async (_: string, { body }: { body: LabStarter }) => ({
    data: ran(body.system, body.inputs, 'a'),
  }))
  await page.send()
  expect(page.strip().textContent).toContain(LAB_WORDS.noAnswer)
  expect(page.panel().textContent).toContain('KeyError: 1')
  // the value is gone from the canvas, and its worker's press is still there
  await press('Escape', page.panel())
  expect(document.activeElement).toBe(page.part('worker-a'))
  expect(page.names()).toContain(`${say.worker('a')}, ${LAB_WORDS.failed}, ${LAB_WORDS.marks.moved}`)
  await page.open('worker-b')
  expect(page.panel().textContent).toContain(LAB_WORDS.notReached)
})

it('says why a system was refused, and keeps the traces it had', async () => {
  // as Chrome answers it
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const page = await render(SINGLE)
  await page.send()
  api.POST.mockResolvedValueOnce({ error: { detail: 'a has no connection to its input n.' } })
  await page.send()
  expect(page.host.querySelector('[role=alert]')?.textContent).toBe('a has no connection to its input n.')
  expect(page.strip().textContent).toContain('code of a(hello)')

  await page.send()
  expect(page.host.querySelector('[role=alert]')).toBeNull()
})

it('reads an input as JSON where its sample is no text', async () => {
  const page = await render(SINGLE, { text: 3 })
  await page.type('{')
  await page.open('worker-a')
  await page.send()
  expect(api.POST).not.toHaveBeenCalled()
  // the input opens, whatever was open
  expect(page.panel().textContent).toContain(LAB_WORDS.notJson)
  expect(document.activeElement).toBe(page.host.querySelector('textarea'))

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

it('marks after a reload only what no request ran', async () => {
  const marks = (page: Awaited<ReturnType<typeof render>>) =>
    [...page.host.querySelectorAll('[data-mark]')].map((each) => each.parentElement!.textContent)
  const page = await render(CHAIN)
  await page.edit(0)
  await page.send()
  await cleanup()
  const reopened = await render(CHAIN)
  expect(marks(reopened)).toEqual([])
  await reopened.edit(1)
  await cleanup()
  expect(marks(await render(CHAIN))).toEqual(['b'])
})

it('reads as a missing page to a user the lab does not answer', async () => {
  const page = await render(null)
  expect(page.editors()).toEqual([])
  expect(page.host.querySelector('h1')?.textContent).toBe(NOT_FOUND)
})
