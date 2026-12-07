// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import type { CardItemView, CardStepsView } from '@climb/core'

import { CardItem } from '@/components/CardItem'

const steps = (current: string): CardStepsView => ({
  steps: ['Learn', 'Wait', 'Check', 'Kept'].map((label) => ({
    label,
    mark: label === current ? 'current' : 'ahead',
  })),
  current,
  spoken: `Step: ${current}`,
  lapsed: false,
}) as CardStepsView

const item = (extra: Partial<CardItemView>): CardItemView => ({
  slug: 'window',
  name: 'Sliding window',
  summary: 'A window over a contiguous run.',
  requires: [],
  started: null,
  problems: null,
  ...extra,
})

let cleanup = async () => {}
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

async function render(view: CardItemView) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const root = createRoot(host)
  const names = new Map([['hashing', 'Hashing']])
  await act(async () => root.render(<MemoryRouter><CardItem item={view} names={names} /></MemoryRouter>))
  cleanup = () => act(async () => root.unmount())
  return host
}

// the grid's cells in reading order: line 1's two, then line 2's
const cells = (host: HTMLElement) => Array.from(host.firstElementChild!.children)

it.each([
  ['Learn', 'Next: Harbour Lights', '3 of 7 rungs'],
  ['Wait', 'Check opens in 6 days', '6 of 6 rungs'],
  ['Check', 'Next: recall Two-sum map', '5 of 5 rungs'],
  ['Kept', 'Last studied 3 days ago', ''],
  ['Kept', 'Review due: Two-sum map', ''],
])('reads a started card in %s as its name and stage, then "%s" and its count', async (stage, line, count) => {
  const host = await render(item({ started: { steps: steps(stage), line, count: count || null } }))
  expect(cells(host).map((one) => one.textContent)).toEqual(['Sliding window', stage, line, count])
})

it('reads a card not started as its name and problems, then its summary across both columns', async () => {
  const host = await render(item({ problems: '7 problems' }))
  expect(cells(host).map((one) => one.textContent)).toEqual(['Sliding window', '7 problems', 'A window over a contiguous run.'])
})

it('ends a long name\'s summary on what it builds on, each name opening its own card', async () => {
  const name = 'Monotonic stack with a sentinel over a circular array'
  const host = await render(item({ name, problems: '12 problems', requires: ['hashing'] }))
  const [first, right, second] = cells(host)
  expect([first.textContent, right.textContent]).toEqual([name, '12 problems'])
  expect(second.textContent).toBe('A window over a contiguous run. · Builds on Hashing')
  expect(second.querySelector('a')?.getAttribute('href')).toBe('/algorithms/cards/hashing')
  // nothing truncates the name or the line
  expect(host.innerHTML).not.toMatch(/truncate|line-clamp/)
})
