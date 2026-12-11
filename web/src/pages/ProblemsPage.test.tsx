// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { ProblemsPage } from '@/pages/ProblemsPage'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))

const chip = (name: string, label = name) => ({ name, label, count: 1, total: 1, on: false })
const row = (id: string, attempts: number, solved: number) => ({
  problem_id: id, slug: `title-${id}`, title: `Title ${id}`, difficulty: 'easy', techniques: ['sliding-window'],
  attempt_count: attempts, solved_count: solved, last_attempt_at: null,
})
const listing = (pickable: number) => ({
  rows: [row('p-tried', 2, 0), row('p-new', 0, 0), row('p-done', 1, 1)],
  difficulties: [chip('easy'), chip('medium'), chip('hard')],
  tags: [chip('sliding-window', 'Sliding window')],
  statuses: [chip('not-started'), chip('attempted'), chip('solved')],
  shown: 3, pickable, page: 1, pages: 1,
})

async function render(at: string, pickable = 2) {
  api.GET.mockReset().mockImplementation(async (path: string) =>
    path === '/api/problems' ? { data: listing(pickable) } : { error: `Unexpected GET: ${path}` },
  )
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<MemoryRouter initialEntries={[at]}><ProblemsPage /></MemoryRouter>))
  cleanup = () => act(async () => root.unmount())
  return host
}
let cleanup = async () => {}
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

const text = (host: HTMLElement) => host.textContent ?? ''

it('names the techniques of a solved problem alone, by display name', async () => {
  const host = await render('/algorithms/problems')
  const rows = Array.from(host.querySelectorAll('a[href^="/algorithms/problems/"]')).map(
    (one) => one.closest('.group')?.textContent,
  )
  expect(rows[0]).toContain('2attempts')
  expect(rows[0]).not.toContain('Sliding window')
  expect(rows[1]).not.toContain('Sliding window')
  expect(rows[2]).toContain('Sliding window')
})

it('names every row\'s techniques with the switch on', async () => {
  const host = await render('/algorithms/problems?all=1')
  // one a row; the technique menu, closed, names none
  expect(text(host).match(/Sliding window/g)?.length).toBe(3)
})

it("carries the listing's filters to the problem, for the way back", async () => {
  const host = await render('/algorithms/problems?status=solved&page=2')
  const href = host.querySelector('a[href^="/algorithms/problems/title-p-done"]')?.getAttribute('href') ?? ''
  const query = new URLSearchParams(href.split('?')[1])
  expect([query.get('from'), query.get('list')]).toEqual(['problems', 'status=solved&page=2'])
  expect(text(host)).toContain('Clear the filters')
})

it('offers a random problem only where one can be picked', async () => {
  expect(text(await render('/algorithms/problems'))).toContain('Open a random problem')
  await cleanup()
  const host = await render('/algorithms/problems', 0)
  expect(text(host)).not.toContain('Open a random problem')
  expect(text(host)).not.toContain('Clear the filters')
})
