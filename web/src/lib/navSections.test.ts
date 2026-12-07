import { expect, it } from 'vitest'

import { markedTab } from '@/lib/navSections'

const tabs = [
  { label: 'Overview', href: '/knowledge' },
  { label: 'Python', href: '/knowledge/python' },
]

it.each(['/knowledge/python', '/knowledge/py', '/knowledge/py/sequences', '/knowledge/python/lessons/slicing'])(
  'marks the module on %s, whichever way the path spells it',
  (path) => {
    /** A module's own pages and everything under them mark the module, never the Overview. */
    expect(markedTab(path, tabs)?.label).toBe('Python')
  },
)

it('marks the Overview on the overview and the queue', () => {
  /** A path naming no module stays with the Overview. */
  expect(markedTab('/knowledge', tabs)?.label).toBe('Overview')
  expect(markedTab('/knowledge/queue', tabs)?.label).toBe('Overview')
})
