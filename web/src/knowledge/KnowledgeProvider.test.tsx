// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'

import { forgetSession, rememberSession, savedSession } from '@/lib/offlineSession'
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

function session(owner = user, lifetime = 60_000) {
  return {
    data: { user_id: owner },
    response: new Response(null, {
      headers: { 'x-session-expires': new Date(Date.now() + lifetime).toISOString() },
    }),
  }
}

async function launch(online = true) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  api.GET.mockImplementation(async (path: string, init?: { headers?: Record<string, string> }) => {
    if (path === '/api/me') return session()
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
  localStorage.clear()
  vi.restoreAllMocks()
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

it.each(['unknown', 'expired'])('requires sign-in offline when the session is %s', async (state) => {
  if (state === 'expired') {
    localStorage.setItem('climb:offline-session', JSON.stringify({ user, expires: Date.now() - 1000 }))
  }
  await launch(false)
  expect(api.GET).not.toHaveBeenCalled()
  expect(current.user).toBeNull()
  expect(current.snapshot).toBeNull()
  expect(current.sync.error).toContain('sign in')
})

it('reopens offline without account requests and keeps the last successful sync time', async () => {
  api.POST.mockResolvedValue({ data: { user_id: user, records: [], cursor: {}, refused: [] } })
  await launch()
  await act(async () => { await current.add('attempt', { course: 'test' }) })
  await cleanup()
  api.GET.mockClear()
  api.POST.mockClear()
  await launch(false)
  expect(api.GET).not.toHaveBeenCalled()
  expect(api.POST).not.toHaveBeenCalled()
  expect(current.snapshot).toEqual({ courses: [] })
  expect(current.outbox).toBe(1)
  expect(current.offline).toBe(true)
  const last = current.sync.lastAt
  expect(last).toBeTruthy()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  api.POST.mockRejectedValue(new Error('Unavailable'))
  await act(async () => { await current.resync() })
  expect(current.sync.lastAt).toBe(last)
  expect(current.outbox).toBe(1)
})

it('withholds pending answers if reconnecting names another account', async () => {
  rememberSession(user, session().response)
  await launch(false)
  await act(async () => { await current.add('attempt', { course: 'test' }) })
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  api.GET.mockResolvedValue(session('next'))
  await act(async () => { await current.resync() })
  expect(api.POST).not.toHaveBeenCalled()
  expect(savedSession()?.user).toBe('next')
  await expect(current.add('attempt', {})).rejects.toThrow()
  const original = await Copy.open(user, engine(user))
  expect(await original.outbox()).toBe(1)
  original.close()
})

it.each(['switch', 'sign-out'])('closes the active copy on a %s in another tab', async (action) => {
  rememberSession(user, session().response)
  await launch(false)
  if (action === 'switch') rememberSession('next', session('next').response)
  else forgetSession()
  await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: 'climb:offline-session' })) })
  await expect(current.add('attempt', {})).rejects.toThrow()
  await expect(current.add('session', {})).resolves.toBeUndefined()
  expect(api.POST).not.toHaveBeenCalled()
})

it.each(['discard', { deletedUser: user }] as const)('erases the copy and offline access on leave %j', async (choice) => {
  api.POST.mockRejectedValue(new Error('offline'))
  api.DELETE.mockResolvedValue({ response: new Response(null, { status: 204 }) })
  await launch()
  await act(async () => { await current.add('attempt', { course: 'test' }) })
  expect(savedSession()?.user).toBe(user)
  await act(async () => { await current.leave(choice) })
  expect(savedSession()).toBeNull()
  const empty = await Copy.open(user, engine(user))
  expect(await empty.records()).toEqual([])
  expect(await empty.snapshot()).toBeUndefined()
  empty.close()
})
