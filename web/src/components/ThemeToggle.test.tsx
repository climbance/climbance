// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

import { ThemeToggle } from '@/components/ThemeToggle'
import { follow } from '@/lib/theme'

it('lets the viewer override the device and return to live system changes', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const media = Object.assign(new EventTarget(), { matches: true })
  vi.stubGlobal('matchMedia', () => media)
  const stop = follow()
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const scheme = () => document.documentElement.dataset.theme
  const device = (dark: boolean) => {
    media.matches = dark
    media.dispatchEvent(new Event('change'))
  }
  async function select(label: string) {
    const trigger = host.querySelector('button')!
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    const options = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitemradio"]'))
    const checked = options.find((item) => item.getAttribute('aria-checked') === 'true')
    expect(trigger.getAttribute('aria-label')).toBe(`Theme, ${checked?.textContent}`)
    await act(async () => options.find((item) => item.textContent === label)!.click())
    expect(trigger.getAttribute('aria-label')).toBe(`Theme, ${label}`)
  }
  try {
    await act(async () => root.render(<ThemeToggle />))
    expect(scheme()).toBe('dark')
    await select('Light')
    expect(localStorage.getItem('climb:theme')).toBe('light')
    device(false)
    device(true)
    expect(scheme()).toBe('light')
    await select('Dark')
    device(false)
    expect(scheme()).toBe('dark')
    await select('System')
    expect(localStorage.getItem('climb:theme')).toBeNull()
    expect(scheme()).toBe('light')
    await act(async () => root.render(null))
    device(true)
    expect(scheme()).toBe('dark')
  } finally {
    stop()
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
