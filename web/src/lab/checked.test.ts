import { LAB_WORDS } from '@climb/core'
import { expect, it } from 'vitest'

import type { LabCheck } from '@/api/client'
import { metIn, newerCheck, resultOf, sentBy } from '@/lab/checked'

const check = (given: Partial<LabCheck>) =>
  ({ id: 'k', created_at: '2027-01-01T00:00:00Z', state: 'running', cases: [], right: 0, needed: 9, total: 10, requirements: [], started: 3, ended: null, ...given }) as LabCheck
const cases = (count: number) => Array.from({ length: count }, () => ({})) as LabCheck['cases']

it('takes back no case and no verdict for a slow answer', () => {
  const [one, two] = [check({ cases: cases(1) }), check({ cases: cases(2) })]
  const ended = check({ state: 'passed', cases: cases(10) })
  expect(newerCheck(one, two)).toBe(two)
  expect(newerCheck(two, one)).toBe(two)
  expect(newerCheck(ended, two)).toBe(ended)
  // read again once the system changed, and changed back
  const outdated = { ...ended, outdated: true }
  expect(newerCheck(ended, outdated)).toBe(outdated)
  expect(newerCheck(outdated, ended)).toBe(ended)
  const later = check({ id: 'l', created_at: '2027-01-02T00:00:00Z' })
  expect(newerCheck(ended, later)).toBe(later)
  expect(newerCheck(later, ended)).toBe(later)
})

it('tells a request of the check from the ones before and after it', () => {
  const ended = check({ state: 'passed', ended: 33 })
  expect([0, 3, 30, 33].map((started) => sentBy(ended, { started }))).toEqual([false, true, true, false])
  expect(sentBy(check({}), { started: 40 })).toBe(true)
  expect(sentBy(null, { started: 3 })).toBe(false)
})

it('says that the limit failed a check whose answers were right', () => {
  const requirements = [{ text: 'Few calls.', cases: 6, most: 5 }]
  const failed = check({ state: 'failed', right: 10, cases: cases(10), requirements })
  expect(resultOf(failed)).toBe(LAB_WORDS.check.overused)
  expect(metIn(failed, 'Few calls.')).toBe(LAB_WORDS.check.called(6, 5))
  // the challenge has another requirement since
  expect(metIn(failed, 'Other.')).toBeNull()
})
