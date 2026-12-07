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

async function render(cards: object[], path = '/algorithms/cards') {
  api.GET.mockReset().mockImplementation(async (path: string) =>
    path === '/api/cards' ? { data: cards } : { error: `Unexpected GET: ${path}` },
  )
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<MemoryRouter initialEntries={[path]}><CardsPage /></MemoryRouter>))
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

it('lists a due kept card in Continue studying, as Overview does, and the other kept cards in Kept', async () => {
  const learning = card('window', { continue_studying: true, next_step_order: 1 },
    { started_at: STARTED, state: 'acquiring', last_at: STARTED })
  const due = kept('hashing', { continue_studying: true, next_step: review('hashing'), next_step_order: 0 })
  const host = await render([kept('stack'), card('heap'), learning, due])
  expect(rowNames(host, 'Continue studying')).toEqual(['hashing', 'window'])
  expect(host.textContent).toContain('Review due: Seen set')
  expect(rowNames(host, 'Kept')).toEqual(['stack'])
  expect(rowNames(host, 'Explore more')).toEqual(['heap'])
})

it('hides Kept when every kept card has a review due', async () => {
  const due = kept('hashing', { continue_studying: true, next_step: review('hashing'), next_step_order: 0 })
  const host = await render([card('heap'), due])
  expect(rowNames(host, 'Continue studying')).toEqual(['hashing'])
  expect(Array.from(host.querySelectorAll('h2')).map((one) => one.textContent)).not.toContainEqual(
    expect.stringMatching(/^Kept/),
  )
})

const headings = (host: HTMLElement) => Array.from(host.querySelectorAll('h2, h3')).map((one) => one.textContent)

// a started card in Continue studying, a kept card, and two cards not started in two topics
function shelf() {
  return [
    card('window', { continue_studying: true, next_step_order: 1, topic_id: 'sequences-strings', description: 'A run of a list.' },
      { started_at: STARTED, state: 'acquiring', last_at: STARTED }),
    kept('stack', { topic_id: 'data-structures', description: 'Last in, first out.' }),
    card('heap', { topic_id: 'data-structures', description: 'The smallest first.' }),
    card('bfs', { topic_id: 'graphs-trees', description: 'Layer by layer.' }),
  ]
}

it('shows the cards a search finds in their sections, with the count and a way to clear', async () => {
  const host = await render(shelf(), '/algorithms/cards?q=FIRST')
  expect(rowNames(host, 'Kept')).toEqual(['stack'])
  expect(rowNames(host, 'Explore more')).toEqual(['heap'])
  expect(headings(host)).not.toContainEqual(expect.stringMatching(/^Continue studying/))
  expect(host.textContent).toContain('2 cards')
  expect(Array.from(host.querySelectorAll('button')).map((one) => one.textContent)).toContain('Clear the filter')
})

it('shows only a topic\'s cards, and leaves out each section and group with none', async () => {
  const host = await render(shelf(), '/algorithms/cards?topic=graphs-trees')
  expect(rowNames(host, 'Explore more')).toEqual(['bfs'])
  expect(headings(host).filter((one) => !one?.startsWith('Your card progress'))).toEqual(['Explore more', 'Graphs & trees1'])
  expect(host.textContent).toContain('1 card')
  expect(host.textContent).toContain('Topic: Graphs & trees')
})

it('narrows a topic by the search', async () => {
  const host = await render(shelf(), '/algorithms/cards?q=smallest&topic=data-structures')
  expect(rowNames(host, 'Explore more')).toEqual(['heap'])
  expect(rowNames(host, 'Kept')).toEqual([])
  expect(host.textContent).toContain('1 card')
})

it('says no card matches, with no section, while the progress still counts every card', async () => {
  const host = await render(shelf(), '/algorithms/cards?q=nothing')
  expect(host.textContent).toContain('0 cards')
  expect(host.textContent).toContain('No card matches. Change the search or the topic.')
  expect(headings(host)).toEqual(['Your card progress'])
  expect(host.textContent).toContain('1 / 4')
})

it('clears the search and the topic together', async () => {
  const host = await render(shelf(), '/algorithms/cards?q=first&topic=data-structures')
  const clear = Array.from(host.querySelectorAll('button')).find((one) => one.textContent === 'Clear the filter')!
  await act(async () => clear.click())
  expect(rowNames(host, 'Explore more')).toEqual(['heap', 'bfs'])
  expect(host.textContent).not.toContain('Clear the filter')
  expect(host.querySelector('input')?.value).toBe('')
})

it('draws the graph without the search or the topic', async () => {
  const host = await render(shelf(), '/algorithms/cards?view=graph')
  expect(host.querySelector('input[type="search"]')).toBeNull()
  expect(host.textContent).not.toContain('Your card progress')
})

it('fades every card but the focused one and its lineage, and says in the strip what it leads to', async () => {
  /** Keyboard focus points at a card as a hover does. */
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
  const host = await render(
    [card('root'), card('middle', { requires: ['root'] }), card('leaf', { requires: ['middle'] }), card('apart'),
      card('other'), card('beside', { requires: ['other'] })],
    '/algorithms/cards?view=graph',
  )
  // focus reaches an element in the document alone
  document.body.append(host)
  const link = (slug: string) => host.querySelector<HTMLElement>(`a[href="/algorithms/cards/${slug}"]`)!
  await act(async () => link('middle').focus())
  const faded = Array.from(host.querySelectorAll('[data-faded]')).map((one) => one.getAttribute('href'))
  expect(faded.sort()).toEqual(['/algorithms/cards/apart', '/algorithms/cards/beside', '/algorithms/cards/other'])
  expect(host.textContent).toContain('leads to 1 card')
  expect(link('leaf').getAttribute('aria-label')).toBe('leaf, builds on middle')
  host.remove()
  vi.restoreAllMocks()
})

it("chooses a card on a phone's first tap rather than opening it, and shows its bar", async () => {
  /** A touch has no hover, so the first tap does what pointing does. */
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(358)
  // three columns are wider than a phone, so the graph takes the phone's layout
  const host = await render(
    [card('root'), card('middle', { requires: ['root'] }), card('leaf', { requires: ['middle'] }), card('apart')],
    '/algorithms/cards?view=graph',
  )
  const leaf = host.querySelector<HTMLElement>('a[href="/algorithms/cards/leaf"]')!
  const click = new MouseEvent('click', { bubbles: true, cancelable: true })
  await act(async () => {
    leaf.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))
    leaf.dispatchEvent(click)
  })
  expect(click.defaultPrevented).toBe(true)
  expect(host.querySelector('[data-graph-bar]')?.textContent).toContain('Open the card')
  expect(host.querySelector('[data-faded]')?.getAttribute('href')).toBe('/algorithms/cards/apart')
  vi.restoreAllMocks()
})
