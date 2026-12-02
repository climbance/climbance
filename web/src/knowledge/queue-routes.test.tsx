import type { ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import App from '@/App'
import { KnowledgeContext, type Knowledge } from '@/knowledge/context'

import snapshot from '../../../tests/fixtures/knowledge/module-order.json'

vi.mock('@/components/AccountMenu', () => ({ AccountMenu: () => null }))
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => null }))
vi.mock('react-router', async (original) => ({
  ...await original<typeof import('react-router')>(),
  // The static render can inspect the destination before navigation runs.
  Navigate: ({ to }: { to: string }) => <span data-redirect={to} />,
}))
vi.mock('@/knowledge/KnowledgeProvider', () => ({
  KnowledgeProvider: ({ children }: { children: ReactNode }) => children,
}))

const knowledge: Knowledge = {
  ready: true, user: 'learner', records: [], outbox: 0,
  sync: { running: false, error: null, lastAt: null },
  resync: async () => {}, add: async () => {}, leave: async () => 0,
  snapshot: {
    ...snapshot,
    courses: snapshot.courses.map((course) => course.slug !== 'ai-eng' ? course : {
      ...course,
      definition: { ...course.definition, kinds: ['concept', 'estimate', 'trace'] },
      questions: [
        ...course.questions,
        { ...course.questions[0], id: 'estimate', kind: 'estimate', prompt: 'Estimate the total' },
        { ...course.questions[0], id: 'trace', kind: 'trace', level: 1 },
      ],
    }),
  },
}

async function render(path: string, copy = knowledge) {
  const stream = await renderToReadableStream(
    <KnowledgeContext.Provider value={copy}>
      <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
    </KnowledgeContext.Provider>,
  )
  await stream.allReady
  return new Response(stream).text()
}

const study = '/ai-engineering/drills/study'
const filtered = '?mode=filtered&module=ai-eng'

it.each([
  '',
  filtered,
  `${filtered}&kind=trace`,
  `${filtered}&kind=concept`,
  '?mode=review&module=ai-eng&kind=estimate',
  '?mode=filtered&module=py&kind=estimate',
])(
  'returns an invalid AI drill study link to the picker (%s)', async (query) => {
    const markup = await render(study + query)
    expect(markup).toContain('data-redirect="/ai-engineering/drills"')
  },
)

it('opens the released drill kind even with an outside-test parameter', async () => {
  const markup = await render(`${study}${filtered}&kind=estimate&delayed=outside`)
  expect(markup).toContain('Estimate the total')
  expect(markup).not.toContain('data-redirect=')
})

it('waits for the catalog before checking whether the drill kind is released', async () => {
  const markup = await render(`${study}${filtered}&kind=estimate`, { ...knowledge, snapshot: null })
  expect(markup).toContain('Loading the queue…')
  expect(markup).not.toContain('data-redirect=')
})

it('opens Continue on the Knowledge queue with no query', async () => {
  const markup = await render('/knowledge/queue')
  expect(markup).toContain('>Continue</h1>')
})

it('keeps the Knowledge filtered queue when its requested kind is gone', async () => {
  const markup = await render(`/knowledge/queue${filtered}&kind=trace`)
  expect(markup).toContain('>Filtered</h1>')
  expect(markup).not.toContain('data-redirect=')
})
