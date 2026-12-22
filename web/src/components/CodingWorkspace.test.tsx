// @vitest-environment happy-dom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'

import { PracticePanes, TabbedPane } from '@/components/CodingWorkspace'

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

function Sitting() {
  const [active, setActive] = useState('problem')
  const [open, setOpen] = useState(true)
  const tabs = [
    { id: 'problem', label: 'Problem' },
    { id: 'submissions', label: 'Submissions' },
    ...(open ? [{ id: 'one', label: 'Wrong answer', closeLabel: 'Close', onClose: () => setOpen(false) }] : []),
  ]
  return (
    <PracticePanes
      side={{ tabs, active, onSelect: setActive }}
      problem={
        <TabbedPane label="Problem" tabs={tabs} active={active} onSelect={setActive} deskTabs>
          {active}
        </TabbedPane>
      }
      code={<p>editor</p>}
    />
  )
}

it("switches a phone's panes in one row, an opened submission after Code", async () => {
  /** Two stacked rows both named a tab Problem. */
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  await act(async () => root.render(<Sitting />))
  const row = host.querySelector('[aria-label="Workspace view"]')!
  const tabs = () => Array.from(row.querySelectorAll<HTMLElement>('[role="tab"]'))
  const selected = () => tabs().filter((tab) => tab.getAttribute('aria-selected') === 'true').map((tab) => tab.textContent)
  const press = (label: string) => act(async () => tabs().find((tab) => tab.textContent === label)!.click())
  const hidden = (id: string) => host.querySelector(`#pane-${id}`)!.classList.contains('hidden')

  expect(tabs().map((tab) => tab.textContent)).toEqual(['Problem', 'Submissions', 'Code', 'Wrong answer'])
  await press('Code')
  expect([selected(), hidden('Problem'), hidden('Code')]).toEqual([['Code'], true, false])
  await press('Submissions')
  expect([selected(), hidden('Problem'), hidden('Code')]).toEqual([['Submissions'], false, true])
  await act(async () => row.querySelector<HTMLElement>('[aria-label="Close"]')!.click())
  expect(tabs()).toHaveLength(3)
  await act(async () => root.unmount())
})
