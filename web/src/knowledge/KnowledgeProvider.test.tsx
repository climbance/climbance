// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'

import { KnowledgeProvider } from './KnowledgeProvider'
import { Copy, eraseCopy } from './copy'
import { useKnowledge, type Knowledge } from './context'
import { engine } from './transport'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }))
vi.mock('@/api/client', () => ({ api, LOGIN: '/login' }))

const user = 'journey-learner'
const content = JSON.stringify({ courses: [] })
let current: Knowledge
let cleanup: () => Promise<void>

function Reader() {
  const knowledge = useKnowledge()
  useEffect(() => { current = knowledge }, [knowledge])
  return null
}

async function launch() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  api.GET.mockImplementation(async (path: string, init?: { headers?: Record<string, string> }) => {
    if (path === '/api/me') return { data: { user_id: user } }
    if (init?.headers?.['if-none-match']) return { response: new Response(null, { status: 304 }) }
    return { data: content, response: new Response(content, { headers: { etag: 'v1' } }) }
  })
  const root = createRoot(document.createElement('div'))
  cleanup = () => act(async () => root.unmount())
  await act(async () => root.render(<KnowledgeProvider><Reader /></KnowledgeProvider>))
  await act(async () => { await current.resync() })
}

afterEach(async () => {
  await cleanup?.()
  await eraseCopy(user)
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

it('retains offline answers and cached content through a failed sign-out, then syncs for their owner', async () => {
  api.POST.mockRejectedValue(new Error('offline'))
  await launch()
  expect(current.snapshot).toEqual({ courses: [] })
  await act(async () => { await current.add('attempt', { course: 'test', id: 'q', ok: true }) })
  const id = current.records[0].client_id
  await act(async () => { expect(await current.leave('sync')).toBe(1) })
  expect(api.DELETE).not.toHaveBeenCalled()
  api.DELETE.mockResolvedValue({ response: new Response(null, { status: 503 }), error: 'offline' })
  await expect(current.leave('discard')).rejects.toThrow('offline')
  expect(api.DELETE).toHaveBeenCalledWith('/api/session', { params: { query: { user_id: user } } })
  const reopened = await Copy.open(user, engine(user))
  try {
    expect((await reopened.records()).map(r => r.client_id)).toEqual([id])
    expect(await reopened.outbox()).toBe(1)
  } finally {
    reopened.close()
  }
  api.POST.mockResolvedValue({ data: { user_id: user, records: [], cursor: {}, refused: [] } })
  await act(async () => { await current.resync() })
  expect(api.POST).toHaveBeenLastCalledWith('/api/knowledge/sync', {
    body: expect.objectContaining({ user_id: user, records: [expect.objectContaining({ client_id: id })] }),
  })
  expect(current.outbox).toBe(0)
})
