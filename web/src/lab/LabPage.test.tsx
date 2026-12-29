// @vitest-environment happy-dom
import { LAB_START, LAB_WORDS, NOT_FOUND } from '@climb/core'
import { act, type Ref } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { Lab, LabCheck, LabRequest, LabSystem, ModelCall } from '@/api/client'
import { arranged } from '@/lab/arrange'
import { goalFolded } from '@/lab/folded'
import { LabPage } from '@/lab/LabPage'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))
vi.mock('@/components/AccountMenu', () => ({ AccountMenu: () => null }))
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => null }))
// a press types into the editor, and the text it holds reads back
vi.mock('@/components/CodeEditor', async () => {
  const { useImperativeHandle, useRef, useState } = await import('react')
  return {
    CodeEditor: ({ initial, onChange, onSubmit, handle }: { initial: () => string; onChange: (code: string) => void; onSubmit: () => void; handle?: Ref<object> }) => {
      const [text, setText] = useState(initial)
      const held = useRef(text)
      const replace = (code: string) => {
        held.current = code
        setText(code)
        onChange(code)
      }
      const edit = (changes: { from: number; to?: number; insert?: string }[]) =>
        replace(changes.toReversed().reduce((code, { from, to = from, insert = '' }) => code.slice(0, from) + insert + code.slice(to), held.current))
      useImperativeHandle(handle, () => ({ replace, edit, select() {} }))
      return (
        <button data-editor onClick={() => replace('edited')} onKeyDown={({ key, metaKey }) => key === 'Enter' && metaKey && onSubmit()}>
          {text}
        </button>
      )
    },
  }
})

// each part is called otherwise than its id, so neither can stand for the other
const titled = (id: string) => `${id}_name`
const namesOf = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, titled(id)]))
const system = (workers: string[], links: [string, string][], output: string): LabSystem => ({
  inputs: ['text'],
  workers: Object.fromEntries(workers.map((id) => [id, `code of ${id}`])),
  connections: links.map(([source, worker]) => ({ source, worker, input: `from_${source}` })),
  output,
  names: namesOf(['text', ...workers]),
})
const SINGLE = system(['a'], [['text', 'a']], 'a')
const CHAIN = system(['a', 'b'], [['text', 'a'], ['a', 'b']], 'b')
const BRANCHES = system(
  ['a', 'b', 'c'],
  [['text', 'a'], ['text', 'b'], ['a', 'c'], ['b', 'c']],
  'c',
)

let count = 0
// each worker returns its own code and what it received, so an edit shows
// downstream. `failing` names a worker that fails, ending the request
function ran(asked: LabSystem, given: LabRequest['inputs'], failing?: string): LabRequest {
  // a second apart, so each is later than the one before
  const created_at = new Date(1_800_000_000_000 + 1000 * ++count).toISOString()
  const sent = {
    id: `r${count}`, created_at, revision: 'r', system: asked, inputs: given,
    started: 0, ended: 3, clock: 3, clock_until: 3, idle: [],
    // the answer's own, which tells it from a request without one
    deliveries: [{ source: asked.output!, worker: null, input: null, sent: 2, arrives: 3 }],
  }
  const values: Record<string, unknown> = { ...given }
  const traces: LabRequest['traces'] = []
  for (const worker of Object.keys(asked.workers)) {
    const received = Object.fromEntries(
      asked.connections.filter((each) => each.worker === worker).map((each) => [each.input, values[each.source]]),
    )
    const failed = worker === failing
    values[worker] = `${asked.workers[worker]}(${Object.values(received).join()})`
    traces.push({
      worker, revision: 'r', inputs: received as never, output: failed ? null : (values[worker] as string),
      error: failed ? 'KeyError: 1' : null, simulated_seconds: 0.25,
      cut_inputs: [], cut_from: null, state: failed ? 'failed' : 'finished', started: 1, ended: 1.25, calls: [],
    })
    if (failed) return { ...sent, state: 'failed', output: null, error: 'KeyError: 1', traces }
  }
  return { ...sent, state: 'finished', output: values[asked.output!] as string, error: null, traces }
}

// the lab the account holds and its latest request, as the engine keeps them
let account: Lab
let recorded: LabRequest | null
let verified: LabCheck | null
// a case's request, by its id
let ofCase: (id: string) => LabRequest
// the scenario the lab was started from
const OPEN = { title: 'Add one', description: 'Try things.', goal: null as string | null, requirements: [] as string[], has_cases: false }
let about: typeof OPEN | null = OPEN
let offers: { scenarios: unknown[]; labs: unknown[] }
// what each call sent and got back, by its id
let texts: Record<string, { prompt: string; expects: true | Record<string, unknown> | null; reply: string | null; real_seconds: number | null }>
// each code its worker had applied, oldest first
let revisions: Record<string, string[]>
// the inputs of a function's code: those its connections reach
const takes = (links: LabSystem['connections'], id: string) =>
  links.filter(({ worker }) => worker === id).map(({ input }) => ({ name: input, optional: false }))
const lab = (shown: LabSystem, samples: LabRequest['inputs']): Lab => {
  const { inputs, workers, connections, output } = shown
  return {
  places: arranged({ ...shown, takes: Object.fromEntries(Object.keys(workers).map((id) => [id, takes(connections, id)])) }, LAB_WORDS.answer),
  id: 'l1', user_id: 'u-4f9c2a', created_at: '', scenario: 'open-lab', client_id: null, clock: 0, connections, output,
  workers: Object.entries(workers).map(([id, code]) => ({ id, name: titled(id), code, worker_revision: 1, inputs: takes(connections, id), draft: code, draft_version: 1 })),
  inputs: inputs.map((id) => {
    const text = typeof samples[id] === 'string'
    return { id, name: titled(id), version: 1, kind: text ? 'text' : 'json', text: text ? String(samples[id]) : JSON.stringify(samples[id]) }
  }),
  }
}
const REFUSED = { error: { detail: 'moved' }, response: { status: 409 } }
const refusal = (detail: string) => ({ error: { detail }, response: { status: 422 } })

// what the engine answers a request through the lab it holds
function answer(failing?: string) {
  const workers = Object.fromEntries(account.workers.map(({ id, code }) => [id, code]))
  const inputs = Object.fromEntries(
    account.inputs.map(({ id, text, kind }) => [id, kind === 'text' ? text : JSON.parse(text)]),
  )
  const { connections, output } = account
  const names = namesOf([...Object.keys(inputs), ...Object.keys(workers)])
  recorded = ran({ inputs: Object.keys(inputs), workers, connections, output, names }, inputs, failing)
  for (const [id, code] of Object.entries(workers))
    if (!revisions[id].includes(code)) revisions[id].push(code)
  return { data: recorded, response: { status: 200 } }
}

const changed = (id: string, given: (worker: Lab['workers'][number]) => Partial<Lab['workers'][number]>) => {
  account = { ...account, workers: account.workers.map((each) => (each.id === id ? { ...each, ...given(each) } : each)) }
}
// another device's save of a worker's draft
const typedElsewhere = (id: string, draft: string) =>
  changed(id, ({ draft_version }) => ({ draft, draft_version: draft_version + 1 }))
// and its apply
const elsewhere = (id: string, code: string) => {
  typedElsewhere(id, code)
  changed(id, ({ worker_revision }) => ({ code, worker_revision: worker_revision + 1 }))
}
const APPLY = '/api/labs/{lab_id}/workers/{part_id}/apply'
const sends = () => api.POST.mock.calls.filter(([path]) => path !== APPLY)

// the lab's stream, which tells what the account holds as it opens
const streams = new Set<FakeStream>()
class FakeStream {
  static OPEN = 1
  static CLOSED = 2
  readyState = 1
  onopen = () => {}
  onerror = () => {}
  onmessage: (event: { data: string }) => void = () => {}
  oncheck: (event: { data: string }) => void = () => {}
  addEventListener(_: 'check', heard: (event: { data: string }) => void) {
    this.oncheck = heard
  }
  constructor() {
    streams.add(this)
    queueMicrotask(() => this.tell())
  }
  tell() {
    if (streams.has(this) && verified) this.oncheck({ data: JSON.stringify(verified) })
    if (streams.has(this)) this.onmessage({ data: JSON.stringify(recorded) })
  }
  close() {
    this.readyState = 2
    streams.delete(this)
  }
}
const tellAll = () => act(async () => streams.forEach((stream) => stream.tell()))

let cleanup = async () => {}
beforeEach(() => {
  about = OPEN
  offers = { scenarios: [OPEN], labs: [] }
  texts = {}
  sessionStorage.clear()
  localStorage.clear()
  api.POST.mockReset()
  api.PUT.mockReset()
  api.PUT.mockImplementation(async (path: string, { params, body }: { params: { path: { part_id: string } }; body: { draft?: string; draft_version?: number; text?: string; version?: number } }) => {
    if (path.includes('workers')) {
      const { id, draft_version } = account.workers.find((each) => each.id === params.path.part_id)!
      if (draft_version !== body.draft_version) return REFUSED
      typedElsewhere(id, body.draft!)
      return { data: { version: draft_version + 1 }, response: { status: 200 } }
    }
    const held = account.inputs.find(({ id }) => id === params.path.part_id)!
    if (held.version !== body.version) return REFUSED
    const saved = { ...held, ...body, version: held.version + 1 }
    account = { ...account, inputs: account.inputs.map((each) => (each === held ? saved : each)) }
    return { data: { version: saved.version }, response: { status: 200 } }
  })
  api.POST.mockImplementation(async (path: string, { params, body }: { params: { path: { part_id: string } }; body: { draft_version: number; worker_revision: number; versions: { workers: Record<string, number>; connections: Lab['connections']; output: string | null } } }) => {
    if (path !== APPLY)
      return account.workers.every(({ id, worker_revision }) => body.versions.workers[id] === worker_revision) &&
        JSON.stringify([body.versions.connections, body.versions.output]) === JSON.stringify([account.connections, account.output])
        ? answer()
        : REFUSED
    const { part_id: id } = params.path
    const held = account.workers.find((each) => each.id === id)!
    if (held.draft_version !== body.draft_version || held.worker_revision !== body.worker_revision) return REFUSED
    changed(id, ({ code, draft, worker_revision: now }) => ({ code: draft, worker_revision: code === draft ? now : now + 1 }))
    return { data: account.workers.find((each) => each.id === id), response: { status: 200 } }
  })
})
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const Address = () => <output>{useLocation().pathname}</output>

