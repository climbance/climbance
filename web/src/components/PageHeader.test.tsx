// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { PageHeader } from '@/components/PageHeader'

let cleanup: (() => Promise<void>) | undefined
afterEach(async () => {
  await cleanup?.()
  document.body.innerHTML = ''
})

const TOPIC = 'Dictionaries, sets and what a lookup costs as the collection grows'

it('keeps a long crumb on one line and its full name for a hover and a screen reader', async () => {
  /** The crumb is cut by CSS alone: its text and its title both hold the full name. */
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const crumbs = [
    { href: '/knowledge', label: 'Fundamentals' },
    { href: '/knowledge/python#lookup', label: TOPIC },
  ]
  await act(async () =>
    root.render(<MemoryRouter><PageHeader breadcrumbs={crumbs} title="Dictionaries" /></MemoryRouter>),
  )
  cleanup = () => act(async () => root.unmount())
  const link = [...host.querySelectorAll('nav a')].find((a) => a.textContent === TOPIC)!
  expect(link.getAttribute('title')).toBe(TOPIC)
  expect(link.className).toContain('truncate')
})
