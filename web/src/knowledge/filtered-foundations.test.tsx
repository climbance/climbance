import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it } from 'vitest'

import { learnerLog, learnerView, loadSnapshot, queueStart } from '@climb/core'

import { KnowledgeContext } from '@/knowledge/context'
import { filteredScope } from '@/knowledge/filtered'
import { ModulePage } from '@/pages/ModulePage'

import snapshot from '../../../tests/fixtures/knowledge/foundations.json'

it('shows Foundations topics from a mixed-level browser copy and scopes old queue links', () => {
  const markup = renderToStaticMarkup(
    <KnowledgeContext.Provider value={{
      ready: true, user: 'learner', snapshot, records: [], outbox: 0,
      sync: { running: false, error: null, lastAt: null },
      resync: async () => {}, add: async () => {}, leave: async () => 0,
    }}>
      <MemoryRouter initialEntries={['/knowledge/modules/mixed']}>
        <Routes><Route path="/knowledge/modules/:module" element={<ModulePage />} /></Routes>
      </MemoryRouter>
    </KnowledgeContext.Provider>,
  )
  expect(markup).toContain('Core topic')
  expect(markup).toContain('Foundations · 0/1 passed')
  expect(markup).not.toMatch(/Unreleased topic|Associate|Not yet open/)

  const learner = learnerView(loadSnapshot(snapshot), learnerLog([]))
  const scope = filteredScope(new URLSearchParams('module=mixed&topic=later&level=1'), learner.catalog!)
  const start = queueStart('drill', scope, { ...learner, newLimit: 10 })
  expect(start?.queue.scope.map((q) => q.id)).toEqual(['f0'])
})
