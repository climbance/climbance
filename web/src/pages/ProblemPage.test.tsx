// @vitest-environment happy-dom
import { loadingLine, OF, PROBLEM_RETIRED } from '@climb/core'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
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
const record = { title: 'Harbour Crane Shifts', retired: false, difficulty: 'medium', attempt_count: 0, techniques: [] }
const never = new Promise<never>(() => {})

async function render(answers: Record<string, unknown>) {
  api.GET.mockReset().mockImplementation(async (path: string) =>
    path in answers ? answers[path] : { error: `Unexpected GET: ${path}` },
  )
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(
    <MemoryRouter initialEntries={['/algorithms/problems/p1']}>
      <Routes><Route path="algorithms/problems/:problemId" element={<ProblemPage />} /></Routes>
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
const submit = (host: HTMLElement) =>
  Array.from(host.querySelectorAll('button')).find((one) => one.textContent?.startsWith('Submit'))

it('asks for the statement and the carry before the record answers', async () => {
  const host = await render({ [RECORD]: never, [STATEMENT]: never, [CARRY]: never })
  expect(asked()).toEqual(expect.arrayContaining([RECORD, STATEMENT, CARRY]))
  expect(host.querySelector('[role="status"]')?.textContent).toBe(loadingLine(OF.problem))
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

it('offers Retry where the statement fails to load', async () => {
  const host = await render({ [RECORD]: { data: record }, [STATEMENT]: { error: 'down' }, [CARRY]: { data: {} } })
  expect(Array.from(host.querySelectorAll('button')).some((one) => one.textContent === 'Retry')).toBe(true)
  expect(host.querySelector('[inert]')).toBeNull()
})

it('reads a retired problem as its record, whatever the statement answered', async () => {
  const host = await render({ [RECORD]: { data: { ...record, retired: true } }, [STATEMENT]: { error: 'retired' }, [CARRY]: { data: {} } })
  expect(host.textContent).toContain(PROBLEM_RETIRED)
  expect(host.querySelector('[role="tab"]')).toBeNull()
})
