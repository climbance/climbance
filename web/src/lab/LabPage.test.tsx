// @vitest-environment happy-dom
import { NOT_FOUND } from '@climb/core'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { LabPage } from '@/lab/LabPage'

const api = vi.hoisted(() => ({ GET: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))
vi.mock('@/components/AccountMenu', () => ({ AccountMenu: () => null }))
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => null }))
vi.mock('@/components/CodeEditor', () => ({
  CodeEditor: ({ initial, onChange }: { initial: () => string; onChange: (code: string) => void }) => (
    <button data-editor onClick={() => onChange('edited')}>
      {initial()}
    </button>
  ),
}))

let cleanup = async () => {}
beforeEach(() => sessionStorage.clear())
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

async function render(features: string[]) {
  api.GET.mockImplementation(async (path: string) => {
    if (path === '/api/me') return { data: { features } }
    return features.includes('lab') ? { data: { code: 'starter' } } : { error: { detail: 'Not Found' } }
  })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<MemoryRouter><LabPage /></MemoryRouter>))
  cleanup = async () => act(async () => root.unmount())
  return { host, editor: host.querySelector<HTMLButtonElement>('[data-editor]') }
}

it('opens on the starter code, then on the draft', async () => {
  const { editor } = await render(['lab'])
  expect(editor?.textContent).toBe('starter')
  await act(async () => editor?.click())
  await cleanup()

  expect((await render(['lab'])).editor?.textContent).toBe('edited')
})

it('reads as a missing page to a user the lab does not answer', async () => {
  sessionStorage.setItem('climb.lab.draft', 'edited')

  const { host, editor } = await render([])
  expect(editor).toBeNull()
  expect(host.querySelector('h1')?.textContent).toBe(NOT_FOUND)
})
