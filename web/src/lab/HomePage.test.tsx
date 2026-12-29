// @vitest-environment happy-dom
import { LAB_START, type ListedLab, type OfferedScenario } from '@climb/core'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { HomePage } from '@/lab/HomePage'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))

const TASK: OfferedScenario = {
  id: 'pump', type: 'challenge', title: 'Pump pressure', description: 'About a report.', goal: 'Answer it.', requirements: ['It is right.'], has_cases: true, draft: true,
}
const OPEN: OfferedScenario = { id: 'open-lab', type: 'open_lab', title: 'Open lab', description: 'No goal.', goal: null, requirements: [], has_cases: false, draft: false }
const lab = (id: string, scenario: OfferedScenario, finished = false): ListedLab => ({
  id, created_at: '2026-12-20T10:00:00Z', used_at: '2026-12-20T10:00:00Z', finished, scenario,
})

let cleanup = async () => {}
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

const Address = () => <output>{useLocation().pathname}</output>

async function render(scenarios: OfferedScenario[], labs: ListedLab[], features = ['lab']) {
  api.POST.mockReset()
  api.GET.mockReset().mockImplementation(async (path: string) => {
    if (path === '/api/me') return { data: { features } }
    return { data: path === '/api/labs' ? labs : scenarios }
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/ai-engineering']}>
        <Routes>
          <Route path="ai-engineering" element={<HomePage />} />
          <Route path="*" element={null} />
        </Routes>
        <Address />
      </MemoryRouter>,
    ),
  )
  cleanup = () => act(async () => root.unmount())
  const press = (label: string) => host.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!
  return {
    host,
    press,
    address: () => host.querySelector('output')!.textContent,
    headings: () => [...host.querySelectorAll('h2')].map((each) => each.textContent),
    links: () => [...host.querySelectorAll('a')].map((each) => each.getAttribute('href')),
  }
}

it('suggests the first challenge to a user with no lab, and opens the lab it starts', async () => {
  const page = await render([TASK, OPEN], [])
  expect(page.headings()).toEqual(['Pump pressuredraft'])
  expect(page.host.textContent).toContain('About a report. Answer it.')
  api.POST.mockResolvedValue({ data: { id: 'l1' } })
  await act(async () => page.press('Start: Pump pressure').click())
  expect(api.POST.mock.calls[0][1].body.scenario).toBe('pump')
  expect(page.address()).toBe('/ai-engineering/lab/l1')
})

it('leads with the lab last used, and offers to go on or to start again', async () => {
  const page = await render([TASK, OPEN], [lab('l2', TASK), lab('l1', TASK)])
  expect(page.headings()).toEqual(['Pump pressure', 'Challenges', 'Earlier labs1'])
  expect(page.links()).toEqual(['/ai-engineering/lab/l2', '/ai-engineering/lab/l2', '/ai-engineering/lab/l1'])
  expect(page.press('Start again: Pump pressure')).not.toBeNull()
  expect(page.press('Start: Open lab')).not.toBeNull()
  expect(page.host.textContent).toContain('draft')
  expect(page.host.textContent).toContain('Goal: Answer it.')
})

it('starts one lab for a double press, and for a press whose answer was lost', async () => {
  const page = await render([TASK, OPEN], [])
  api.POST.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await act(async () => {
    page.press('Start: Pump pressure').click()
    page.press('Start: Pump pressure').click()
  })
  expect(api.POST).toHaveBeenCalledTimes(1)
  expect(page.host.textContent).toContain('Failed to fetch')
  api.POST.mockResolvedValue({ data: { id: 'l1' } })
  await act(async () => page.press('Start: Pump pressure').click())
  const [first, second] = api.POST.mock.calls.map(([, { body }]) => body.client_id)
  expect(second).toBe(first)
  expect(page.address()).toBe('/ai-engineering/lab/l1')
})

it('says why the engine refused to start a lab', async () => {
  const page = await render([OPEN], [])
  api.POST.mockResolvedValue({ error: { detail: 'There is no such scenario.' } })
  await act(async () => page.press('Start: Open lab').click())
  expect(page.host.textContent).toContain('There is no such scenario.')
  expect(page.address()).toBe('/ai-engineering')
})

it('reads as not found where the lab is off', async () => {
  const page = await render([OPEN], [], [])
  expect(page.press('Start: Open lab')).toBeNull()
})

it('leads with the next challenge after a finished one, and marks that one', async () => {
  const second = { ...TASK, id: 'second', title: 'Second', draft: false }
  const page = await render([TASK, second, OPEN], [lab('l1', TASK, true)])
  expect(page.headings()).toEqual(['Second', 'Challenges', 'Earlier labs1'])
  expect(page.host.textContent).toContain(LAB_START.next)
  expect(page.host.textContent).toContain(`Pump pressure${LAB_START.draft}${LAB_START.finished}`)
  expect(page.press('Start: Second')).not.toBeNull()
})

it('goes on with a lab the next challenge already has', async () => {
  const second = { ...TASK, id: 'second', title: 'Second' }
  const page = await render([TASK, second, OPEN], [lab('l2', TASK, true), lab('l1', second)])
  expect(page.links()[0]).toBe('/ai-engineering/lab/l1')
})
