// @vitest-environment happy-dom
import { duration, loadingLine, OF, PROBLEM_RETIRED } from '@climb/core'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { ProblemPage } from '@/pages/ProblemPage'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))
vi.mock('@/components/CodeEditor', () => ({ CodeEditor: () => null }))
vi.mock('@/components/AccountMenu', () => ({ AccountMenu: () => null }))
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => null }))
vi.mock('@/knowledge/context', () => ({ useKnowledge: () => ({ user: 'u-4f9c2a' }) }))

const RECORD = '/api/problems/{problem_id}'
const STATEMENT = '/api/problems/{problem_id}/statement'
const CARRY = '/api/problems/{problem_id}/carry'
const SUBMISSIONS = '/api/problems/{problem_id}/submissions'
const id = '1234567890abcdef1234567890abcdef'
const record = {
  problem_id: id, slug: 'harbour-crane-shifts', title: 'Harbour Crane Shifts',
  retired: false, difficulty: 'medium', attempt_count: 0, techniques: [],
}
const never = new Promise<never>(() => {})

function Address() {
  const { pathname, search, hash } = useLocation()
  return <span data-navigation={useNavigationType()}>{pathname + search + hash}</span>
}

async function render(answers: Record<string, unknown>, query = '', address = record.slug) {
  api.GET.mockReset().mockImplementation(async (path: string) =>
    path in answers ? answers[path] : { error: `Unexpected GET: ${path}` },
  )
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(
    <MemoryRouter initialEntries={['/algorithms/problems/' + address + query]}>
      <Address />
      <Routes><Route path="algorithms/problems/:problemSlug" element={<ProblemPage />} /></Routes>
    </MemoryRouter>,
  ))
  // the sitting's own code is a chunk of its own, asked for by the first render
  await act(async () => vi.dynamicImportSettled())
  cleanup = () => act(async () => root.unmount())
  return host
}
let cleanup = async () => {}
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

const asked = () => api.GET.mock.calls.map(([path]) => path)
const recordReads = () => api.GET.mock.calls
  .filter(([path]) => path === RECORD)
  .map(([, options]) => options.params.path.problem_id)
const submit = (host: HTMLElement) =>
  Array.from(host.querySelectorAll('button')).find((one) => one.textContent?.startsWith('Submit'))

it('waits for the slug to resolve before starting ID-based reads', async () => {
  const host = await render({ [RECORD]: never, [STATEMENT]: never, [CARRY]: never })
  // the toolbar reads the account, which waits for no record
  expect(asked().filter((path) => path !== '/api/me')).toEqual([RECORD])
  expect(host.querySelector('[role="status"]')?.textContent).toBe(loadingLine(OF.problem))
})

it('leaves an existing ID link in place without redirecting', async () => {
  const host = await render({ [RECORD]: { data: record }, [STATEMENT]: never, [CARRY]: never }, '', id)
  expect(host.querySelector('[data-navigation="POP"]')?.textContent).toBe('/algorithms/problems/' + id)
})

it('opens a slug with its stored history and preserves the full URL context', async () => {
  const context = '?from=problems&list=q%3Dcrane%26page%3D2&technique=sorting#examples'
  const host = await render({
    [RECORD]: { data: record },
    [STATEMENT]: { data: { title: record.title, statement: 'Count the shifts.', timer: null, elapsed_sec: null } },
    [CARRY]: { data: {} },
    [SUBMISSIONS]: { data: [{
      attempt_id: 'a1', solved: true, finished_at: '2026-12-11T12:00:00Z', time_to_solve_sec: 46, passed: 3, cases: 3,
    }] },
  }, context)
  const url = host.querySelector('[data-navigation]')!
  expect(url.textContent).toBe('/algorithms/problems/' + record.slug + context)
  expect(url.getAttribute('data-navigation')).toBe('POP')
  expect(recordReads()).toEqual([record.slug])
  for (const endpoint of [STATEMENT, CARRY, SUBMISSIONS]) {
    const reads = api.GET.mock.calls.filter(([path]) => path === endpoint)
    expect(reads.map(([, options]) => options.params.path.problem_id)).toEqual([id])
  }
  const history = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
    .find((tab) => tab.textContent === 'Submissions')!
  await act(async () => history.click())
  expect(host.textContent).toContain('3 / 3 cases passed')
})

it('preserves the card, sitting and fragment when a saved sitting fails to load', async () => {
  const context = '?sitting=saved&card=windows#code'
  const host = await render({
    [RECORD]: { data: record },
    [CARRY]: { data: {} },
    '/api/cards/{slug}': { data: { card: { title: 'Windows', technique: 'sorting' }, rungs: [] } },
    '/api/sittings/{sitting_id}': { error: 'Unable to load this sitting' },
  }, context)
  expect(host.querySelector('[data-navigation]')?.textContent).toBe('/algorithms/problems/' + record.slug + context)
  expect(host.textContent).toContain('Unable to load this sitting')
  expect(asked()).not.toContain(STATEMENT)
})