async function render(shown: LabSystem | null, inputs: LabRequest['inputs'] = { text: 'hello' }, kept = false, at = '/ai-engineering/lab/l1') {
  if (shown && !kept) {
    account = lab(shown, inputs)
    recorded = verified = null
    revisions = Object.fromEntries(Object.entries(shown.workers).map(([id, code]) => [id, [code]]))
  }
  api.GET.mockImplementation(async (path: string, asked?: { params?: { path: { part_id: string } } }) => {
    if (path === '/api/lab/scenarios') return { data: offers.scenarios }
    if (path === '/api/labs') return { data: offers.labs }
    if (path === '/api/me') return { data: { user_id: 'u-4f9c2a', features: shown ? ['lab'] : [] } }
    if (path.endsWith('/revisions'))
      return { data: revisions[asked!.params!.path.part_id].map((code, at) => ({ revision: at + 1, code, created_at: '2026-12-24T10:00:00Z' })) }
    if (path.includes('/calls/')) return { data: texts[(asked!.params!.path as unknown as { call_id: string }).call_id] }
    if (path.endsWith('/checks/latest')) return { data: verified }
    if (path.endsWith('/latest')) return { data: recorded }
    if (path.endsWith('/requests/{request_id}')) return { data: ofCase((asked!.params!.path as unknown as { request_id: string }).request_id) }
    return shown ? { data: { ...account, about } } : { error: { detail: 'Not Found' } }
  })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('EventSource', FakeStream)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="ai-engineering/lab/:labId" element={<LabPage />} />
        </Routes>
        <Address />
      </MemoryRouter>,
    ),
  )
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

// what the page says of a part, by its id
const say = {
  input: (id: string) => LAB_WORDS.part.input(titled(id)),
  worker: (id: string) => LAB_WORDS.part.worker(titled(id)),
  output: (id: string) => LAB_WORDS.part.output(titled(id)),
  answer: LAB_WORDS.part.answer,
}
const press = (key: string, target: Element) =>
  act(async () => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))

it.each([
  ['a single worker', SINGLE],
  ['a chain', CHAIN],
  ['branches', BRANCHES],
])('opens each worker of %s on its code and what it did', async (_, shown) => {
  const page = await render(shown)
  expect(page.editors().map((each) => each.textContent)).toEqual(Object.values(shown.workers))
  await page.send()
  for (const name of Object.keys(shown.workers)) {
    await page.open(`worker-${name}`)
    expect(page.panel().textContent).toContain(`code of ${name}(`)
    expect(page.panel().textContent).toContain('0.25 simulated s')
  }
})

it('shows the latest request alone, and the code that ran once the editor holds other code', async () => {
  const page = await render(SINGLE)
  await page.open('worker-a')
  await page.send()
  expect(page.panel().textContent).not.toContain(LAB_WORDS.code)
  await page.edit(0)
  expect(page.panel().textContent).toContain(LAB_WORDS.code)
  expect(page.strip().textContent).toContain('code of a(hello)')
  await page.send()
  expect(page.panel().textContent).not.toContain(LAB_WORDS.code)
  expect(page.strip().textContent).toContain('edited(hello)')
  expect(page.strip().textContent).not.toContain('code of a(hello)')
})

it('names its scenario beside the way back, and rereads its own lab', async () => {
  const page = await render(SINGLE)
  expect(page.host.querySelector('h1')?.textContent).toBe('Add one')
  const back = [...page.host.querySelectorAll('header a')].find((each) => each.textContent === 'AI Engineering')
  expect(back?.getAttribute('href')).toBe('/ai-engineering')
  expect(page.editors()).toHaveLength(1)
  api.GET.mockClear()
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  const read = api.GET.mock.calls.map(([path, asked]) => [path, asked?.params?.path.lab_id])
  expect(read).toContainEqual(['/api/labs/{lab_id}', 'l1'])
})

it('shows what a function did under the name it was given since', async () => {
  await (await render(CHAIN)).send()
  await cleanup()
  account = { ...account, workers: account.workers.map((each) => (each.id === 'a' ? { ...each, name: 'by_heading' } : each)) }
  const page = await render(CHAIN, undefined, true)
  expect(page.names()).toContain(LAB_WORDS.part.output('by_heading'))
  expect(page.names()).not.toContain(say.worker('a'))
  await page.open('worker-a')
  expect(page.panel().textContent).toContain('by_heading')
  expect(page.panel().textContent).toContain('code of a(hello)')
})

const PLACES = '/api/labs/{lab_id}/places'
const lefts = (page: Awaited<ReturnType<typeof render>>) =>
  ['input-text', 'worker-a', 'worker-b', 'answer-'].map((key) => parseFloat(page.part(key).style.left))
const placings = () => api.PUT.mock.calls.filter(([path]) => path === PLACES).map(([, { body }]) => body)
// a lab the account holds no places of, and what the account answers a placing
async function unplaced(answer: (body: Lab['places']) => unknown) {
  await render(CHAIN)
  await cleanup()
  const given = account.places
  account = { ...account, places: { parts: {} } }
  api.PUT.mockReset()
  api.PUT.mockImplementation(async (_: string, { body }: { body: Lab['places'] }) => answer(body))
  return given
}

it('places a lab that has no places, once', async () => {
  const given = await unplaced(({ parts, answer }) => {
    account = { ...account, places: { parts, answer } }
    return { data: account.places, response: { status: 200 } }
  })
  const page = await render(CHAIN, undefined, true)
  expect(placings()).toEqual([{ ...given, unplaced_only: true }])
  const before = lefts(page)
  expect(before).toEqual([...before].sort((one, other) => one - other))
  await cleanup()
  expect(lefts(await render(CHAIN, undefined, true))).toEqual(before)
  expect(placings()).toHaveLength(1)
})

it('shows the places another device gave the lab first', async () => {
  const given = await unplaced(() => ({ data: { ...given, answer: { x: -40, y: 0 } }, response: { status: 200 } }))
  const [text, , , answer] = lefts(await render(CHAIN, undefined, true))
  expect(answer).toBeLessThan(text)
})

it('tries to place the lab again after a failure', async () => {
  vi.useFakeTimers()
  try {
    await unplaced(() => Promise.reject(new TypeError('Failed to fetch')))
    await render(CHAIN, undefined, true)
    expect(placings()).toHaveLength(1)
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(placings()).toHaveLength(2)
  } finally {
    vi.useRealTimers()
  }
})

it('shows a part another device moved, once the page is turned back to', async () => {
  const page = await render(CHAIN)
  const [, before] = lefts(page)
  account = { ...account, places: { ...account.places, parts: { ...account.places.parts, a: { x: -20, y: 3 } } } }
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  expect(lefts(page)[1]).toBeLessThan(before)
  expect(placings()).toEqual([])
})

// the account takes each save of places as the engine does
const takesMoves = () =>
  api.PUT.mockImplementation(async (_: string, { body }: { body: Lab['places'] }) => {
    const { parts, answer } = account.places
    account = { ...account, places: { parts: { ...parts, ...body.parts }, answer: body.answer ?? answer } }
    return { data: account.places, response: { status: 200 } }
  })
type Page = Awaited<ReturnType<typeof render>>
const point = (type: string, target: Element, x: number, y: number, pointerType = 'mouse') =>
  act(async () => void target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, clientX: x, clientY: y, pointerType })))
const scaleOf = (page: Page) => Number(/scale\((.+)\)/.exec(viewOf(page))![1])
const viewOf = (page: Page) => page.part('worker-a').parentElement!.style.transform
// presses a part and moves by steps of the grid, without letting go
async function drag(page: Page, key: string, x: number, y: number, pointerType = 'mouse') {
  const step = 16 * scaleOf(page)
  await point('pointerdown', page.part(key), 100, 100, pointerType)
  for (const share of [0.5, 1]) await point('pointermove', page.part(key), 100 + x * step * share, 100 + y * step * share, pointerType)
}
const drop = (page: Page, key: string) => point('pointerup', page.part(key), 0, 0)
const shiftClick = (page: Page, key: string) =>
  act(async () => void page.part(key).dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true })))
const by = ({ x, y }: { x: number; y: number }, dx: number, dy: number) => ({ x: x + dx, y: y + dy })

it('moves a dragged part, holds the view still and saves once it is let go', async () => {
  const page = await render(CHAIN)
  takesMoves()
  const { a } = account.places.parts
  const [view, before] = [viewOf(page), lefts(page)]
  await drag(page, 'worker-a', 3, -20)
  expect(viewOf(page)).toBe(view)
  expect(lefts(page)[1]).toBe(before[1] + 48)
  expect(placings()).toEqual([])
  await drop(page, 'worker-a')
  expect(placings()).toEqual([{ parts: { a: by(a, 3, -20) }, unplaced_only: false }])
  expect(lefts(page)[1]).toBe(before[1] + 48)
  expect(lefts(page)[2]).toBe(before[2])
})

it('moves the parts selected with Shift together, and another part alone', async () => {
  const page = await render(CHAIN)
  takesMoves()
  const { parts, answer } = account.places
  await page.open('worker-b')
  await shiftClick(page, 'worker-a')
  await shiftClick(page, 'answer-')
  await shiftClick(page, 'input-text')
  await shiftClick(page, 'input-text')
  // the panel keeps the part it has open
  expect(page.panel().textContent).toContain(titled('b'))
  expect(page.names()).toContain(`${say.worker('a')}, ${LAB_WORDS.selected}`)
  await drag(page, 'answer-', 2, 1)
  await drop(page, 'answer-')
  await drag(page, 'worker-b', 0, 4)
  await drop(page, 'worker-b')
  expect(placings()).toEqual([
    { parts: { a: by(parts.a, 2, 1) }, answer: by(answer!, 2, 1), unplaced_only: false },
    { parts: { b: by(parts.b, 0, 4) }, unplaced_only: false },
  ])
})

it('puts the parts back on Escape, and leaves the panel open', async () => {
  const page = await render(CHAIN)
  await page.open('worker-b')
  const before = lefts(page)
  await drag(page, 'worker-a', 5, 5)
  await press('Escape', page.part('worker-a'))
  expect(lefts(page)).toEqual(before)
  await point('pointermove', page.part('worker-a'), 400, 400)
  await drop(page, 'worker-a')
  expect(lefts(page)).toEqual(before)
  expect(placings()).toEqual([])
  expect(page.part('worker-b').getAttribute('aria-pressed')).toBe('true')
})

it('pans when a finger drags a part', async () => {
  const page = await render(CHAIN)
  const [view, before] = [viewOf(page), lefts(page)]
  await drag(page, 'worker-a', 4, 0, 'touch')
  await point('pointerup', page.part('worker-a'), 0, 0, 'touch')
  expect(viewOf(page)).not.toBe(view)
  expect(lefts(page)).toEqual(before)
  expect(placings()).toEqual([])
})

