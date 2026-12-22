// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { NavMenu } from '@/components/NavMenu'

const api = vi.hoisted(() => ({ GET: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))
vi.mock('@/components/AccountMenu', () => ({ AccountMenu: () => null }))
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => null }))

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

async function render(answer: Promise<object>) {
  api.GET.mockReturnValue(answer)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<MemoryRouter initialEntries={['/algorithms']}><NavMenu /></MemoryRouter>))
  const labels = Array.from(host.querySelectorAll('a:not([aria-label])'), (one) => one.textContent)
  await act(async () => root.unmount())
  return labels
}

const EVERY = ['AI Engineering', 'Algorithms', 'Fundamentals']

it.each([
  { features: [], labels: ['Algorithms', 'Fundamentals'] },
  { features: ['lab'], labels: EVERY },
])('lists the sections of a user answered by $features', async ({ features, labels }) => {
  expect(await render(Promise.resolve({ data: { features } }))).toEqual(labels)
})

it('draws the last answer until the account answers', async () => {
  /** The first entry arriving late would move the others. */
  await render(Promise.resolve({ data: { features: ['lab'] } }))

  expect(await render(new Promise(() => {}))).toEqual(EVERY)
})