it('drops only the obsolete regular sitting parameter on a slug link', async () => {
  const host = await render({
    [RECORD]: { data: record },
    [CARRY]: { data: {} },
    [STATEMENT]: { data: { title: record.title, statement: 'Count the shifts.', timer: null, elapsed_sec: null } },
    '/api/sittings/{sitting_id}': { data: { sitting: { problem_id: id, assistance: null } } },
  }, '?sitting=old&technique=sorting#examples')
  expect(host.querySelector('[data-navigation]')?.textContent).toBe(
    '/algorithms/problems/' + record.slug + '?technique=sorting#examples',
  )
  expect(host.textContent).toContain('Count the shifts.')
})

it('draws the sitting’s frame, with nothing to press, while its reads are out', async () => {
  const host = await render({
    [RECORD]: never,
    [STATEMENT]: { data: { title: record.title, statement: 'Count the shifts.', timer: null, elapsed_sec: null } },
    [CARRY]: { data: {} },
  })
  expect(Array.from(host.querySelectorAll('[role="tab"]')).map((one) => one.textContent)).toEqual(
    expect.arrayContaining(['Problem', 'Submissions']),
  )
  expect(submit(host)?.disabled).toBe(true)
  expect(host.querySelector('[data-placeholder]')).not.toBeNull()
  expect(host.querySelector('[inert]')).not.toBeNull()
  expect(host.textContent).not.toContain('Count the shifts.')
})

it('opens the sitting once the record, the statement and the carry answer', async () => {
  const host = await render({
    [RECORD]: { data: record },
    [STATEMENT]: { data: { title: record.title, statement: 'Count the shifts.', timer: null, elapsed_sec: null } },
    [CARRY]: { data: {} },
  })
  expect(host.textContent).toContain('Count the shifts.')
  expect(submit(host)?.disabled).toBe(false)
  expect(host.querySelector('[role="status"]')).toBeNull()
  expect(host.querySelector('[data-placeholder]')).toBeNull()
})

it('keeps the Problem tab mounted across tab switches and refreshes its counts on submit', async () => {
  const answers: Record<string, unknown> = {
    [RECORD]: { data: record },
    [STATEMENT]: { data: { title: record.title, statement: 'Count the shifts.', timer: null, elapsed_sec: null } },
    [CARRY]: { data: {} },
    [SUBMISSIONS]: { data: [] },
    '/api/cards': { data: [] },
  }
  const host = await render(answers)
  const tablist = host.querySelector('[role="tablist"][aria-label="Problem"]')!
  const tab = (label: string) => Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
    .find((one) => one.textContent === label)!
  const pane = tablist.parentElement!
  const visiblePanel = () => pane.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')!
  const problem = visiblePanel()
  expect(problem.textContent).toContain('never attempted')
  problem.scrollTop = 120
  const initialReads = asked()
  expect(recordReads()).toEqual([record.slug])

  await act(async () => tab('Submissions').click())
  expect(problem.hidden).toBe(true)
  expect(visiblePanel().textContent).toContain('No submissions yet.')
  await act(async () => tab('Problem').click())
  expect(visiblePanel()).toBe(problem)
  expect(problem.scrollTop).toBe(120)
  expect(problem.textContent).toContain('Count the shifts.')
  expect(problem.textContent).toContain('never attempted')
  expect(asked()).toEqual(initialReads)

  await act(async () => tab('Submissions').click())
  answers[RECORD] = { data: { ...record, attempt_count: 1, solved_count: 0, last_attempt_at: new Date().toISOString() } }
  api.POST.mockResolvedValueOnce({ data: { attempt: { id: 'a1', solved: false }, verification: { results: [] }, failure: null } })
  await act(async () => submit(host)!.click())
  expect(recordReads()).toEqual([record.slug, record.slug])
  expect(asked().slice(initialReads.length)).toEqual(expect.arrayContaining([RECORD, SUBMISSIONS]))
  await act(async () => tab('Problem').click())
  expect(visiblePanel()).toBe(problem)
  expect(problem.scrollTop).toBe(120)
  expect(problem.textContent).toContain('1 attempt · not solved yet')
})

