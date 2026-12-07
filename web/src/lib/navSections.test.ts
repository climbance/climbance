import { expect, it } from 'vitest'

import { markedTab } from '@/lib/navSections'

const tabs = [
  { label: 'Overview', href: '/knowledge' },
  { label: 'Python', href: '/knowledge/python' },
]

it.each([
  ['the module page by its full name', '/knowledge/python'],
  ['the module page by its short name', '/knowledge/py'],
  ['a subtopic page by the full name', '/knowledge/python/sequences'],
  ['a subtopic page by the short name', '/knowledge/py/sequences'],
  ['a lesson link by the short name', '/knowledge/py/lessons/slicing'],
])('marks the module on %s', (_, path) => {
  /** A module's pages mark the module, never the Overview, whichever name the path uses. */
  expect(markedTab(path, tabs)?.label).toBe('Python')
})

it('marks the Overview on the overview and the queue', () => {
  /** A path naming no module stays with the Overview. */
  expect(markedTab('/knowledge', tabs)?.label).toBe('Overview')
  expect(markedTab('/knowledge/queue', tabs)?.label).toBe('Overview')
})
