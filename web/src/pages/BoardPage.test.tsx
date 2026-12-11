// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { BoardPage } from '@/pages/BoardPage'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))
vi.mock('@/knowledge/learner', () => ({ useLearner: () => ({ board: () => null, now: Date.now() }) }))

const STARTED = '2026-11-01T09:00:00Z'
const ladder = { rungs: 7, solved: 3, required: 3, required_solved: 1, gaps: 0 }
const later = new Date(Date.now() + 5 * 86_400_000).toISOString()

function card(slug: string, extra: object = {}, status: object = {}) {
  return {
    slug, technique: slug, module: 'algo', title: `${slug}: a subtitle`, description: `About ${slug}.`,
    trigger: 'When sorted.', family: slug, requires: [], depth: 0, met: false, in_progress: false,
    waiting: [], next_step: null, next_step_order: null, continue_studying: false, suggestion_rank: null,
    ...extra,
    status: { started_at: null, state: 'not_started', next: null, ladder: null, recall: [], last_at: null,
      checks: [], probe_left: false, lapses: [], ...status },
  }
}
const rung = (slug: string) => ({
  rank: 4, act: 'sitting', probe: false, card_slug: slug, card_title: slug, technique: slug,
  template_slug: null, template_title: null, problem_id: 'p1',
  problem_slug: 'harbour-crane-shifts', problem_title: 'Harbour Crane Shifts',
})
const suggested = (slug: string, rank: number) => card(slug, { suggestion_rank: rank })
const waiting = (slug: string) =>
  card(slug, { continue_studying: true }, { started_at: STARTED, state: 'consolidating', last_at: STARTED,
    ladder: { ...ladder, solved: 7 }, checks: [{ kind: 'check', template_id: 't', opens: later, owed: null }] })

async function render(board: object) {
  api.GET.mockReset().mockImplementation(async (path: string) => {
    if (path === '/api/board') return { data: board }
    if (path === '/api/cards/{slug}') return { data: { rungs: [{ problem: { difficulty: 'easy' } }] } }
    if (path === '/api/problems') return { data: { rows: [] } }
    return { error: `Unexpected GET: ${path}` }
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<MemoryRouter><BoardPage /></MemoryRouter>))
  cleanup = () => act(async () => root.unmount())
  return host
}
let cleanup = async () => {}
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

const headings = (host: HTMLElement) => Array.from(host.querySelectorAll('h2')).map((one) => one.textContent)
const rowNames = (host: HTMLElement, heading: string) => {
  const section = Array.from(host.querySelectorAll('h2')).find((one) => one.textContent?.startsWith(heading))
  return Array.from(section?.closest('section')?.querySelectorAll('a[href^="/algorithms/cards/"]') ?? []).map(
    (one) => one.textContent,
  )
}

it('opens a first visit on Hashing, explains the stages and suggests the rest', async () => {
  const cards = [suggested('hashing', 0), suggested('two-pointers', 1), suggested('stack', 2)]
  const host = await render({ acted: false, pick: rung('two-pointers'), offers: [], cards })
  expect(host.textContent).toContain('Study one card at a time.')
  expect(host.textContent).toContain('Start here')
  expect(host.textContent).toContain('The first problem is easy.')
  expect(host.querySelector('a[href="/algorithms/cards/hashing"]')?.textContent).toBe('Open the card')
  expect(rowNames(host, 'Suggested for you')).toEqual(['two-pointers', 'stack'])
  expect(headings(host)).toContain('How it works')
  expect(headings(host)).not.toContain('Your card progress')
})

it('keeps the first visit for a user who solved a problem but started no card', async () => {
  const cards = [suggested('hashing', 0), suggested('stack', 1)]
  const host = await render({ acted: true, pick: rung('stack'), offers: [], cards })
  expect(host.textContent).toContain('Start here')
  expect(host.textContent).not.toContain('Harbour Crane Shifts')
})

it('serves the pick once a card is underway, with no Then and the counts beside', async () => {
  const underway = card('sliding-window', { continue_studying: true, next_step: rung('sliding-window'),
    next_step_order: 0 }, { started_at: STARTED, state: 'acquiring', ladder, last_at: STARTED })
  const cards = [underway, suggested('hashing', 0), suggested('stack', 1)]
  const host = await render({ acted: true, pick: rung('sliding-window'), offers: [rung('stack')], cards })
  expect(host.textContent).toContain('The next problem in sliding-window.')
  expect(host.querySelector('a[href="/algorithms/problems/harbour-crane-shifts?card=sliding-window"]')?.textContent)
    .toBe('Solve the problem')
  expect(host.textContent).not.toContain('Start here')
  expect(headings(host)).not.toContain('Then')
  expect(rowNames(host, 'Continue studying')).toEqual(['sliding-window'])
  expect(host.textContent).toContain('Next: Harbour Crane Shifts')
  expect(host.textContent).toContain('3 of 7 rungs')
  expect(headings(host)).toContain('Your card progress')
  expect(host.textContent).toContain('0 / 3')
})

it('says when the check opens for every card in Wait', async () => {
  const cards = [waiting('hashing'), waiting('stack'), suggested('heap', 0)]
  const host = await render({ acted: true, pick: null, offers: [], cards })
  expect(rowNames(host, 'Continue studying')).toEqual(['hashing', 'stack'])
  expect(host.textContent?.match(/Check opens/g)).toHaveLength(2)
})

it('hides Suggested for you once no suggestion is left', async () => {
  const cards = [waiting('hashing')]
  const host = await render({ acted: true, pick: null, offers: [], cards })
  expect(headings(host)).not.toContain('Suggested for you')
})
