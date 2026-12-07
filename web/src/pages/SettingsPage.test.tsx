// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { KnowledgeContext } from '@/knowledge/context'
import { SettingsPage } from '@/pages/SettingsPage'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))

let cleanup = async () => {}
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

async function render(add: (kind: string, line: object) => Promise<void>) {
  api.GET.mockReset().mockImplementation(async (path: string) => {
    if (path === '/api/me') return { data: { user_id: 'u-4f9c2a', email: 'a@example.invalid', author: false, accounts: [] } }
    if (path === '/api/devices') return { data: [] }
    return { error: `Unexpected GET: ${path}` }
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () =>
    root.render(
      <KnowledgeContext.Provider value={{
        ready: true, user: 'learner', snapshot: null, records: [], outbox: 0,
        sync: { running: false, error: null, lastAt: null },
        resync: async () => {}, add, leave: async () => 0,
      } as never}>
        <MemoryRouter><SettingsPage /></MemoryRouter>
      </KnowledgeContext.Provider>,
    ),
  )
  cleanup = async () => {
    await act(async () => root.unmount())
    host.remove()
  }
  return host
}

async function typeAndLeave(host: HTMLElement, id: string, value: string) {
  const input = host.querySelector<HTMLInputElement>(`#${id}`)!
  await act(async () => {
    input.focus()
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => input.blur())
}

it('saves a valid field as the user leaves it, and says so beside it', async () => {
  const add = vi.fn(async () => {})
  const host = await render(add)
  await typeAndLeave(host, 'exam_size', '25')
  expect(add).toHaveBeenCalledWith('setting', { name: 'exam_size', n: 25 })
  expect(host.querySelector('[role="status"]')?.textContent).toBe('Saved')
  expect(host.textContent).not.toContain('Save the settings')
})

it('keeps an out-of-range value unsaved, and shows the range under the field', async () => {
  const add = vi.fn(async () => {})
  const host = await render(add)
  await typeAndLeave(host, 'new_per_day', '900')
  expect(add).not.toHaveBeenCalled()
  expect(host.querySelector('#new_per_day-range')?.textContent).toBe('0 to 200')
})
