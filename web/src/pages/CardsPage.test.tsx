// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { CardsPage } from '@/pages/CardsPage'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))

const STARTED = '2026-11-01T09:00:00Z'

function card(slug: string, extra: object = {}, status: object = {}) {
  return {
    slug, technique: slug, module: 'algo', title: `${slug}: a subtitle`, description: `About ${slug}.`,
    trigger: 'When sorted.', family: slug, requires: [], depth: 0, met: false, in_progress: false,
    waiting: [], next_step: null, next_step_order: null, continue_studying: false, suggestion_rank: null,
    topic_id: 'other',
    ...extra,
    status: { started_at: null, state: 'not_started', next: null, ladder: null, recall: [], last_at: null,
      checks: [], probe_left: false, lapses: [], ...status },
  }
}
const kept = (slug: string, extra: object = {}) =>
  card(slug, extra, { started_at: STARTED, state: 'graduated', last_at: STARTED })
const review = (slug: string) => ({
  rank: 3, act: 'recall', probe: false, card_slug: slug, card_title: slug, technique: slug,
  template_slug: 'seen', template_title: 'Seen set', problem_id: null, problem_title: null,
})

async function render(cards: object[]) {
  api.GET.mockReset().mockImplementation(async (path: string) =>
    path === '/api/cards' ? { data: cards } : { error: `Unexpected GET: ${path}` },
  )
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<MemoryRouter><CardsPage /></MemoryRouter>))
  cleanup = () => act(async () => root.unmount())
  return host
}
let cleanup = async () => {}
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

const rowNames = (host: HTMLElement, heading: string) => {
  const section = Array.from(host.querySelectorAll('h2')).find((one) => one.textContent?.startsWith(heading))
  return Array.from(section?.closest('section')?.querySelectorAll('a[href^="/algorithms/cards/"]') ?? []).map(
    (one) => one.textContent,
  )
}

it('lists the kept cards in Kept, a review due first, and Explore more the cards not started', async () => {
  const due = kept('hashing', { continue_studying: true, next_step: review('hashing'), next_step_order: 0 })
  const host = await render([kept('stack'), card('heap'), due])
  expect(rowNames(host, 'Kept')).toEqual(['hashing', 'stack'])
  expect(host.textContent).toContain('Review due: Seen set')
  expect(rowNames(host, 'Explore more')).toEqual(['heap'])
  expect(rowNames(host, 'Continue studying')).toEqual([])
})
