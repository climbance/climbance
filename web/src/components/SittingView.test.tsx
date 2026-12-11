// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import { SittingView } from '@/components/SittingView'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))
vi.mock('@/components/CodeEditor', () => ({ CodeEditor: () => null }))
vi.mock('@/knowledge/context', () => ({ useKnowledge: () => ({ user: 'learner' }) }))

const problem = {
  problem_id: 'problem', slug: 'binary-search-problem', title: 'Binary search problem',
  difficulty: 'medium' as const, attempt_count: 0, solved_count: 0, last_attempt_at: null, retired: false,
  techniques: ['binary-search', 'binary-search-tree', 'binary-tree'],
}
const sitting = { id: 'sitting', problem_id: 'problem', ended_at: null }
const attempt = { id: 'attempt', code: 'return 42', sitting_id: null, finished_at: '2026-12-05T10:00:00Z' }
const unclaimed = '/api/sittings/{sitting_id}/unclaimed'
const submit = '/api/problems/{problem_id}/submissions'
const claim = '/api/attempts/{attempt_id}/claims'

// a press's own words, without the shortcut it shows
function words(button: Element) {
  const copy = button.cloneNode(true) as Element
  copy.querySelectorAll('kbd').forEach((one) => one.remove())
  return copy.textContent
}

function click(label: string, area: ParentNode = document.body) {
  const button = Array.from(area.querySelectorAll('button')).find((one) => words(one) === label)
  if (!button) throw new Error(`Missing button: ${label}`)
  return act(async () => button.click())
}

