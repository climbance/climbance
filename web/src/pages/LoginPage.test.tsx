// @vitest-environment happy-dom
import { APP_HOME, continueWith } from '@climb/core'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { LoginPage } from '@/pages/LoginPage'
import { listenForInstall } from '@/lib/install'

const api = vi.hoisted(() => ({ GET: vi.fn() }))
vi.mock('@/api/client', async (original) => ({ ...(await original<object>()), api }))
vi.mock('react-router', async (original) => ({
  ...(await original<typeof import('react-router')>()),
  Navigate: ({ to }: { to: string }) => <span data-redirect={to} />,
}))

type Answer = { data?: object; error?: string }

async function render(me: Answer | Promise<Answer>) {
  api.GET.mockReset().mockImplementation(async (path: string) =>
    path === '/api/me' ? me : { data: { providers: ['google'], dev_login: null } },
  )
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<MemoryRouter><LoginPage /></MemoryRouter>))
  cleanup = () => act(async () => root.unmount())
  return host
}
let cleanup = async () => {}
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

it('sends a browser holding a session into the app', async () => {
  const host = await render({ data: { user_id: 'u-4f9c2a', features: [] } })
  expect(host.querySelector('[data-redirect]')?.getAttribute('data-redirect')).toBe(APP_HOME)
  expect(host.textContent).not.toContain(continueWith('google'))
})

it('offers the providers to a browser holding no session', async () => {
  const host = await render({ error: 'Not signed in' })
  expect(host.querySelector('[data-redirect]')).toBeNull()
  expect(host.querySelector('a[href="/api/auth/google"]')?.textContent).toBe(continueWith('google'))
})

it('holds the providers back until the session is answered', async () => {
  const host = await render(new Promise<Answer>(() => {}))
  expect(host.querySelector('a[href="/api/auth/google"]')).toBeNull()
})

it('uses a pending browser offer once and hides installation after success', async () => {
  listenForInstall()
  const prompt = vi.fn(async () => {})
  const offer = new Event('beforeinstallprompt', { cancelable: true })
  window.dispatchEvent(Object.assign(offer, { prompt }))
  expect(offer.defaultPrevented).toBe(true)
  const host = await render({ error: 'Not signed in' })
  const button = Array.from(host.querySelectorAll('button')).find(
    (one) => one.textContent?.includes('Install Climbance'),
  )!
  await act(async () => button.click())
  expect(prompt).toHaveBeenCalledOnce()
  await act(async () => { window.dispatchEvent(new Event('appinstalled')) })
  expect(host.textContent).not.toContain('Install Climbance')
})