it('restores the Solved panel and each viewed submission when switching tabs', async () => {
  const detail = '/api/attempts/{attempt_id}'
  const finishedAt = '2026-12-11T12:00:00Z'
  const solved = {
    attempt: { id: 'a1', solved: true, finished_at: finishedAt, time_to_solve_sec: 46 },
    verification: { results: [] },
    failure: null,
  }
  const answers: Record<string, unknown> = {
    [RECORD]: { data: record },
    [STATEMENT]: { data: { title: record.title, statement: 'Count the shifts.', timer: null, elapsed_sec: null } },
    [CARRY]: { data: {} },
    [SUBMISSIONS]: { data: [{
      attempt_id: 'a1', solved: true, finished_at: finishedAt, time_to_solve_sec: 46, passed: 3, cases: 3,
    }] },
    [detail]: { data: solved },
    '/api/cards': { data: [] },
  }
  const host = await render(answers)
  const tabs = (label: string) => host.querySelector(`[role="tablist"][aria-label="${label}"]`)!
  const button = (within: Element, label: string) =>
    Array.from(within.querySelectorAll('button')).find((one) => one.textContent === label)!
  const sideTabs = tabs('Problem')
  const resultsTabs = tabs('Results')
  const sidePanel = () => sideTabs.parentElement!.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')!
  const heading = `Solved in ${duration(46)}`

  api.POST.mockResolvedValueOnce({ data: solved })
  await act(async () => submit(host)!.click())
  const results = host.querySelector<HTMLElement>('#results-solved')!
  const submission = sidePanel()
  expect(results.textContent).toContain(heading)
  expect(submission.textContent).toContain(heading)
  results.scrollTop = 40
  submission.scrollTop = 160
  const reads = asked()

  await act(async () => button(resultsTabs, 'Cases').click())
  expect(results.hidden).toBe(true)
  await act(async () => button(resultsTabs, 'Solved').click())
  expect(host.querySelector('#results-solved:not([hidden])')).toBe(results)
  expect(results.scrollTop).toBe(40)

  await act(async () => button(sideTabs, 'Problem').click())
  await act(async () => button(sideTabs, 'Solved').click())
  expect(sidePanel()).toBe(submission)
  await act(async () => sideTabs.querySelector<HTMLButtonElement>('[aria-label="Close Solved"]')!.click())
  expect(submission.hidden).toBe(true)
  expect(sideTabs.textContent).not.toContain('Solved')
  await act(async () => button(sidePanel(), 'Solved').click())
  expect(sidePanel()).toBe(submission)
  expect(submission.scrollTop).toBe(160)
  expect(submission.textContent).toContain(heading)
  expect(asked()).toEqual(reads)

  const failed = { ...solved, attempt: { id: 'a2', solved: false, finished_at: finishedAt } }
  answers[SUBMISSIONS] = { data: [{
    attempt_id: 'a2', solved: false, finished_at: finishedAt, time_to_solve_sec: null, passed: 0, cases: 3,
  }, {
    attempt_id: 'a1', solved: true, finished_at: finishedAt, time_to_solve_sec: 46, passed: 3, cases: 3,
  }] }
  answers[detail] = { data: failed }
  api.POST.mockResolvedValueOnce({ data: failed })
  await act(async () => submit(host)!.click())
  const failedSubmission = sidePanel()
  expect(failedSubmission.querySelector('[role="status"]')?.textContent).toBe('Not solved')
  expect(host.querySelector('#results-solved')).toBe(results)
  expect(results.textContent).toContain(heading)
  expect(results.scrollTop).toBe(40)

  failedSubmission.scrollTop = 90
  const refreshedReads = asked()
  await act(async () => button(sideTabs, 'Solved').click())
  expect(sidePanel()).toBe(submission)
  expect(submission.textContent).toContain(heading)
  await act(async () => button(sideTabs, 'Not solved').click())
  expect(sidePanel()).toBe(failedSubmission)
  expect(failedSubmission.scrollTop).toBe(90)
  await act(async () => sideTabs.querySelector<HTMLButtonElement>('[aria-label="Close Not solved"]')!.click())
  await act(async () => button(sidePanel(), 'Not solved').click())
  expect(sidePanel()).toBe(failedSubmission)
  expect(failedSubmission.scrollTop).toBe(90)
  expect(asked()).toEqual(refreshedReads)
})

it('offers Retry where the statement fails to load', async () => {
  const host = await render({ [RECORD]: { data: record }, [STATEMENT]: { error: 'down' }, [CARRY]: { data: {} } })
  expect(Array.from(host.querySelectorAll('button')).some((one) => one.textContent === 'Retry')).toBe(true)
  expect(host.querySelector('[inert]')).toBeNull()
})

it('reads a retired problem as its record, whatever the statement answered', async () => {
  const host = await render({ [RECORD]: { data: { ...record, retired: true } }, [STATEMENT]: { error: 'retired' }, [CARRY]: { data: {} } })
  expect(recordReads()).toEqual([record.slug])
  expect(host.textContent).toContain(PROBLEM_RETIRED)
  expect(host.querySelector('[role="tab"]')).toBeNull()
})

it('keeps a mismatched assisted link from opening the editor for a different problem', async () => {
  const host = await render({
    [RECORD]: { data: record },
    [CARRY]: { data: {} },
    '/api/sittings/{sitting_id}': { data: { sitting: { problem_id: 'p2', assistance: 'assisted' } } },
  }, '?sitting=other')
  expect(host.textContent).toContain('This sitting belongs to another problem.')
  expect(asked()).not.toContain(STATEMENT)
})

it('shows the saved sitting read failure instead of switching to regular practice', async () => {
  const host = await render({
    [RECORD]: { data: record },
    [CARRY]: { data: {} },
    '/api/sittings/{sitting_id}': { error: 'Unable to load this sitting' },
  }, '?sitting=saved')
  expect(host.textContent).toContain('Unable to load this sitting')
  expect(asked()).not.toContain(STATEMENT)
})