it('moves the selection, or the focused part, with Alt and an arrow key', async () => {
  const page = await render(CHAIN)
  takesMoves()
  const { a, b } = account.places.parts
  const arrow = (key: string, on: string) =>
    act(async () => void page.part(on).dispatchEvent(new KeyboardEvent('keydown', { key, altKey: true, bubbles: true })))
  await arrow('ArrowRight', 'worker-a')
  await shiftClick(page, 'worker-b')
  await arrow('ArrowUp', 'worker-a')
  expect(account.places.parts).toMatchObject({ a: by(a, 1, 0), b: by(b, 0, -1) })
})

it('keeps a move while it is saved, whatever a reread says, and saves in order', async () => {
  const page = await render(CHAIN)
  const { a } = account.places.parts
  const before = lefts(page)
  const answers: (() => void)[] = []
  api.PUT.mockImplementation((_: string, { body }: { body: Lab['places'] }) =>
    new Promise((resolve) =>
      answers.push(() => {
        account = { ...account, places: { ...account.places, parts: { ...account.places.parts, ...body.parts } } }
        resolve({ data: account.places, response: { status: 200 } })
      }),
    ),
  )
  for (const x of [1, 1, 1]) {
    await drag(page, 'worker-a', x, 0)
    await drop(page, 'worker-a')
  }
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  expect(lefts(page)[1]).toBe(before[1] + 48)
  // one save at a time, the two that waited as one
  expect(placings()).toHaveLength(1)
  await act(async () => answers[0]())
  expect(lefts(page)[1]).toBe(before[1] + 48)
  await act(async () => answers[1]())
  expect(placings().map(({ parts }) => parts.a)).toEqual([by(a, 1, 0), by(a, 3, 0)])

  // a read that began before a save, and ends after it
  const stale = account
  let read = () => {}
  api.GET.mockImplementationOnce(() => new Promise((resolve) => (read = () => resolve({ data: stale }))))
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await drag(page, 'worker-a', 1, 0)
  await drop(page, 'worker-a')
  await act(async () => answers[2]())
  await act(async () => read())
  expect(lefts(page)[1]).toBe(before[1] + 64)
})

it('tidies the parts back to the layout of a new lab', async () => {
  const page = await render(CHAIN)
  takesMoves()
  const [given, before] = [account.places, lefts(page)]
  await drag(page, 'worker-a', 9, 9)
  await drop(page, 'worker-a')
  await act(async () => [...page.host.querySelectorAll('button')].find((each) => each.textContent === LAB_WORDS.tidy)!.click())
  expect(account.places).toEqual(given)
  expect(lefts(page)).toEqual(before)
})

const pressKey = (target: Element, given: KeyboardEventInit) =>
  act(async () => void target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...given })))
const labelled = (page: Page, label: string) => page.host.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!

it('undoes and redoes a move and a tidy, and keeps the code typed since', async () => {
  const page = await render(CHAIN)
  takesMoves()
  const given = account.places
  expect(labelled(page, LAB_WORDS.undoes(null)).getAttribute('aria-disabled')).toBe('true')
  // nothing to tidy yet, so nothing to undo
  const tidy = () => act(async () => [...page.host.querySelectorAll('button')].find((each) => each.textContent === LAB_WORDS.tidy)!.click())
  await tidy()
  expect(placings()).toEqual([])
  expect(labelled(page, LAB_WORDS.undoes(null))).toBeTruthy()

  await drag(page, 'worker-a', 3, 5)
  await drop(page, 'worker-a')
  const moved = account.places
  await tidy()
  await page.edit(0)
  await act(async () => labelled(page, LAB_WORDS.undoes('tidy')).click())
  expect(account.places).toEqual(moved)
  await act(async () => labelled(page, LAB_WORDS.undoes('move')).click())
  expect(account.places).toEqual(given)
  expect(page.editors()[0].textContent).toBe('edited')
  await act(async () => labelled(page, LAB_WORDS.redoes('move')).click())
  expect(account.places).toEqual(moved)
  await act(async () => labelled(page, LAB_WORDS.redoes('tidy')).click())
  expect(account.places).toEqual(given)
})

it('undoes a run of arrow keys as one, with the keys of either system', async () => {
  const page = await render(CHAIN)
  takesMoves()
  const { a } = account.places.parts
  const canvas = page.part('worker-a')
  for (let step = 0; step < 3; step++) await pressKey(canvas, { key: 'ArrowRight', altKey: true })
  await pressKey(canvas, { key: 'z', metaKey: true })
  expect(account.places.parts.a).toEqual(a)
  await pressKey(document.body, { key: 'Z', metaKey: true, shiftKey: true })
  expect(account.places.parts.a).toEqual(by(a, 3, 0))
  // the same key of a Cyrillic keyboard
  await pressKey(canvas, { key: 'я', code: 'KeyZ', ctrlKey: true })
  expect(account.places.parts.a).toEqual(a)
  await pressKey(canvas, { key: 'y', ctrlKey: true })
  expect(account.places.parts.a).toEqual(by(a, 3, 0))
})

it('leaves the undo keys alone in the panel and during a drag', async () => {
  const page = await render(CHAIN)
  takesMoves()
  await drag(page, 'worker-a', 3, 0)
  await drop(page, 'worker-a')
  await page.open('worker-b')
  const moved = account.places
  await pressKey(page.panel().querySelector('h2')!, { key: 'z', metaKey: true })
  await drag(page, 'worker-b', 1, 0)
  await pressKey(page.part('worker-b'), { key: 'z', metaKey: true })
  await press('Escape', page.part('worker-b'))
  expect(account.places).toEqual(moved)
})

it('puts a part back that another device moved since', async () => {
  const page = await render(CHAIN)
  takesMoves()
  const { a, b } = account.places.parts
  await drag(page, 'worker-a', 3, 0)
  await drop(page, 'worker-a')
  account = { ...account, places: { ...account.places, parts: { ...account.places.parts, a: by(a, 9, 9), b: by(b, 9, 9) } } }
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await pressKey(page.part('worker-a'), { key: 'z', metaKey: true })
  expect(account.places.parts).toMatchObject({ a, b: by(b, 9, 9) })
})

const NAME = '/api/labs/{lab_id}/workers/{part_id}/name'
const TAKEN = 'The lab already has a part called taken.'
const takesNames = () =>
  api.PUT.mockImplementation(async (path: string, { params, body }: { params: { path: { part_id: string } }; body: { name: string } }) => {
    if (path !== NAME) throw new Error(path)
    if (body.name === 'taken') return { error: { detail: TAKEN }, response: { status: 422 } }
    changed(params.path.part_id, () => ({ name: body.name }))
    return { data: body, response: { status: 200 } }
  })
const field = (page: Page) => page.host.querySelector<HTMLInputElement>(`input[aria-label="${LAB_WORDS.name}"]`)
const pencil = (page: Page, name: string) => act(async () => labelled(page, LAB_WORDS.rename(name)).click())
const write = (page: Page, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(page)!, text)
    field(page)!.dispatchEvent(new Event('input', { bubbles: true }))
  })

it('renames a function in the heading, and undoes it', async () => {
  const page = await render(CHAIN)
  takesNames()
  await page.open('worker-a')
  await pencil(page, titled('a'))
  expect(field(page)!.value).toBe(titled('a'))
  await write(page, 'by_heading')
  await pressKey(field(page)!, { key: 'Enter' })
  expect(field(page)).toBeNull()
  expect(document.activeElement?.textContent).toBe(LAB_WORDS.part.worker('by_heading'))
  expect(page.names()).toContain(LAB_WORDS.part.worker('by_heading'))

  await act(async () => labelled(page, LAB_WORDS.undoes('rename')).click())
  expect(page.names()).toContain(say.worker('a'))
  await act(async () => labelled(page, LAB_WORDS.redoes('rename')).click())
  expect(account.workers[0].name).toBe('by_heading')
  await page.send()
  expect(sends()[0][1].body.versions.names).toEqual({ text: titled('text'), a: 'by_heading', b: titled('b') })
})

it('keeps a refused name to correct, and Escape leaves the old one', async () => {
  const page = await render(CHAIN)
  takesNames()
  await page.open('worker-a')
  await pencil(page, titled('a'))
  await write(page, 'taken')
  await pressKey(field(page)!, { key: 'Enter' })
  expect(page.panel().querySelector('[role=alert]')?.textContent).toContain(TAKEN)
  await pressKey(field(page)!, { key: 'Escape' })
  expect(field(page)).toBeNull()
  expect(page.panel().querySelector('h2')?.textContent).toBe(say.worker('a'))
  expect(labelled(page, LAB_WORDS.undoes(null))).toBeTruthy()
})

it('says why an undo of a rename failed, and offers it again', async () => {
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
  const page = await render(CHAIN)
  takesNames()
  await page.open('worker-a')
  await pencil(page, titled('a'))
  await write(page, 'by_heading')
  await pressKey(field(page)!, { key: 'Enter' })
  const undo = () => act(async () => labelled(page, LAB_WORDS.undoes('rename')).click())
  api.PUT.mockResolvedValueOnce({ error: { detail: TAKEN }, response: { status: 422 } })
  await undo()
  expect(page.strip().textContent).toContain(TAKEN)
  await undo()
  expect(page.strip().textContent).not.toContain(TAKEN)
  expect(page.names()).toContain(say.worker('a'))
})

it('edits the name a double click lands on, and saves it as another part is opened', async () => {
  const page = await render(CHAIN)
  takesNames()
  const twice = (key: string, clientY: number) =>
    act(async () => void page.part(key).dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientY })))
  await twice('worker-a', 60)
  await twice('input-text', 2)
  expect(field(page)).toBeNull()
  await twice('worker-a', 2)
  await write(page, 'by_heading')
  await act(async () => field(page)!.blur())
  await page.open('worker-b')
  expect(page.names()).toContain(LAB_WORDS.part.worker('by_heading'))
})

it('shows the name another device gave', async () => {
  const page = await render(CHAIN)
  changed('a', () => ({ name: 'elsewhere' }))
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  expect(page.names()).toContain(LAB_WORDS.part.worker('elsewhere'))
})