it.each([false, true])('hides the assisted entry, and reads an old regular sitting link as the problem, link=%s', async (linked) => {
  api.GET.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case '/api/problems/{problem_id}/statement':
        return { data: { title: 'A problem', statement: 'The statement', timer: null, elapsed_sec: null } }
      case '/api/sittings/{sitting_id}':
        return { data: { title: 'A problem', statement: 'The statement', last: null,
          sitting: { ...sitting, ended_at: '2026-12-04T10:00:00Z', assistance: null } } }
      case '/api/cards':
        return { data: [{ slug: 'binary-search', technique: 'binary-search', title: 'Binary search' }] }
      case '/api/problems/{problem_id}/carry':
        return { data: {} }
      default:
        return { error: 'No facts for this problem' }
    }
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // a phone's width, where the panes switch by tabs rather than resize
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () => root.render(
      <MemoryRouter initialEntries={[linked ? '/?sitting=sitting' : '/']}>
        <SittingView problem={problem} drilled={null} card={null} from={{ kind: 'board' }} />
      </MemoryRouter>,
    ))
    const links = Array.from(host.querySelectorAll('ul[aria-label="Techniques"] a'))
    expect(links.map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Binary search', '/algorithms/techniques/binary-search'],
      ['Binary search tree', '/algorithms/techniques/binary-search-tree'],
      ['Binary tree', '/algorithms/techniques/binary-tree'],
    ])
    expect(host.querySelector('details a[href="/algorithms/cards/binary-search"]')).toBeTruthy()
    const buttons = Array.from(host.querySelectorAll('button'))
    const submitButton = buttons.find(button => words(button) === 'Submit')
    expect(submitButton?.disabled).toBe(false)
    expect(host.textContent).not.toContain('This session has ended')
    const codePanel = host.querySelector('#pane-Code')
    await click('Code', host)
    expect(host.querySelector('[aria-controls="pane-Code"]')?.getAttribute('aria-selected')).toBe('true')
    await click('Problem', host)
    expect(host.querySelector('#pane-Code')).toBe(codePanel)
    expect(buttons.some(button => button.textContent === 'Start assisted sitting')).toBe(false)
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it.each([false, true])('shows the submitted code and verdict without a review action, solved=%s', async (solved) => {
  const submission = {
    attempt: { ...attempt, solved },
    verification: { results: [] },
    failure: null,
  }
  api.GET.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case '/api/problems/{problem_id}/statement':
        return { data: { title: 'A problem', statement: 'The statement', timer: null, elapsed_sec: null } }
      case '/api/problems/{problem_id}/carry':
        return { data: {} }
      case '/api/attempts/{attempt_id}':
        return { data: { attempt: submission.attempt, verification: submission.verification,
          failure: null, current: true, reviewed: false, techniques: ['heap'],
          modes: solved ? ['none'] : ['syntax'] } }
      default:
        return { error: 'No facts for this problem' }
    }
  })
  api.POST.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case submit:
        return { data: submission }
      default:
        throw new Error(`Unexpected POST: ${path}`)
    }
  })

  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () => root.render(
      <MemoryRouter initialEntries={['/']}>
        <SittingView problem={problem} drilled="heap" card={null} from={{ kind: 'board' }} />
      </MemoryRouter>,
    ))
    await click('Submit')
    expect(host.textContent).not.toContain('End session')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(api.GET).not.toHaveBeenCalledWith(unclaimed, expect.anything())

    expect(host.querySelector('[role="tab"][aria-selected="true"]')?.textContent)
      .toBe(solved ? 'Solved' : 'Not solved')
    expect(host.textContent).toContain(attempt.code)
    expect(Array.from(host.querySelectorAll('button')).map((button) => button.textContent)).not.toContain('Review')
    expect(api.POST).not.toHaveBeenCalledWith(claim, expect.anything())
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('runs the samples, then a case as the learner edited it', async () => {
  const testRuns = '/api/problems/{problem_id}/test-runs'
  api.GET.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case '/api/problems/{problem_id}/statement':
        return { data: { timer: null, elapsed_sec: null, title: 'A problem', statement: 'The statement',
          signature: 'def solve(nums: list[int], target: int) -> int:', samples: [[[2, 7], 9]] } }
      case '/api/problems/{problem_id}/carry':
        return { data: {} }
      default:
        return { error: 'No facts for this problem' }
    }
  })
  api.POST.mockReset().mockImplementation(async (path: string, init: { body: { cases: unknown[][] } }) => {
    if (path !== testRuns) throw new Error(`Unexpected POST: ${path}`)
    return { data: { run: { id: `r${api.POST.mock.calls.length}` }, cases: init.body.cases.map((args) => ({
      case_id: null, args, expected: 1, reference: 'returned', outcome: 'passed', returned: 1,
      error: null, elapsed_ms: 1 })) } }
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  localStorage.clear()
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () => root.render(
      <MemoryRouter initialEntries={['/']}>
        <SittingView problem={problem} drilled={null} card={null} from={{ kind: 'board' }} />
      </MemoryRouter>,
    ))
    expect(host.textContent).toContain('nums = [2,7], target = 9')
    await click('Run')
    expect(api.POST).toHaveBeenLastCalledWith(testRuns, expect.objectContaining({
      body: expect.objectContaining({ cases: [[[2, 7], 9]] }),
    }))
    expect(host.textContent).toContain('1 of 1 passed')

    await click('Cases')
    await click('Case 1nums = [2,7], target = 9')
    expect(host.querySelector('label[for="case-0-0"]')?.textContent).toBe('nums =')
    const target = host.querySelector<HTMLTextAreaElement>('#case-0-1')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(target, '10')
      target.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click('Run')
    expect(api.POST).toHaveBeenLastCalledWith(testRuns, expect.objectContaining({
      body: expect.objectContaining({ cases: [[[2, 7], 10]] }),
    }))
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('shows a pending row per case on a first run, and keeps the last run dimmed on the next', async () => {
  /** The explanation never stands in for a running run, and a re-run hides no result it will replace. */
  const testRuns = '/api/problems/{problem_id}/test-runs'
  api.GET.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case '/api/problems/{problem_id}/statement':
        return { data: { timer: null, elapsed_sec: null, title: 'A problem', statement: 'The statement',
          signature: 'def solve(nums: list[int]) -> int:', samples: [[[1]], [[2]]] } }
      case '/api/problems/{problem_id}/carry':
        return { data: {} }
      default:
        return { error: 'No facts for this problem' }
    }
  })
  let answer: () => void = () => {}
  api.POST.mockReset().mockImplementation((path: string, init: { body: { cases: unknown[][] } }) => {
    if (path !== testRuns) throw new Error(`Unexpected POST: ${path}`)
    const data = { run: { id: `r${api.POST.mock.calls.length}` }, cases: init.body.cases.map((args) => ({
      case_id: null, args, expected: 1, reference: 'returned', outcome: 'passed', returned: 1,
      error: null, elapsed_ms: 1 })) }
    return new Promise((resolve) => { answer = () => resolve({ data }) })
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  localStorage.clear()
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () => root.render(
      <MemoryRouter initialEntries={['/']}>
        <SittingView problem={problem} drilled={null} card={null} from={{ kind: 'board' }} />
      </MemoryRouter>,
    ))
    await click('Run')
    const pending = host.querySelector('ol[aria-busy]')
    expect(pending?.textContent).toBe('running…Case 1running…Case 2')
    expect(host.textContent).not.toContain('Run tries your code')
    await act(async () => answer())
    expect(host.querySelector('ol[aria-busy]')).toBeNull()
    expect(host.querySelector('[inert]')).toBeNull()

    await click('Run')
    const stale = host.querySelector('[inert]')
    expect(stale?.textContent).toContain('Case 2')
    expect(host.querySelector('ol[aria-busy]')).toBeNull()
    await act(async () => answer())
    expect(host.querySelector('[inert]')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('runs the timer only on its press, and stops it back to Start', async () => {
  const timer = { id: 't1', problem_id: 'problem', started_at: '2026-12-06T10:00:00Z', stopped_at: null, pauses: [] }
  api.GET.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case '/api/problems/{problem_id}/statement':
        return { data: { title: 'A problem', statement: 'The statement', timer: null, elapsed_sec: null } }
      case '/api/problems/{problem_id}/carry':
        return { data: {} }
      default:
        return { error: 'No facts for this problem' }
    }
  })
  api.POST.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case '/api/problems/{problem_id}/timer':
        return { data: { timer, elapsed_sec: 0 } }
      case '/api/timers/{timer_id}/stop':
        return { data: { timer: { ...timer, stopped_at: '2026-12-06T10:05:00Z' }, elapsed_sec: 300 } }
      default:
        throw new Error(`Unexpected POST: ${path}`)
    }
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const labels = () => Array.from(host.querySelectorAll('button')).map((one) => one.textContent)
  try {
    await act(async () => root.render(
      <MemoryRouter initialEntries={['/']}>
        <SittingView problem={problem} drilled={null} card={null} from={{ kind: 'board' }} />
      </MemoryRouter>,
    ))
    expect(api.POST).not.toHaveBeenCalled()
    expect(labels()).toContain('Start timer')
    await click('Start timer', host)
    expect(labels()).not.toContain('Start timer')
    const clock = host.querySelector<HTMLButtonElement>('button[aria-label="The timer is running"]')!
    expect(clock).toBeTruthy()
    // the clock's menu holds the timer's other presses
    await act(async () => {
      clock.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    const items = () => Array.from(document.querySelectorAll('[role="menuitem"]'))
    expect(items().map((one) => one.textContent)).toEqual(['Pause timer', 'Stop timer'])
    await act(async () => (items()[1] as HTMLElement).click())
    expect(labels()).toContain('Start timer')
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it.each(['Run', 'Submit'])('keeps %s labelled while it runs, and says in the strip what runs', async (pressed) => {
  let answer: (value: unknown) => void = () => {}
  // the cases an earlier test edited, which the browser keeps per problem
  localStorage.clear()
  api.GET.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case '/api/problems/{problem_id}/statement':
        return { data: { title: 'A problem', statement: 'The statement', timer: null, elapsed_sec: null,
          samples: [[1], [2], [3]], cases: 24 } }
      case '/api/problems/{problem_id}/carry':
        return { data: {} }
      default:
        return { error: 'No facts for this problem' }
    }
  })
  api.POST.mockReset().mockImplementation(() => new Promise((resolve) => (answer = resolve)))

  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const press = (label: string) =>
    Array.from(host.querySelectorAll('button')).find((one) => words(one) === label)!
  try {
    await act(async () => root.render(
      <MemoryRouter initialEntries={['/']}>
        <SittingView problem={problem} drilled={null} card={null} from={{ kind: 'board' }} />
      </MemoryRouter>,
    ))
    const label = press(pressed).textContent
    await click(pressed, host)

    expect(press(pressed).getAttribute('aria-busy')).toBe('true')
    expect(press(pressed).textContent).toBe(label)
    expect([press('Run').disabled, press('Submit').disabled]).toEqual([true, true])
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toBe(
      pressed === 'Run' ? 'Running 3 cases…' : 'Submitting… running all 24 cases',
    )

    await act(async () =>
      answer(
        pressed === 'Run'
          ? { data: { run: { id: 'run' }, cases: [{ args: [1], expected: 2, returned: 2, outcome: 'passed', reference: null }] } }
          : { data: { attempt: { ...attempt, solved: false }, failure: null,
              verification: { results: [{ case_id: 'a', outcome: 'passed' }, { case_id: 'b', outcome: 'wrong' }] } } },
      ),
    )
    expect(press(pressed).hasAttribute('aria-busy')).toBe(false)
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toContain(
      pressed === 'Run' ? '1 of 1 passed' : 'Not solved: 1 of 2 cases passed',
    )
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
