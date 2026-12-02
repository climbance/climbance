import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'

import { AI_DRILLS_NONE, FILL_TITLE, JUDGE_TITLE, MODULE_RESUME, NOT_FOUND, PAUSED } from '@climb/core'

import App from '@/App'
import type { Studied } from '@/api/client'
import * as loaded from '@/api/useLoaded'
import { AIEngineeringMenu, AlgorithmsMenu, NavMenu } from '@/components/NavMenu'
import { KnowledgeContext } from '@/knowledge/context'
import { AIDrillsPage } from '@/pages/AITasksPage'
import { KnowledgePage } from '@/pages/KnowledgePage'
import { ModulePage } from '@/pages/ModulePage'

import snapshot from '../../../tests/fixtures/knowledge/module-order.json'

vi.mock('@/components/AccountMenu', () => ({ AccountMenu: () => null }))
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => null }))

const T = '2026-11-10T08:00:00Z'
const oldRecord = { client_id: 'old', device: 'phone-old', pending: 0 as const, t: T }

it.each([
  { state: 'new account', records: [], formerlyArchived: false },
  { state: 'saved order', records: [{
    ...oldRecord, kind: 'order', line: { t: T, courses: ['py', 'algo', 'sys-design', 'ai-eng'] },
  }], formerlyArchived: false },
  { state: 'legacy archive', records: [{
    ...oldRecord, kind: 'status', line: { t: T, course: 'py', status: 'archived' },
  }], formerlyArchived: true },
])('shows released modules in order on web with $state', ({ records, formerlyArchived }) => {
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
  if (formerlyArchived) expect(markup).toContain(`>${PAUSED}<`)
})

it('offers Resume directly on a formerly archived module', () => {
  const markup = renderToStaticMarkup(
    <KnowledgeContext.Provider value={{
      ready: true, user: 'learner', snapshot,
      records: [{ ...oldRecord, kind: 'status', line: { t: T, course: 'py', status: 'archived' } }],
      outbox: 0, sync: { running: false, error: null, lastAt: null },
      resync: async () => {}, add: async () => {}, leave: async () => 0,
    }}>
      <MemoryRouter initialEntries={['/knowledge/python']}>
        <Routes><Route path="/knowledge/:module" element={<ModulePage />} /></Routes>
      </MemoryRouter>
    </KnowledgeContext.Provider>,
  )
  expect(markup).toContain(`>${MODULE_RESUME}<`)
  expect(markup).not.toContain('>Archive<')
})

it.each([
  { state: 'loading', content: null, error: null, text: 'Loading the AI Engineering drills…' },
  { state: 'sync failed', content: null, error: 'offline', text: 'No connection' },
  { state: 'loaded without drill kinds', content: snapshot, error: null, text: AI_DRILLS_NONE },
])('shows the AI Drills catalog state when $state', ({ content, error, text }) => {
  const markup = renderToStaticMarkup(
    <KnowledgeContext.Provider value={{
      ready: true, user: 'learner', snapshot: content, records: [], outbox: 0,
      sync: { running: false, error, lastAt: null },
      resync: async () => {}, add: async () => {}, leave: async () => 0,
    }}>
      <MemoryRouter><AIDrillsPage /></MemoryRouter>
    </KnowledgeContext.Provider>,
  )
  expect(markup).toContain(text)
  expect(markup.includes(AI_DRILLS_NONE)).toBe(content !== null)
  expect(markup.includes('>Retry</button>')).toBe(error !== null)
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
  { label: 'Judge Binary Search', title: JUDGE_TITLE },
  { label: 'Fill Binary Search', title: FILL_TITLE },
])('follows $label from a card and offers a link back', async ({ label, title }) => {
  const slug = 'binary-search'
  const cardPath = `/algorithms/cards/${slug}`
  const studied: Studied = {
    card: {
      id: slug, slug, technique: slug, module: 'algo', title: 'Binary Search',
      trigger: '', brief: '', templates: [], selector: { technique: slug, size: 0 },
    },
    run: null, rungs: [], gaps: [], recall: [], probes: [], waiting: [],
  }
  const cardLoad = vi.spyOn(loaded, 'useLoaded').mockReturnValue({
    key: `card:${slug}`, data: studied, retry: vi.fn(),
  })

  let card: string
  try {
    const stream = await renderToReadableStream(
      <MemoryRouter initialEntries={[cardPath]}><App /></MemoryRouter>,
    )
    await stream.allReady
    card = await new Response(stream).text()
  } finally {
    cardLoad.mockRestore()
  }

  const href = card.match(new RegExp(`<a\\b[^>]* href="([^"]+)"[^>]*>${label}</a>`))?.[1]
  expect(href).toBeDefined()
  const drill = renderToStaticMarkup(<MemoryRouter initialEntries={[href!]}><App /></MemoryRouter>)
  expect(drill).toContain(`>${title}</h1>`)
  expect(drill).toContain(`href="${cardPath}"`)
})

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