it('names every part and connected input on the canvas', async () => {
  const page = await render(CHAIN)
  const names = [...page.host.querySelectorAll(`[aria-label=${LAB_WORDS.system}] p`)].map((each) => each.textContent)
  expect(names).toEqual([titled('text'), titled('a'), titled('b'), LAB_WORDS.answer, 'from_text', 'from_a'])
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

it('marks a draft until it is applied, and an input until a request runs it', async () => {
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const page = await render(BRANCHES)
  const marked = () => [...page.host.querySelectorAll('[data-edited]')].map((each) => each.parentElement!.textContent)
  await page.edit(1)
  expect(marked()).toEqual([titled('b')])
  expect(page.names()).toContain(`${say.worker('b')}, ${LAB_WORDS.edited.worker}`)
  // a request leaves the draft of a function that is not open
  await page.send()
  expect(marked()).toEqual([titled('b')])
  expect(account.workers[1].code).toBe('code of b')
  await page.open('worker-b')
  await click(LAB_WORDS.apply)
  expect(marked()).toEqual([])
  expect(account.workers[1].code).toBe('edited')

  await page.edit(0)
  await page.type('other')
  expect(page.names()).toContain(`${say.input('text')}, ${LAB_WORDS.edited.input}`)
  expect(marked()).toEqual([titled('text'), titled('a')])
  await page.type('hello')
  expect(marked()).toEqual([titled('a')])
  await page.type('other')
  await page.send()
  expect(marked()).toEqual([titled('a')])
})

const shortcut = async (target: Element, given: KeyboardEventInit) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...given })
  await act(async () => void target.dispatchEvent(event))
  return event
}

it.each([
  ['⌘Enter', { key: 'Enter', metaKey: true }],
  ['⌘S', { key: 's', metaKey: true }],
  ['Ctrl+S on a Cyrillic keyboard', { key: 'ы', code: 'KeyS', ctrlKey: true }],
])('applies the open function with %s, and sends nothing', async (_, key) => {
  const page = await render(CHAIN)
  await page.open('worker-a')
  await page.edit(0)
  await page.edit(1)
  await shortcut(page.editors()[0], key)
  await act(() => vi.waitFor(() => expect(account.workers.map(({ code }) => code)).toEqual(['edited', 'code of b'])))
  expect(marks(page)).toEqual([titled('b')])
  expect(sends()).toEqual([])
  // nothing is left to apply, and the browser's own dialog stays away
  api.POST.mockClear()
  expect((await shortcut(page.editors()[0], { key: 's', metaKey: true })).defaultPrevented).toBe(true)
  expect(api.POST).not.toHaveBeenCalled()
})

it('runs the open function’s new code and the other one’s old code', async () => {
  const page = await render(CHAIN)
  await page.edit(0)
  await page.edit(1)
  await page.open('worker-a')
  await page.send()
  expect(page.strip().textContent).toContain('code of b(edited(hello))')
  expect(marks(page)).toEqual([titled('b')])
})

it('says why a draft was refused, keeps it and sends nothing', async () => {
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const page = await render(SINGLE)
  await page.open('worker-a')
  await page.edit(0)
  api.POST.mockResolvedValueOnce(refusal('a did not load: line 3'))
  await page.send()
  expect(sends()).toEqual([])
  expect(page.host.querySelector('[role=alert]')?.textContent).toBe('a did not load: line 3')
  expect(page.panel().textContent).toContain('a did not load: line 3')
  expect(page.editors()[0].textContent).toBe('edited')
  // the reason goes with the draft it is about
  await click(LAB_WORDS.discard)
  expect(page.panel().textContent).not.toContain('did not load')
})

it('says that the lab is busy, and keeps the draft to apply again', async () => {
  const page = await render(SINGLE)
  await page.open('worker-a')
  await page.edit(0)
  api.POST.mockResolvedValueOnce({ error: { detail: 'The lab is busy.' }, response: { status: 503 } })
  await click(LAB_WORDS.apply)
  expect(page.panel().textContent).toContain('The lab is busy.')
  expect(marks(page)).toEqual([titled('a')])
  await click(LAB_WORDS.apply)
  expect(page.panel().textContent).not.toContain('The lab is busy.')
  expect(account.workers[0].code).toBe('edited')
})

it('sends past a draft another device changed, unless its function is open', async () => {
  const page = await render(CHAIN)
  await page.edit(1)
  typedElsewhere('b', 'theirs')
  await page.open('worker-a')
  await page.send()
  expect(sends()).toHaveLength(1)
  expect(page.strip().textContent).toContain('code of b(code of a(hello))')
})

it('shows a failing worker, and the workers the request never reached', async () => {
  const page = await render(CHAIN)
  await page.send()
  await page.open('output-a')
  api.POST.mockImplementationOnce(async () => answer('a'))
  await page.send()
  expect(page.strip().textContent).toContain(LAB_WORDS.unanswered.failed)
  expect(page.panel().textContent).toContain('KeyError: 1')
  // the value is gone from the canvas, and its worker's press is still there
  await press('Escape', page.panel())
  expect(document.activeElement).toBe(page.part('worker-a'))
  expect(page.names()).toContain(`${say.worker('a')}, ${LAB_WORDS.failed}`)
  await page.open('worker-b')
  expect(page.panel().textContent).toContain(LAB_WORDS.notReached)
})

it('says why a system was refused, and keeps the traces it had', async () => {
  // as Chrome answers it
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const page = await render(SINGLE)
  await page.send()
  api.POST.mockResolvedValueOnce(refusal('a has no connection to its input n.'))
  await page.send()
  expect(page.host.querySelector('[role=alert]')?.textContent).toBe('a has no connection to its input n.')
  expect(page.strip().textContent).toContain('code of a(hello)')

  await page.send()
  expect(page.host.querySelector('[role=alert]')).toBeNull()
})

// another request, sent after the recorded one
const later = (): LabRequest => ({ ...recorded!, id: `r${++count}`, created_at: new Date(1_800_000_000_000 + 1000 * count).toISOString() })

it('says why a function did not run, by the names the parts have now', async () => {
  const page = await render(CHAIN)
  await page.send()
  const left = [
    { worker: 'a', missing: ['n', 'm'], cause: 'a' },
    { worker: 'b', missing: [], cause: 'a' },
  ]
  recorded = { ...later(), output: null, traces: [], deliveries: [], idle: left }
  await tellAll()
  const why = `${titled('a')} has no connection to its inputs n, m.`
  expect(page.strip().textContent).toContain(`No answer: ${why}`)
  await page.open('worker-b')
  expect(page.panel().textContent).toContain(`${titled('b')} needs a value from ${titled('a')}, which did not run. ${why}`)
  await page.open('answer-')
  expect(page.panel().textContent).toContain(`No answer: ${why}`)
})

it('tells a request without an answer from one that answered None', async () => {
  const page = await render(SINGLE)
  await page.send()
  recorded = { ...later(), output: null }
  await tellAll()
  expect(page.strip().textContent).not.toContain('No answer')
  recorded = { ...later(), output: null, deliveries: [], system: { ...recorded.system, output: null } }
  await tellAll()
  expect(page.strip().textContent).toContain(LAB_WORDS.idle.unconnected)
})

it('says which inputs of a function are empty, and which its code has lost', async () => {
  const page = await render(CHAIN)
  await page.send()
  const name = () => page.part('worker-b').getAttribute('aria-label')
  expect(name()).toBe(say.worker('b'))
  account = {
    ...account,
    workers: account.workers.map((each) =>
      each.id === 'b' ? { ...each, worker_revision: 2, inputs: [{ name: 'texts', optional: false }, { name: 'limit', optional: true }] } : each,
    ),
  }
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  expect(name()).toBe([say.worker('b'), LAB_WORDS.unconnected(['texts']), LAB_WORDS.loose(['from_a'])].join(', '))
  const labels = [...page.host.querySelectorAll('p[title]')].map((each) => each.textContent)
  expect(labels).toEqual(expect.arrayContaining(['texts', 'limit', 'from_a']))
})

it('sends the connections it shows, and shows those of another device once refused', async () => {
  const page = await render(CHAIN)
  account = { ...account, connections: account.connections.slice(0, 1), output: 'a' }
  await page.send()
  expect(page.host.querySelector('[role=alert]')?.textContent).toBe(LAB_WORDS.refreshed)
  await page.send()
  expect(page.host.querySelector('[role=alert]')).toBeNull()
  expect(recorded!.system.output).toBe('a')
})

it('keeps the latest answer once another function is connected to it', async () => {
  const page = await render(CHAIN)
  await page.send()
  expect(page.names()).toContain(say.output('a'))
  expect(page.names()).not.toContain(say.output('b'))
  account = { ...account, output: 'a' }
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  // each function's own value rests beside it, and the answer is still b's
  expect(page.names()).toEqual(expect.arrayContaining([say.output('a'), say.output('b')]))
  await page.open('answer-')
  expect(page.panel().textContent).toContain('code of b(')
})

const CONNECTIONS = '/api/labs/{lab_id}/connections'
type Changes = { inputs: { worker: string; input: string; old: string | null; new: string | null }[] }
// the account changes the source of an input as the engine does
const takesLines = () =>
  api.PUT.mockImplementation(async (path: string, { body }: { body: Changes }) => {
    if (path !== CONNECTIONS) throw new Error(path)
    let { connections } = account
    for (const { worker, input, old, new: source } of body.inputs) {
      const held = connections.find((each) => each.worker === worker && each.input === input)
      if ((held?.source ?? null) !== old) return REFUSED
      connections = connections.filter((each) => each !== held)
      if (source !== null) connections = [...connections, { worker, input, source }]
    }
    account = { ...account, connections }
    return { data: { connections, output: account.output }, response: { status: 200 } }
  })
// pulls the end of the connection to b off, and lets go over empty canvas
async function pullOff(page: Page) {
  const end = page.host.querySelector('[data-pulls*=\'"worker":"b"\']')!
  await point('pointerdown', end, 100, 100)
  // the canvas has no size here, so every place on it is at its origin
  await point('pointermove', end, 0, 0)
}
const alert = (page: Page) => page.host.querySelector('[role=alert]')?.textContent

it('deletes a connection whose end is pulled off, and undoes it unless another device changed it', async () => {
  const page = await render(CHAIN)
  takesLines()
  const before = account.connections
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(2000)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(2000)
  await pullOff(page)
  expect(page.host.querySelector('[data-hint]')?.textContent).toBe(LAB_WORDS.pull.deletes)
  await press('Escape', page.part('worker-a'))
  await point('pointerup', page.part('worker-a'), 0, 0)
  expect([page.host.querySelector('[data-hint]'), account.connections]).toEqual([null, before])

  const off = async () => {
    await pullOff(page)
    await point('pointerup', page.part('worker-a'), 0, 0)
  }
  await off()
  expect(account.connections).toEqual(before.slice(0, 1))
  await pressKey(page.part('worker-a'), { key: 'z', metaKey: true })
  expect(account.connections).toEqual(before)

  await off()
  const theirs = [...before.slice(0, 1), { worker: 'b', input: 'from_a', source: 'text' }]
  account = { ...account, connections: theirs }
  await pressKey(page.part('worker-a'), { key: 'z', metaKey: true })
  expect(alert(page)).toBe(LAB_WORDS.rewired)
  expect(account.connections).toEqual(theirs)
  // the page shows the other device's, and offers that undo no more
  await page.send()
  expect([alert(page), recorded!.system.connections]).toEqual([undefined, theirs])
  expect(labelled(page, LAB_WORDS.undoes(null))).toBeTruthy()
})

