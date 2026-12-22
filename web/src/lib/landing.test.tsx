// @vitest-environment happy-dom
import { act, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useHashLanding } from '@/lib/hashLanding'
import { useMarkedInView } from '@/lib/markedInView'

let resized: (() => void)[] = []
beforeEach(() => {
  resized = []
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private readonly run: () => void
      constructor(run: () => void) {
        this.run = run
        resized.push(run)
      }
      observe() {}
      disconnect() {
        resized = resized.filter((one) => one !== this.run)
      }
    },
  )
})
afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

async function mount(node: React.ReactNode) {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  await act(async () => root.render(node))
  return { host, root }
}

it('lands again when the page changes height, until the reader moves', async () => {
  /** A font loading late moved the heading off the top of the window. */
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
  function Page() {
    useHashLanding('#part', true)
    return <h2 id="part">Part</h2>
  }
  const { root } = await mount(<Page />)
  resized.forEach((run) => run())
  expect(scroll).toHaveBeenCalledTimes(2)

  window.dispatchEvent(new Event('wheel'))
  expect(resized).toEqual([])
  await act(async () => root.unmount())
})

it.each([
  { side: 'right', at: { left: 500, right: 560 }, moved: 176 },
  { side: 'left', at: { left: -40, right: 20 }, moved: -56 },
])('scrolls the row to a selected link past its $side edge', async ({ at, moved }) => {
  /** The last module's tab sat outside a phone's width. */
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return (this.tagName === 'A' ? at : { left: 0, right: 400 }) as DOMRect
  })
  vi.stubGlobal('getComputedStyle', () => ({ fontSize: '16px' }))
  function Row() {
    const row = useRef<HTMLElement>(null)
    useMarkedInView(row, [], '1rem')
    return (
      <nav ref={row}>
        <a aria-current="page">Python</a>
      </nav>
    )
  }
  const scroll = vi.spyOn(Element.prototype, 'scrollBy').mockImplementation(() => {})
  const { root } = await mount(<Row />)
  expect(scroll).toHaveBeenLastCalledWith({ left: moved })
  await act(async () => root.unmount())
})
