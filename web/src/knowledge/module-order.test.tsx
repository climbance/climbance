import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'

import { BRAND_HOME, FILL_TITLE, JUDGE_TITLE, INCLUDE_IN_DAILY_STUDY, NOT_FOUND, PAUSED } from '@climb/core'

import App from '@/App'
import type { Studied } from '@/api/client'
import * as loaded from '@/api/useLoaded'
import { NavMenu } from '@/components/NavMenu'
import { PageFrame } from '@/components/PageFrame'
import { KnowledgeContext } from '@/knowledge/context'
import { KnowledgePage } from '@/pages/KnowledgePage'
import { ModulePage } from '@/pages/ModulePage'
import { SettingsPage } from '@/pages/SettingsPage'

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

it('shows Quiz size and hides manual sync in web Settings', () => {
  const markup = renderToStaticMarkup(
    <KnowledgeContext.Provider value={{
      ready: true, user: 'learner', snapshot, records: [], outbox: 0,
      sync: { running: false, error: null, lastAt: null },
      resync: async () => {}, add: async () => {}, leave: async () => 0,
    }}>
      <MemoryRouter initialEntries={['/settings']}><SettingsPage /></MemoryRouter>
    </KnowledgeContext.Provider>,
  )
  expect(markup).toMatch(/<label[^>]+for="exam_size"[^>]*>Quiz size<\/label>/)
  expect(markup).not.toMatch(/>Sync(?: now)?</i)
})

it.each(['active', 'paused', 'archived'])('reflects %s module status in the daily study switch', (status) => {
  const markup = renderToStaticMarkup(
    <KnowledgeContext.Provider value={{
      ready: true, user: 'learner', snapshot,
      records: [{ ...oldRecord, kind: 'status', line: { t: T, course: 'py', status } }],
      outbox: 0, sync: { running: false, error: null, lastAt: null },
      resync: async () => {}, add: async () => {}, leave: async () => 0,
    }}>
      <MemoryRouter initialEntries={['/knowledge/python']}>
        <Routes><Route path="/knowledge/:module" element={<ModulePage />} /></Routes>
      </MemoryRouter>
    </KnowledgeContext.Provider>,
  )
  expect(markup).toContain(`role="switch" aria-checked="${status === 'active'}"`)
  expect(markup).toContain(INCLUDE_IN_DAILY_STUDY)
})

it('links the two sections in the main navigation, and the logo to the board', () => {
  const markup = renderToStaticMarkup(<MemoryRouter><NavMenu /></MemoryRouter>)
  expect(Array.from(markup.matchAll(/>(Algorithms|Fundamentals|Cards)<\/a>/g), (m) => m[1]))
    .toEqual(['Algorithms', 'Fundamentals'])
  expect(markup.match(new RegExp(`<a [^>]*aria-label="${BRAND_HOME}"[^>]*>`))?.[0]).toContain('href="/algorithms"')
})

it.each([
  { path: '/algorithms/cards/binary-search', marked: 'Cards', labels: ['Overview', 'Problems', 'Cards'] },
  { path: '/algorithms/drills/judge', marked: 'Overview', labels: ['Overview', 'Problems', 'Cards'] },
])('marks the sidebar entry $path sits under', ({ path, marked, labels }) => {
  const frame = renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><PageFrame>{null}</PageFrame></MemoryRouter>)
  // the sidebar's list, the first of the two the frame draws
  const markup = frame.slice(0, frame.indexOf('</nav>'))
  expect(Array.from(markup.matchAll(/>(Overview|Techniques|Problems|Cards)<\/a>/g), (m) => m[1])).toEqual(labels)
  expect(markup).toMatch(new RegExp(`aria-current="page"[^>]*>${marked}</a>`))
})

it.each(['/problems/p1?sitting=s1', '/techniques', '/algorithms/techniques', '/cards', '/cold/s1', '/judge', '/fill'])(
  'shows the missing-page state for the old practice URL %s',
  (path) => {
    const markup = renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
    expect(markup).toContain(`>${NOT_FOUND}</h1>`)
  },
)

it('hides Algorithms short drills on the overview and a technique card', async () => {
  const slug = 'binary-search'
  const cardPath = `/algorithms/cards/${slug}`
  const studied: Studied = {
    card: {
      id: slug, slug, technique: slug, module: 'algo', title: 'Binary Search',
      trigger: '', brief: '', templates: [], selector: { technique: slug, size: 0 },
    },
    run: null, rungs: [], gaps: [], recall: [], probes: [], waiting: [],
    status: { started_at: null, state: 'not_started', next: null, ladder: null, recall: [], last_at: null, checks: [], probe_left: false, lapses: [] },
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

  expect(card).toContain('Binary Search')
  const overview = renderToStaticMarkup(<MemoryRouter initialEntries={['/algorithms']}><App /></MemoryRouter>)
  expect(overview).toContain('>Algorithms</h1>')
  for (const markup of [overview, card]) {
    expect(markup).not.toContain('Short drills')
    expect(markup).not.toContain('/algorithms/drills/')
  }
})

it.each([
  { path: 'judge', title: JUDGE_TITLE },
  { path: 'fill', title: FILL_TITLE },
])('opens a saved $path drill link and links back to its card', ({ path, title }) => {
  const href = `/algorithms/drills/${path}?card=binary-search`
  const drill = renderToStaticMarkup(<MemoryRouter initialEntries={[href]}><App /></MemoryRouter>)
  expect(drill).toContain(`>${title}</h1>`)
  expect(drill).toContain('href="/algorithms/cards/binary-search"')
})

it.each([
  { path: '/algorithms', text: 'Algorithms' },
  { path: '/algorithms/cards', text: 'Cards' },
  { path: '/algorithms/techniques/sorting', text: 'sorting' },
  { path: '/algorithms/problems', text: 'Problems' },
])('renders the canonical in-app route $path', ({ path, text }) => {
  const markup = renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
  expect(markup).toContain(`>${text}</h1>`)
})

it('opens a sitting in the workspace, without the main navigation or the frame', () => {
  const markup = renderToStaticMarkup(
    <MemoryRouter initialEntries={['/algorithms/problems/p1']}><App /></MemoryRouter>,
  )
  expect(markup).not.toContain('max-w-content')
  expect(markup).not.toMatch(/>Fundamentals<\/a>/)
  expect(markup).not.toMatch(/aria-label="Algorithms"/)
})