// the account adds, removes and brings back functions as the engine does
function takesFunctions() {
  const gone = new Map<string, Lab['workers'][number]>()
  type Asked = { body: { id: string; place: { x: number; y: number }; workers: string[]; connections: Lab['connections']; answer: string | null } }
  const others = api.POST.getMockImplementation()!
  api.POST.mockImplementation(async (path: string, asked: Asked) => {
    const { body } = asked
    if (path === '/api/labs/{lab_id}/workers') {
      const code = 'def run(value):\n    return value\n'
      const made = { id: body.id, name: 'function', code, worker_revision: 1, draft: code, draft_version: 1, inputs: [{ name: 'value', optional: false }] }
      account = { ...account, workers: [...account.workers, made], places: { ...account.places, parts: { ...account.places.parts, [body.id]: body.place } } }
    } else if (path.endsWith('/remove')) {
      const going = (id: string | null) => id !== null && body.workers.includes(id)
      account.workers.filter(({ id }) => going(id)).forEach((each) => gone.set(each.id, each))
      account = {
        ...account,
        output: going(account.output!) ? null : account.output,
        workers: account.workers.filter(({ id }) => !going(id)),
        connections: account.connections.filter(({ source, worker }) => !going(source) && !going(worker)),
      }
    } else if (path.endsWith('/restore')) {
      const back = body.workers.map((id) => gone.get(id)!)
      if (account.workers.some(({ name }) => back.some((each) => each.name === name))) return refusal('taken')
      account = { ...account, output: account.output ?? body.answer, workers: [...account.workers, ...back], connections: [...account.connections, ...body.connections] }
    } else return others(path, asked)
    return { data: account, response: { status: 200 } }
  })
}
const placeOne = async (page: Page) => {
  await act(async () => page.host.querySelector<HTMLElement>(`[title="${LAB_WORDS.place.start}"]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })))
  await act(async () => page.host.querySelector<HTMLElement>(`section[aria-label=${LAB_WORDS.system}]`)!.click())
}
const functions = (page: Page) => page.names().filter((each) => each!.startsWith(LAB_WORDS.part.worker('function')))

it('places a function, and undoes it with the code typed since', async () => {
  const page = await render(SINGLE)
  takesFunctions()
  await placeOne(page)
  expect(functions(page)).toHaveLength(1)
  expect((document.activeElement as HTMLInputElement).value).toBe('function')
  await page.edit(1)
  await pressKey(page.part('worker-a'), { key: 'z', metaKey: true })
  expect(functions(page)).toEqual([])
  expect(page.panel().textContent).toContain(LAB_WORDS.choose)
  await pressKey(page.part('worker-a'), { key: 'z', metaKey: true, shiftKey: true })
  expect(functions(page)).toEqual([`${LAB_WORDS.part.worker('function')}, ${LAB_WORDS.unconnected(['value'])}, ${LAB_WORDS.edited.worker}`])
})

it('says why a function cannot come back, and offers it again', async () => {
  const page = await render(SINGLE)
  takesFunctions()
  await placeOne(page)
  await pressKey(page.part('worker-a'), { key: 'z', metaKey: true })
  changed('a', () => ({ name: 'function' }))
  await pressKey(page.part('worker-a'), { key: 'z', metaKey: true, shiftKey: true })
  expect(alert(page)).toBe('taken')
  expect(labelled(page, LAB_WORDS.redoes('place'))).toBeTruthy()
})

it('asks again for a function whose answer was lost, by the same id', async () => {
  const page = await render(SINGLE)
  takesFunctions()
  const answers = api.POST.getMockImplementation()!
  api.POST.mockImplementationOnce(async () => Promise.reject(new TypeError()))
  api.POST.mockImplementation(answers)
  await placeOne(page)
  const [first, second] = api.POST.mock.calls
  expect(first).toEqual(second)
  expect(functions(page)).toHaveLength(1)
})

const removals = () => api.POST.mock.calls.filter(([path]) => path.endsWith('/remove')).map(([, { body }]) => body.workers)

it('removes the selected functions in one save, leaves a selected input, and undoes it', async () => {
  const page = await render(CHAIN)
  takesFunctions()
  const before = account
  for (const key of ['worker-a', 'input-text', 'worker-b'])
    await act(async () => page.part(key).dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true })))
  await press('Delete', page.part('worker-a'))
  expect(removals()).toEqual([['a', 'b']])
  expect(page.names()).toEqual([expect.stringContaining(say.input('text')), say.answer()])
  expect(document.activeElement?.getAttribute('aria-label')).toBe(LAB_WORDS.system)
  await pressKey(document.activeElement!, { key: 'z', metaKey: true })
  expect(account).toEqual(before)
})

it('removes the open function from its heading, and the focused one before it', async () => {
  const page = await render(CHAIN)
  takesFunctions()
  await page.open('worker-a')
  await press('Backspace', page.editors()[0])
  expect(removals()).toEqual([])
  await press('Backspace', page.part('worker-b'))
  await press('Backspace', page.panel().querySelector('h2')!)
  expect(removals()).toEqual([['b'], ['a']])
  expect(page.panel().textContent).toContain(LAB_WORDS.choose)
})

it('says that an input and the Answer stay, and removes nothing for a value', async () => {
  const page = await render(SINGLE)
  takesFunctions()
  await page.send()
  await press('Delete', page.part('input-text'))
  expect(alert(page)).toBe(LAB_WORDS.fixed)
  await press('Delete', page.part('answer-'))
  await press('Delete', page.host.querySelector(`section[aria-label=${LAB_WORDS.system}]`)!)
  expect(removals()).toEqual([])
})

it('removes a function once for two presses, and says why it could not', async () => {
  const page = await render(CHAIN)
  takesFunctions()
  const answers = api.POST.getMockImplementation()!
  api.POST.mockRejectedValue(new TypeError())
  await press('Delete', page.part('worker-b'))
  expect(alert(page)).toBe('Connect to the internet and try again.')
  expect(page.part('worker-b')).toBeTruthy()
  api.POST.mockReset()
  api.POST.mockImplementation(answers)
  const b = page.part('worker-b')
  await act(async () => {
    for (const _ of [1, 2]) b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }))
  })
  expect(removals()).toEqual([['b']])
})

it('drops a function another device removed, and shows one it placed', async () => {
  const page = await render(CHAIN)
  takesFunctions()
  await page.open('worker-b')
  const added = { ...account.workers[1], id: 'c', name: 'function' }
  account = {
    ...account,
    output: null,
    workers: [account.workers[0], added],
    connections: account.connections.slice(0, 1),
    places: { ...account.places, parts: { ...account.places.parts, c: { x: 40, y: 0 } } },
  }
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  expect(page.part('worker-b')).toBeNull()
  expect(functions(page)).toHaveLength(1)
  expect(page.panel().textContent).toContain(LAB_WORDS.choose)
})

it('sends nothing while a changed connection cannot be saved', async () => {
  const page = await render(CHAIN)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(2000)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(2000)
  api.PUT.mockRejectedValue(new TypeError())
  await pullOff(page)
  await point('pointerup', page.part('worker-a'), 0, 0)
  await page.send()
  expect(alert(page)).toBe('Connect to the internet and try again.')
  expect(sends()).toHaveLength(0)
  takesLines()
  await page.send()
  expect(recorded!.system.connections).toEqual(CHAIN.connections.slice(0, 1))
})

it('draws a lab with no function, whose answer is not connected', async () => {
  const page = await render({ ...system([], [], ''), output: null })
  expect(page.names()).toEqual([say.input('text'), LAB_WORDS.part.answer()])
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
  expect(account.inputs[0].text).toBe('[1]')
  expect(page.strip().textContent).toContain('code of a(1)')
})

const again = (shown: LabSystem) => render(shown, undefined, true)

it('saves an edit to the account, and says so', async () => {
  const page = await render(CHAIN)
  await page.open('worker-b')
  expect(page.panel().textContent).toContain(LAB_WORDS.saved.saved)
  await page.edit(1)
  expect(page.panel().textContent).toContain(LAB_WORDS.saved.saving)
  await cleanup()
  expect(account.workers.map(({ draft }) => draft)).toEqual(['code of a', 'edited'])
  expect((await again(CHAIN)).editors().map((each) => each.textContent)).toEqual(['code of a', 'edited'])
})

it('sends the lab it shows, and shows what another device changed when refused', async () => {
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const page = await render(SINGLE)
  elsewhere('a', 'theirs')
  await page.send()
  expect(page.host.querySelector('[role=alert]')?.textContent).toBe(LAB_WORDS.refreshed)
  expect(page.editors()[0].textContent).toBe('theirs')
  await page.send()
  expect(page.strip().textContent).toContain('theirs(hello)')
})

it.each([
  [LAB_WORDS.conflict.mine, 'edited'],
  [LAB_WORDS.conflict.theirs, 'theirs'],
])('asks which version to keep before a send, and %s', async (choice, kept) => {
  const page = await render(SINGLE)
  await page.open('worker-a')
  await page.edit(0)
  typedElsewhere('a', 'theirs')
  await page.send()
  expect(api.POST).not.toHaveBeenCalled()
  // the part shows both versions
  expect(page.panel().textContent).toContain('theirs')
  expect(page.panel().textContent).toContain(LAB_WORDS.conflict.says(titled('a')))
  await act(async () =>
    [...page.panel().querySelectorAll('button')].find((each) => each.textContent === choice)!.click(),
  )
  await page.send()
  expect(page.strip().textContent).toContain(`${kept}(hello)`)
  expect(account.workers[0].code).toBe(kept)
})

it('sends nothing while an edit cannot be saved', async () => {
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const page = await render(SINGLE)
  await page.open('worker-a')
  await page.edit(0)
  api.PUT.mockRejectedValue(new TypeError('Failed to fetch'))
  await page.send()
  expect(api.POST).not.toHaveBeenCalled()
  expect(page.host.querySelector('[role=alert]')).not.toBeNull()
  expect(page.panel().textContent).toContain(LAB_WORDS.saved.unsaved)
})

const marks = (page: Awaited<ReturnType<typeof render>>) =>
  [...page.host.querySelectorAll('[data-edited]')].map((each) => each.parentElement!.textContent)

it('opens on the latest request, over the lab as it is, and runs nothing', async () => {
  const page = await render(CHAIN)
  await page.send()
  await page.edit(1)
  await cleanup()
  expect(account.workers[1]).toMatchObject({ code: 'code of b', draft: 'edited' })
  api.POST.mockClear()
  // a second browser holds nothing of this one
  sessionStorage.clear()
  localStorage.clear()

  const reopened = await again(CHAIN)
  expect(reopened.strip().textContent).toContain('code of b(code of a(hello))')
  expect(reopened.names()).toContain(say.output('a'))
  expect(marks(reopened)).toEqual([titled('b')])
  await reopened.open('worker-b')
  expect(reopened.panel().textContent).toContain(LAB_WORDS.code)
  expect(api.POST).not.toHaveBeenCalled()
})

it('marks an edit after a reload before any request', async () => {
  const page = await render(CHAIN)
  await page.edit(0)
  await cleanup()
  expect(marks(await again(CHAIN))).toEqual([titled('a')])
})

it('shows a request another device sent, once the page is turned back to', async () => {
  const page = await render(SINGLE)
  await page.send()
  elsewhere('a', 'theirs')
  answer()
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  expect(page.strip().textContent).toContain('theirs(hello)')
  expect(marks(page)).toEqual([])
})

it('keeps a later request over a slow answer about an earlier one', async () => {
  const page = await render(SINGLE)
  await page.send()
  const earlier = recorded
  await page.open('worker-a')
  await page.edit(0)
  await page.send()
  recorded = earlier
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  expect(page.strip().textContent).toContain('edited(hello)')
})

it.each([
  ['a lost connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['a gateway error', () => Promise.resolve({ error: 'Bad Gateway', response: { status: 502 } })],
])('sends the same id again after %s, until something changes', async (_, losing) => {
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const page = await render(SINGLE)
  await page.open('worker-a')
  const ids = () => sends().map(([, { body }]) => body.client_id)
  api.POST.mockImplementationOnce(losing).mockImplementationOnce(losing)
  await page.send()
  expect(page.host.querySelector('[role=alert]')?.textContent).not.toContain('Failed to fetch')
  await page.send()
  expect(ids()[1]).toBe(ids()[0])
  await page.edit(0)
  await page.send()
  expect(ids()[2]).not.toBe(ids()[0])
  // answered, so the next send is a request of its own
  await page.send()
  expect(new Set(ids()).size).toBe(3)
})

const named = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('button, [role=menuitem]')].find((each) => each.textContent?.trim() === name)
const click = (name: string) => act(async () => named(name)!.click())
const versions = async () => {
  await act(async () => {
    named(`${LAB_WORDS.versions} ▾`)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
  return [...document.querySelectorAll('[role=menuitem]')].map((each) => each.textContent)
}

it('discards a draft before any request, and undoes it', async () => {
  const page = await render(CHAIN)
  await page.open('worker-a')
  expect(named(LAB_WORDS.discard)).toBeUndefined()
  await page.edit(0)
  await click(LAB_WORDS.discard)
  expect(page.editors()[0].textContent).toBe('code of a')
  expect(marks(page)).toEqual([])
  await click(LAB_WORDS.undo)
  expect(page.editors()[0].textContent).toBe('edited')
  expect(marks(page)).toEqual([titled('a')])
  expect(named(LAB_WORDS.undo)).toBeUndefined()

  await click(LAB_WORDS.discard)
  await cleanup()
  expect(account.workers[0].draft).toBe('code of a')
  expect(marks(await again(CHAIN))).toEqual([])
})

it('discards a draft to the applied code, run or not, and offers no undo elsewhere', async () => {
  const page = await render(CHAIN)
  await page.send()
  await page.open('worker-a')
  elsewhere('a', 'applied elsewhere')
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await page.edit(0)
  await click(LAB_WORDS.discard)
  expect(page.editors()[0].textContent).toBe('applied elsewhere')
  await page.open('worker-b')
  await page.open('worker-a')
  expect(named(LAB_WORDS.undo)).toBeUndefined()
})

it('lists the code a function had, newest first, and restores one without running it', async () => {
  const page = await render(CHAIN)
  await page.open('worker-a')
  await page.edit(0)
  await page.send()
  api.POST.mockClear()
  const listed = await versions()
  expect(listed).toEqual([LAB_WORDS.version(2, 'x').replace('x', ''), LAB_WORDS.version(1, '')].map((each) => expect.stringContaining(each)))
  await click(LAB_WORDS.version(1, ''))
  expect(page.editors()[0].textContent).toBe('code of a')
  expect(marks(page)).toEqual([titled('a')])
  expect(api.POST).not.toHaveBeenCalled()
  // the closing menu returns the focus a moment later
  await vi.waitFor(() => expect(document.activeElement).toBe(named(`${LAB_WORDS.versions} ▾`)))
  await click(LAB_WORDS.undo)
  expect(page.editors()[0].textContent).toBe('edited')
  expect(marks(page)).toEqual([])
  // the press is gone, so the heading takes the focus
  expect(document.activeElement).toBe(page.panel().querySelector('h2'))
})

it('says where the record cut an output', async () => {
  const page = await render(CHAIN)
  await page.send()
  recorded!.traces[0].cut_from = recorded!.traces[1].cut_from = 204_800
  recorded!.traces[1].cut_inputs = ['from_a']
  await cleanup()
  const reopened = await again(CHAIN)
  expect(reopened.strip().textContent).toContain(LAB_WORDS.cut(204_800))
  await reopened.open('worker-b')
  expect(reopened.panel().textContent).toContain(LAB_WORDS.cutInput)
  await reopened.open('output-a')
  expect(reopened.panel().textContent).toContain(LAB_WORDS.cut(204_800))
})

it('reads as a missing page to a user the lab does not answer', async () => {
  const page = await render(null)
  expect(page.editors()).toEqual([])
  expect(page.host.querySelector('h1')?.textContent).toBe(NOT_FOUND)
})

// the lab's request, begun and with nothing run yet
const begun = (whole: LabRequest): LabRequest => ({
  ...whole, state: 'running', ended: null, output: null, clock: 0, clock_until: 1,
  traces: whole.traces.map((each) => ({
    ...each, state: 'receiving', started: null, ended: null, output: null, simulated_seconds: null,
  })),
})

// sends a request that is still running once the send is answered
const starts = () => {
  const whole = answer().data
  recorded = begun(whole)
  return whole
}

it('follows a request another page started, to its end', async () => {
  const page = await render(CHAIN)
  const whole = starts()
  await tellAll()
  expect(page.strip().textContent).toContain(LAB_WORDS.unanswered.running)
  expect(named(LAB_WORDS.send)).toBeUndefined()

  // the first function has returned, and the second has not
  recorded = { ...recorded!, clock: 1.25, clock_until: 2.25, traces: [whole.traces[0], recorded!.traces[1]] }
  await tellAll()
  expect(page.names()).toContain(say.output('a'))
  await page.open('worker-b')
  expect(page.panel().textContent).toContain(LAB_WORDS.unanswered.running)

  recorded = whole
  await tellAll()
  expect(page.strip().textContent).toContain('code of b(code of a(hello))')
  expect(page.strip().textContent).toContain(LAB_WORDS.elapsed(3))
  expect(named(LAB_WORDS.send)).toBeDefined()
})

it('cancels the running request, whoever sent it', async () => {
  const page = await render(SINGLE)
  starts()
  await tellAll()
  api.POST.mockImplementationOnce(async (path: string, { params }: { params: { path: { request_id: string } } }) => {
    expect(path).toContain('/cancel')
    expect(params.path.request_id).toBe(recorded!.id)
    recorded = { ...recorded!, state: 'cancelled', ended: 1 }
    return { data: recorded, response: { status: 200 } }
  })
  await click(LAB_WORDS.cancel)
  expect(page.strip().textContent).toContain(LAB_WORDS.unanswered.cancelled)
  expect(document.activeElement).toBe(named(LAB_WORDS.send))
})

it('fast-forwards the running request once', async () => {
  const page = await render(SINGLE)
  const whole = starts()
  await tellAll()
  api.POST.mockImplementation(async (path: string) => {
    expect(path).toContain('/fast-forward')
    return { data: recorded, response: { status: 200 } }
  })
  await click(LAB_WORDS.fastForward)
  await click(LAB_WORDS.fastForward)
  expect(api.POST).toHaveBeenCalledTimes(1)

  recorded = whole
  await tellAll()
  expect(page.strip().textContent).toContain('code of a(hello)')
  expect(named(LAB_WORDS.fastForward)).toBeUndefined()
})

it('ignores the second press of a double press on Send', async () => {
  await render(SINGLE)
  starts()
  await tellAll()
  await act(async () => named(LAB_WORDS.cancel)!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 })))
  expect(api.POST).not.toHaveBeenCalled()
})

it('asks for the lab again while its stream is down, and stops once it is back', async () => {
  const page = await render(SINGLE)
  const whole = starts()
  await tellAll()
  vi.useFakeTimers()
  try {
    const [stream] = streams
    stream.readyState = 0
    stream.onerror()
    recorded = whole
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(page.strip().textContent).toContain('code of a(hello)')

    stream.readyState = 1
    stream.onopen()
    const reads = api.GET.mock.calls.length
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    expect(api.GET.mock.calls.length).toBe(reads)
  } finally {
    vi.useRealTimers()
  }
})

it('opens a refused stream anew', async () => {
  await render(SINGLE)
  vi.useFakeTimers()
  try {
    const [stream] = streams
    stream.readyState = 2
    stream.onerror()
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect([...streams].filter((each) => each !== stream)).toHaveLength(1)
  } finally {
    vi.useRealTimers()
  }
})

it('watches no lab while the page is hidden or gone', async () => {
  await render(SINGLE)
  const visible = vi.spyOn(document, 'visibilityState', 'get')
  const turned = (to: DocumentVisibilityState) =>
    act(async () => {
      visible.mockReturnValue(to)
      document.dispatchEvent(new Event('visibilitychange'))
    })
  await turned('hidden')
  expect(streams.size).toBe(0)
  await turned('visible')
  expect(streams.size).toBe(1)
  await cleanup()
  expect(streams.size).toBe(0)
})

it('opens on a request still running, and says when the server stopped it', async () => {
  await render(SINGLE)
  await cleanup()
  recorded = { ...begun(answer().data), state: 'interrupted', ended: 1 }
  const page = await render(SINGLE, undefined, true)
  expect(page.strip().textContent).toContain(LAB_WORDS.unanswered.interrupted)
})

it('keeps the choice of movement after a reload', async () => {
  const toggle = () => document.querySelector<HTMLElement>('[role=switch]')!
  await render(SINGLE)
  expect(toggle().getAttribute('aria-checked')).toBe('true')
  await act(async () => toggle().click())
  await cleanup()
  await render(SINGLE)
  expect(toggle().getAttribute('aria-checked')).toBe('false')
})

const made = (id: string, given: Partial<ModelCall> = {}): ModelCall => ({
  id, tier: 'small', model: 'maker/a-model', sent: 1, due: 5, state: 'answered', error: null,
  input_tokens: 1200, output_tokens: 34, ...given,
})
// the latest request, its one function having made these calls
const called = (state: 'working' | 'finished' | 'cancelled', ...calls: ModelCall[]) => {
  const whole = recorded!
  const [trace] = whole.traces
  recorded = {
    ...whole,
    state: state === 'working' ? 'running' : state,
    traces: [{ ...trace, state, ...(state !== 'finished' && { ended: null, output: null, simulated_seconds: null }), calls }],
  }
}
const row = (number: number, tier: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find((each) => each.textContent!.startsWith(LAB_WORDS.call(number, tier)))!

it('shows the JSON a call asked for under its prompt', async () => {
  const page = await render(SINGLE)
  answer()
  texts = {
    c1: { prompt: 'why?', expects: true, reply: '{}', real_seconds: 1 },
    c2: { prompt: 'why?', expects: { title: 'Answer' }, reply: '{}', real_seconds: 1 },
  }
  called('finished', made('c1'), made('c2', { state: 'failed', error: 'text: Field required.' }))
  await tellAll()
  await page.open('worker-a')
  expect(document.body.textContent).not.toContain(LAB_WORDS.asked)
  await act(async () => row(1, 'small').click())
  expect(document.body.textContent).toContain(LAB_WORDS.asked + LAB_WORDS.anyJson)
  await act(async () => row(2, 'small').click())
  expect(document.body.textContent).toContain('"title": "Answer"')
  expect(document.body.textContent).toContain('text: Field required.')
})

it('lists the calls a function made, and opens one on its texts', async () => {
  const page = await render(SINGLE)
  answer()
  texts = {
    c1: { prompt: 'Say\n"5"', expects: null, reply: '{"a":[1]}', real_seconds: 2.34 },
    c2: { prompt: 'again', expects: null, reply: 'half', real_seconds: 9 },
  }
  called('finished', made('c1'), made('c2', { tier: 'large', state: 'failed', error: 'It was cut off.', input_tokens: null, output_tokens: null }))
  await tellAll()
  await page.open('worker-a')
  expect(row(1, 'small').textContent).toContain(LAB_WORDS.tokens(1200, 34))
  expect(row(1, 'small').textContent).toContain(LAB_WORDS.took(4))
  expect(row(2, 'large').textContent).toContain(LAB_WORDS.callState.failed)
  expect(row(2, 'large').textContent).toContain(LAB_WORDS.tokensUnknown)
  expect(page.strip().textContent).toContain(LAB_WORDS.usage('small', LAB_WORDS.tokens(1200, 34), true))
  expect(page.strip().textContent).toContain(LAB_WORDS.usageUnknown('large'))
  // no text is read before a press
  expect(api.GET.mock.calls.some(([path]) => String(path).includes('/calls/'))).toBe(false)

  await act(async () => row(1, 'small').click())
  const blocks = () => [...page.panel().querySelectorAll('pre')].map((each) => each.textContent)
  expect(page.panel().textContent).toContain('maker/a-model')
  expect(page.panel().textContent).toContain(LAB_WORDS.realWait(2.34))
  expect(blocks()).toContain('Say\n"5"')
  expect(blocks()).toContain('{\n  "a": [\n    1\n  ]\n}')
  await act(async () => named(LAB_WORDS.exactText)!.click())
  expect(blocks()).toContain('{"a":[1]}')

  await act(async () => row(2, 'large').click())
  expect(page.panel().textContent).toContain('It was cut off.')
  expect(blocks()).toContain('half')
})

it('keeps an opened call open as its reply comes and the function returns', async () => {
  const page = await render(SINGLE)
  answer()
  texts = { c1: { prompt: 'why?', expects: null, reply: null, real_seconds: null } }
  called('working', made('c1', { state: 'waiting', input_tokens: null, output_tokens: null }))
  await tellAll()
  await page.open('worker-a')
  await act(async () => row(1, 'small').click())
  expect(row(1, 'small').textContent).toContain(LAB_WORDS.callState.waiting)
  expect(page.panel().textContent).toContain('why?')

  texts = { c1: { prompt: 'why?', expects: null, reply: 'because', real_seconds: 1 } }
  called('finished', made('c1'))
  await tellAll()
  expect(page.panel().textContent).toContain('because')
})

it('shows the calls of a cancelled function, and the tokens they report late', async () => {
  const page = await render(SINGLE)
  answer()
  const call = made('c1', { state: 'unanswered', input_tokens: null, output_tokens: null })
  called('cancelled', call)
  await tellAll()
  await page.open('worker-a')
  expect(page.panel().textContent).toContain(LAB_WORDS.stopped)
  expect(row(1, 'small').textContent).toContain(LAB_WORDS.callState.unanswered)
  called('cancelled', { ...call, input_tokens: 7, output_tokens: 9 })
  await tellAll()
  expect(row(1, 'small').textContent).toContain(LAB_WORDS.tokens(7, 9))
})

it('shows a long text from its start, and whole on a press', async () => {
  const page = await render(SINGLE)
  answer()
  texts = { c1: { prompt: 'x'.repeat(20_001), expects: null, reply: '', real_seconds: 1 } }
  called('finished', made('c1'))
  await tellAll()
  await page.open('worker-a')
  await act(async () => row(1, 'small').click())
  const longest = () => Math.max(...[...page.panel().querySelectorAll('pre')].map((each) => each.textContent!.length))
  expect(longest()).toBe(20_000)
  await act(async () => named(LAB_WORDS.showAll(20_001))!.click())
  expect(longest()).toBe(20_001)
})

it('reads a text holding JSON apart from an object, and keeps the quotes of "5"', async () => {
  const page = await render(SINGLE, { text: '{"a": "b"}' })
  await page.send()
  await page.open('worker-a')
  const inputs = () => page.panel().querySelector('dl')!.textContent
  expect(inputs()).toContain('"a": "b"')
  expect(inputs()).toContain(LAB_WORDS.jsonText)
  await page.type('5')
  await page.send()
  await page.open('worker-a')
  expect(inputs()).toContain('"5"')
  expect(inputs()).not.toContain(LAB_WORDS.jsonText)
})

const CALLS = (tier: string) => `from lab import call_model\ndef f(text):\n    return call_model(text, tier="${tier}").text`
const models = () => [...document.querySelectorAll<HTMLElement>('[data-model]')]

it('shows a model under the function whose applied code calls it, before any request', async () => {
  const page = await render({ ...CHAIN, workers: { a: CALLS('large'), b: 'def f(from_a): ...' } })
  expect(models().map((each) => each.dataset.model)).toEqual(['a large'])
  expect(page.part('worker-a').getAttribute('aria-label')).toContain(LAB_WORDS.uses(['large']))
  expect(page.part('worker-b').getAttribute('aria-label')).not.toContain('model')
  // a press on the model opens its function
  await act(async () => models()[0].click())
  expect(page.panel().textContent).toContain(say.worker('a'))
})

it('takes the model away once code without the call is applied', async () => {
  const page = await render({ ...SINGLE, workers: { a: CALLS('small') } })
  await page.open('worker-a')
  await page.edit(0)
  expect(models()).toHaveLength(1)
  await click(LAB_WORDS.apply)
  expect(account.workers[0].code).toBe('edited')
  expect(models()).toHaveLength(0)
})

it('shows the goal until it is folded, and keeps the fold for that lab', async () => {
  about = { ...OPEN, goal: 'Every answer comes from the report.', requirements: ['A quote supports it.', 'Or null.'] }
  const goal = (page: Awaited<ReturnType<typeof render>>) => page.host.querySelector(`section[aria-label=${LAB_WORDS.goal}]`)!
  const page = await render(SINGLE)
  expect(goal(page).textContent).toContain('Try things.')
  expect([...goal(page).querySelectorAll('li')].map((each) => each.textContent)).toEqual(about.requirements)
  await act(async () => goal(page).querySelector('button')!.click())
  expect(goal(page).textContent).toBe(`${LAB_WORDS.goal}Every answer comes from the report.`)
  await cleanup()
  const again = goal(await render(SINGLE, undefined, true))
  expect(again.querySelector('button')!.getAttribute('aria-expanded')).toBe('false')
  expect(goalFolded('l2')).toBe(false)
})

it('shows no goal in an open lab, or once the scenario is gone', async () => {
  for (const none of [OPEN, null]) {
    about = none
    const page = await render(SINGLE)
    expect(page.host.querySelector(`section[aria-label=${LAB_WORDS.goal}]`)).toBeNull()
    await cleanup()
  }
})

const QUOTE = 'A quote supports it.'
const ASKED = { ...OPEN, goal: 'Every answer comes from the report.', requirements: [QUOTE], has_cases: true }
const goalOf = (page: Awaited<ReturnType<typeof render>>) => page.host.querySelector(`section[aria-label=${LAB_WORDS.goal}]`)!
// a check after `cases` of its ten, `wrong` of them wrong
function checking(cases: number, wrong: number, state: LabCheck['state'] = 'running', more: Partial<LabCheck> = {}): LabCheck {
  return {
    id: 'k1', created_at: '2027-01-15T08:00:00Z', state, stopped: null, started: 3, ended: state === 'running' ? null : 33, outdated: false, finished: state === 'passed',
    right: cases - wrong, needed: 9, total: 10, requirements: [{ text: QUOTE, cases: wrong, most: null }],
    cases: Array.from({ length: cases }, (_, at) => ({
      request_id: `c${at}`, asked: [`question ${at + 1}`], right: at >= wrong, missed: at < wrong ? [0] : [], quotes: {}, failure: null, expected: null,
      called_large: false, simulated_seconds: 3, tokens: {},
    })),
    ...more,
  }
}
const { check: CHECK } = LAB_WORDS

it('applies the open function and checks the lab, though an input is no JSON', async () => {
  about = ASKED
  const page = await render(SINGLE, { text: 3 })
  await page.type('{')
  await page.open('worker-a')
  await page.edit(0)
  const post = api.POST.getMockImplementation()!
  api.POST.mockImplementation(async (path: string, asked: never) => {
    if (!path.endsWith('/checks')) return post(path, asked)
    expect(account.workers[0].code).toBe('edited')
    verified = checking(0, 0)
    return { data: verified, response: { status: 200 } }
  })
  named(CHECK.start)!.focus()
  await click(CHECK.start)
  expect(goalOf(page).textContent).toContain(CHECK.running(0, 10, 0))
  expect(named(LAB_WORDS.send)).toBeUndefined()
  expect(document.activeElement).toBe(named(LAB_WORDS.cancel))
})

it('follows a check to its verdict, folded too, and after a reload', async () => {
  about = ASKED
  const page = await render(SINGLE)
  verified = checking(4, 1)
  await tellAll()
  expect(page.strip().textContent).toContain(CHECK.working)
  expect(goalOf(page).textContent).toContain(CHECK.missed(1))

  verified = checking(10, 2, 'failed')
  await tellAll()
  await act(async () => goalOf(page).querySelector('button')!.click())
  expect(goalOf(page).textContent).toContain(CHECK.failed(8, 10))
  await cleanup()
  const again = await render(SINGLE, undefined, true)
  expect(goalOf(again).textContent).toContain(CHECK.failed(8, 10))
  await act(async () => goalOf(again).querySelector('button')!.click())
  expect(goalOf(again).textContent).toContain(CHECK.missed(2))
  expect(named(LAB_WORDS.send)).toBeDefined()
})

it('says why there is no verdict, and that a verdict is about an earlier system', async () => {
  about = ASKED
  const page = await render(SINGLE)
  verified = checking(3, 1, 'no_verdict', { stopped: 'provider' })
  await tellAll()
  expect(goalOf(page).textContent).toContain(CHECK.stopped.provider)
  expect(goalOf(page).textContent).not.toContain(CHECK.missed(1))
  verified = checking(10, 0, 'passed', { id: 'k2', outdated: true })
  await tellAll()
  expect(goalOf(page).textContent).toContain(CHECK.outdated)
})

it('cancels and fast-forwards the whole check', async () => {
  about = ASKED
  await render(SINGLE)
  verified = checking(2, 0)
  starts()
  await tellAll()
  const asked: string[] = []
  api.POST.mockImplementation(async (path: string, { params }: { params: { path: { check_id: string } } }) => {
    asked.push(`${path.split('/').at(-1)} ${params.path.check_id}`)
    if (path.endsWith('/cancel')) verified = checking(2, 0, 'no_verdict', { stopped: 'cancelled' })
    recorded = { ...recorded!, state: 'cancelled' }
    return { data: verified, response: { status: 200 } }
  })
  await click(LAB_WORDS.fastForward)
  await click(LAB_WORDS.cancel)
  await tellAll()
  expect(asked).toEqual(['fast-forward k1', 'cancel k1'])
  expect(named(LAB_WORDS.send)).toBeDefined()
})

it('asks before applying code during a check, and applies it on a yes', async () => {
  about = ASKED
  const page = await render(SINGLE)
  verified = checking(2, 0)
  await tellAll()
  await page.open('worker-a')
  await page.edit(0)
  const answer = (text: string) =>
    act(async () => [...document.querySelectorAll<HTMLElement>('[role=alertdialog] button')].find((each) => each.textContent === text)!.click())
  await click(LAB_WORDS.apply)
  await answer(CHECK.ends.stay)
  expect(account.workers[0].code).toBe('code of a')
  await click(LAB_WORDS.apply)
  await answer(CHECK.ends.go)
  expect(account.workers[0].code).toBe('edited')
  expect(document.querySelector('[role=alertdialog]')).toBeNull()
})

it('marks no input as edited for a check that sent its own', async () => {
  about = ASKED
  const page = await render(SINGLE)
  await page.send()
  recorded = { ...recorded!, id: 'c9', started: 30, inputs: { text: 'of a case' } }
  verified = checking(10, 0, 'passed')
  await tellAll()
  expect(page.part('input-text').getAttribute('aria-label')).not.toContain(LAB_WORDS.edited.input)
})

it('offers no check where the lab has no cases', async () => {
  about = { ...ASKED, has_cases: false }
  await render(SINGLE)
  expect(named(CHECK.start)).toBeUndefined()
})

// a lab whose latest request is the last case of an ended check
async function afterCheck(more: Partial<LabCheck> = {}) {
  about = ASKED
  const page = await render(SINGLE)
  await page.send()
  const whole = recorded!
  ofCase = (id) => ({ ...whole, id, inputs: { text: `question of ${id}` }, output: `answer of ${id}` })
  recorded = { ...ofCase('c9'), started: 30 }
  verified = checking(10, 2, 'failed', more)
  await tellAll()
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(async () => {})
  const rows = () => [...page.panel().querySelectorAll<HTMLElement>('ol button[aria-expanded]')]
  return { page, rows, open: (at: number) => act(async () => rows()[at].click()) }
}

it('opens a wrong case under its row, and its own inputs from there', async () => {
  const { page, rows, open } = await afterCheck()
  expect(rows()[0].textContent).toBe('1question 1wrong')
  expect(page.strip().textContent).toContain(CHECK.answer(10))
  const expected = { value: '7.3 bar', quote: { quote_with: '7.3 bar', from: 'report' } }
  verified = { ...verified!, cases: verified!.cases.map((each) => (each.right ? each : { ...each, expected, quotes: { quote: 'not_exact' } })) }
  await tellAll()
  await open(0)
  for (const each of ['answer of c0', 'value: 7.3 bar', `quote: ${CHECK.quoteWith('7.3 bar', 'report')}`, CHECK.quotes.not_exact('report'), QUOTE])
    expect(page.panel().textContent).toContain(each)
  expect(page.strip().textContent).toContain(CHECK.answer(1))
  await page.open('input-text')
  expect(page.panel().textContent).toContain('question of c0')
  expect(page.panel().querySelector('textarea')).toBeNull()

  await click(CHECK.back(1))
  expect(document.activeElement).toBe(rows()[0])
  await open(0)
  expect(rows()[0].getAttribute('aria-expanded')).toBe('false')
  await page.open('input-text')
  expect(page.panel().querySelector('textarea')!.value).toBe('hello')
})

it('gives no expected answer for a right case', async () => {
  const { page, open } = await afterCheck()
  await open(5)
  expect(page.panel().textContent).toContain('answer of c5')
  expect(page.panel().textContent).not.toContain(CHECK.expected)
})

it('draws a new request beside the open case, and closes it for a new check', async () => {
  const { page, rows, open } = await afterCheck()
  const opened = () => rows().filter((each) => each.getAttribute('aria-expanded') === 'true')
  await open(0)
  recorded = { ...recorded!, id: 'r9', created_at: '2027-02-01T08:00:00Z', started: 40 }
  await tellAll()
  expect(opened()).toEqual([rows()[0]])
  expect(page.panel().textContent).toContain('answer of c0')
  expect(page.strip().textContent).not.toContain(CHECK.answer(1))
  await open(1)
  expect(opened()).toEqual([rows()[1]])
  expect(page.strip().textContent).toContain(CHECK.answer(2))
  verified = checking(0, 0, 'running', { id: 'k2', created_at: '2027-02-01T09:00:00Z' })
  await tellAll()
  expect(rows()).toEqual([])
  expect(page.panel().textContent).toContain(CHECK.running(0, 10, 0))
})

it('keeps an open part as a check ends, and returns to the report from the verdict', async () => {
  const { page, rows } = await afterCheck()
  await page.open('worker-a')
  verified = checking(10, 3, 'failed', { id: 'k2', created_at: '2027-02-01T09:00:00Z' })
  await tellAll()
  expect(rows()).toEqual([])
  await click(CHECK.failed(7, 10))
  expect(rows()).toHaveLength(10)
  expect(document.activeElement?.textContent).toContain(CHECK.report)
})

it('marks the cases that called the large model where the goal limits it', async () => {
  const limit = { requirements: [{ text: QUOTE, cases: 6, most: 5 }] }
  const cases = checking(10, 0).cases.map((each, at) => ({ ...each, called_large: at === 3 }))
  const { rows } = await afterCheck({ ...limit, cases })
  expect(rows().map((each) => each.textContent!.includes(CHECK.calledLarge)).indexOf(true)).toBe(3)
})

it('sends an open case again with the code left open, and undoes its inputs', async () => {
  const { page, rows, open } = await afterCheck()
  await page.open('worker-a')
  await page.edit(0)
  await click(CHECK.failed(8, 10))
  await open(0)
  const again = recorded!
  await click(CHECK.again)
  expect(account.workers[0].code).toBe('edited')
  expect(account.inputs[0].text).toBe('question of c0')
  expect(recorded).not.toBe(again)
  expect(page.strip().textContent).toContain('edited(question of c0)')
  expect(rows()[0].getAttribute('aria-expanded')).toBe('true')
  expect(page.panel().textContent).toContain(CHECK.answered)

  const typed = () => page.panel().querySelector('textarea')!.value
  await page.open('input-text')
  expect(typed()).toBe('question of c0')
  await act(async () => page.host.querySelector<HTMLElement>(`[aria-label="${LAB_WORDS.undoes('inputs')}"]`)!.click())
  expect(typed()).toBe('hello')
})

it('keeps an input typed in since, over the undo of a case sent again', async () => {
  const { page, open } = await afterCheck()
  await open(0)
  await click(CHECK.again)
  await page.type('newer')
  await act(async () => page.host.querySelector<HTMLElement>(`[aria-label="${LAB_WORDS.undoes('inputs')}"]`)!.click())
  expect(page.panel().querySelector('textarea')!.value).toBe('newer')
})

it('sends no case again while a request runs', async () => {
  const { open } = await afterCheck()
  await open(0)
  recorded = { ...begun(recorded!), id: 'r9', created_at: '2027-02-01T08:00:00Z' }
  await tellAll()
  expect((named(CHECK.again) as HTMLButtonElement).disabled).toBe(true)
})

it('marks a finished challenge for good, folded too, and starts the next one', async () => {
  about = ASKED
  const next = { ...ASKED, id: 'next', title: 'Next one', type: 'challenge' }
  offers = { scenarios: [{ ...ASKED, type: 'challenge' }, next, OPEN], labs: [{ id: 'l1', scenario: ASKED, finished: true }] }
  const page = await render(SINGLE)
  verified = checking(10, 2, 'failed')
  await tellAll()
  expect(goalOf(page).textContent).not.toContain(LAB_START.finished)
  verified = checking(10, 0, 'passed', { id: 'k2' })
  await tellAll()
  expect(goalOf(page).textContent).toContain(`${LAB_START.reached} ${LAB_START.next}: Next one`)

  verified = checking(10, 3, 'failed', { id: 'k3', finished: true })
  await tellAll()
  expect(goalOf(page).textContent).toContain(LAB_START.reached)
  await act(async () => goalOf(page).querySelector('button')!.click())
  expect(goalOf(page).textContent).not.toContain(LAB_START.reached)
  expect(goalOf(page).textContent).toContain(LAB_START.finished)
  await act(async () => goalOf(page).querySelector('button')!.click())

  api.POST.mockResolvedValue({ data: { id: 'l2' } })
  await act(async () => goalOf(page).querySelector<HTMLElement>('[aria-label="Start: Next one"]')!.click())
  expect(api.POST.mock.lastCall![1].body.scenario).toBe('next')
  expect(page.host.querySelector('output')!.textContent).toBe('/ai-engineering/lab/l2')
})
