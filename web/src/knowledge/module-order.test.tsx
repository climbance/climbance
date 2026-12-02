import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'

import { NOT_FOUND } from '@climb/core'

import App from '@/App'
import { AIEngineeringMenu, AlgorithmsMenu, NavMenu } from '@/components/NavMenu'
import { KnowledgeContext } from '@/knowledge/context'
import { KnowledgePage } from '@/pages/KnowledgePage'

import snapshot from '../../../tests/fixtures/knowledge/module-order.json'

vi.mock('@/components/AccountMenu', () => ({ AccountMenu: () => null }))
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => null }))

it.each([false, true])('shows the shared default on web with saved order = %s', (hasOrder) => {
  const records = hasOrder ? [{
    kind: 'order', client_id: 'old-order', device: 'phone-old', pending: 0 as const,
    t: '2026-11-10T08:00:00Z',
    line: { t: '2026-11-10T08:00:00Z', courses: ['py', 'algo', 'sys-design', 'ai-eng'] },
  }] : []
  const markup = renderToStaticMarkup(
    <KnowledgeContext.Provider value={{
      ready: true, user: 'learner', snapshot, records, outbox: 0,
      sync: { running: false, error: null, lastAt: null },
      resync: async () => {}, add: async () => {}, leave: async () => 0,
    }}>
      <MemoryRouter initialEntries={['/knowledge']}>
        <KnowledgePage />
      </MemoryRouter>
    </KnowledgeContext.Provider>,
  )
  const links = Array.from(markup.matchAll(/href="\/knowledge\/(ai-engineering|system-design|algorithms|python)"/g), (m) => m[1])
  expect(links).toEqual(['ai-engineering', 'system-design', 'algorithms', 'python'])
  expect(markup).not.toMatch(/Move .* (up|down)|Unreleased/)
})

it('lists AI Engineering, Algorithms and Knowledge in the main navigation', () => {
  const markup = renderToStaticMarkup(<MemoryRouter><NavMenu /></MemoryRouter>)
  expect(Array.from(markup.matchAll(/>(AI Engineering|Algorithms|Knowledge|Cards)<\/a>/g), (m) => m[1]))
    .toEqual(['AI Engineering', 'Algorithms', 'Knowledge'])
})

it.each([
  { base: '/algorithms', active: '/algorithms/cards', menu: <AlgorithmsMenu />, labels: ['Overview', 'Techniques', 'Problems', 'Cards'] },
  { base: '/ai-engineering', active: '/ai-engineering/drills', menu: <AIEngineeringMenu />, labels: ['Overview', 'Tasks', 'Drills'] },
])('navigates its submenu under $base', ({ active, menu, labels }) => {
  const markup = renderToStaticMarkup(
    <MemoryRouter initialEntries={[active]}>
      <Routes><Route element={menu}><Route path={active} element={<p>Page</p>} /></Route></Routes>
    </MemoryRouter>,
  )
  expect(Array.from(markup.matchAll(/>(Overview|Techniques|Problems|Cards|Tasks|Drills)<\/a>/g), (m) => m[1])).toEqual(labels)
  expect(markup).toMatch(/aria-current="page"/)
})

it.each(['/problems/p1?sitting=s1', '/techniques', '/cards', '/cold/s1', '/judge', '/fill', '/ai-tasks/t1?fix=v1'])(
  'shows the missing-page state for the old practice URL %s',
  (path) => {
    const markup = renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
    expect(markup).toContain(`>${NOT_FOUND}</h1>`)
  },
)

it.each([
  { path: '/ai-engineering', text: 'AI Engineering' },
  { path: '/ai-engineering/tasks', text: 'Tasks' },
  { path: '/algorithms', text: 'Overview' },
  { path: '/algorithms/cards', text: 'Cards' },
  { path: '/algorithms/techniques', text: 'Techniques' },
  { path: '/algorithms/problems', text: 'Problems' },
])('renders the canonical in-app route $path', ({ path, text }) => {
  const markup = renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
  expect(markup).toContain(`>${text}</h1>`)
})

it.each(['/algorithms/problems/p1', '/ai-engineering/tasks/t1'])(
  'keeps the main navigation aligned above the wide workspace on %s',
  (path) => {
    const markup = renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
    expect(markup).toMatch(/<nav class="[^"]*max-w-reading/)
    expect(markup).toMatch(/<main class="[^"]*max-w-wide/)
    expect(markup).not.toMatch(/aria-label="(AI Engineering|Algorithms)"/)
  },
)
