// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import { SittingView } from '@/components/SittingView'

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }))
vi.mock('@/api/client', () => ({ api }))
vi.mock('@/components/CodeEditor', () => ({ CodeEditor: () => null }))
vi.mock('@/knowledge/context', () => ({ useKnowledge: () => ({ user: 'learner' }) }))

const sitting = { id: 'sitting', problem_id: 'problem', ended_at: null }
const attempt = { id: 'attempt', code: 'return 42' }
const unclaimed = '/api/sittings/{sitting_id}/unclaimed'
const submit = '/api/sittings/{sitting_id}/submissions'
const end = '/api/sittings/{sitting_id}/end'
const claim = '/api/attempts/{attempt_id}/claims'

function click(label: string, area: ParentNode = document.body) {
  const button = Array.from(area.querySelectorAll('button')).find((one) => one.textContent === label)
  if (!button) throw new Error(`Missing button: ${label}`)
  return act(async () => button.click())
}

it.each([false, true])('hides the assisted entry on a problem with ended=%s', async (ended) => {
  api.GET.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case '/api/problems/{problem_id}/statement':
      case '/api/sittings/{sitting_id}':
        return { data: { title: 'A problem', statement: 'The statement', last: null,
          sitting: ended ? { ...sitting, ended_at: '2026-12-04T10:00:00Z' } : null } }
      case '/api/problems/{problem_id}':
        return { data: { difficulty: 'medium', attempt_count: 0,
          techniques: ['binary-search', 'binary-search-tree', 'binary-tree'] } }
      case '/api/cards':
        return { data: [{ slug: 'binary-search', technique: 'binary-search', title: 'Binary search' }] }
      case '/api/problems/{problem_id}/carry':
        return { data: {} }
      default:
        return { error: 'No facts for this problem' }
    }
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // a phone's width, where the panes switch by tabs rather than resize
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () => root.render(
      <MemoryRouter initialEntries={[ended ? '/?sitting=sitting' : '/']}>
        <SittingView problemId="problem" drilled={null} card={null} from={{ kind: 'board' }} />
      </MemoryRouter>,
    ))
    const links = Array.from(host.querySelectorAll('ul[aria-label="Techniques"] a'))
    expect(links.map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Binary search', '/algorithms/techniques/binary-search'],
      ['Binary search tree', '/algorithms/techniques/binary-search-tree'],
      ['Binary tree', '/algorithms/techniques/binary-tree'],
    ])
    expect(host.querySelector('details a[href="/algorithms/cards/binary-search"]')).toBeTruthy()
    const buttons = Array.from(host.querySelectorAll('button'))
    const submitButton = buttons.find(button => button.textContent === 'Submit')
    expect(submitButton?.disabled).toBe(ended)
    expect(buttons.some(button => button.textContent === 'End session')).toBe(false)
    const codePanel = host.querySelector('#pane-Code')
    await click('Code', host)
    expect(host.querySelector('[aria-controls="pane-Code"]')?.getAttribute('aria-pressed')).toBe('true')
    await click('Problem', host)
    expect(host.querySelector('#pane-Code')).toBe(codePanel)
    expect(buttons.some(button => button.textContent === 'Start assisted sitting')).toBe(false)
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it.each([false, true])('leaves review optional for a sitting with solved=%s', async (solved) => {
  const submission = {
    sitting,
    attempt: { ...attempt, solved },
    verification: { results: [] },
    failure: null,
  }
  let claimed = false
  api.GET.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case '/api/sittings/{sitting_id}':
        return { data: { sitting, title: 'A problem', statement: 'The statement', last: null } }
      case '/api/problems/{problem_id}/carry':
        return { data: {} }
      case unclaimed:
        return { data: { techniques: ['heap'], attempts: claimed ? [] : [
          { attempt: submission.attempt, modes: solved ? ['none'] : ['syntax'] },
        ] } }
      default:
        return { error: 'No facts for this problem' }
    }
  })
  api.POST.mockReset().mockImplementation(async (path: string) => {
    switch (path) {
      case submit:
        return { data: submission }
      case end:
        return { data: { sitting: { ...sitting, ended_at: '2026-12-04T10:00:00Z' } } }
      case claim:
        claimed = true
        return { data: {} }
      default:
        throw new Error(`Unexpected POST: ${path}`)
    }
  })

  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () => root.render(
      <MemoryRouter initialEntries={['/?sitting=sitting']}>
        <SittingView problemId="problem" drilled="heap" card={null} from={{ kind: 'board' }} />
      </MemoryRouter>,
    ))
    await click('Submit')
    if (!solved) {
      expect(host.textContent).not.toContain('Review attempts')
      await click('End session')
      await click('End', document.querySelector('[role="alertdialog"]')!)
      expect(host.textContent).toContain('This sitting has ended')
    }
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(api.GET).not.toHaveBeenCalledWith(unclaimed, expect.anything())

    await click('Review attempts')
    const review = document.querySelector('[role="dialog"]')!
    expect(review.textContent).toContain(attempt.code)
    await click('sure', review)
    await click('Save', review)
    expect(api.POST).toHaveBeenCalledWith(claim, expect.objectContaining({
      body: { techniques: ['heap'], declined: false, confidence: 'sure' },
    }))
    expect(api.POST).not.toHaveBeenCalledWith('/api/attempts/{attempt_id}/labels', expect.anything())

    await click('Review attempts')
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('You’ve already reviewed all submissions')
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
