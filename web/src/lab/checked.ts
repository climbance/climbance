import { LAB_WORDS } from '@climb/core'

import type { LabCheck, LabRequest } from '@/api/client'

// a check as the page reads it: `web-app/pages/lab/check.md`

// a slow answer never takes a case or a verdict back
export function newerCheck(held: LabCheck | null, read: LabCheck): LabCheck {
  if (!held) return read
  if (held.id !== read.id) return Date.parse(read.created_at) >= Date.parse(held.created_at) ? read : held
  if (read.state !== 'running') return read
  return held.state === 'running' && read.cases.length >= held.cases.length ? read : held
}

// whether the check sent the request. The lab's clock runs on from one request
// to the next, so the first one after a check starts where the check ended
export const sentBy = (check: LabCheck | null, request: Pick<LabRequest, 'started'> | null) =>
  check !== null && request !== null && request.started >= check.started && (check.ended === null || request.started < check.ended)

const words = LAB_WORDS.check

export function resultOf({ state, right, needed, total, cases }: LabCheck): string {
  if (state === 'running') return words.running(cases.length, total, right)
  if (state === 'no_verdict') return words.unjudged
  if (state === 'passed') return words.passed(right, total)
  return right >= needed ? words.overused : words.failed(right, total)
}

// how the cases met one requirement, or null before any did and where the
// check gave no verdict
export function metIn(check: LabCheck | null, text: string): string | null {
  if (!check || check.state === 'no_verdict' || check.cases.length === 0) return null
  // by its text, since the challenge can have others since
  const found = check.requirements.find((each) => each.text === text)
  if (!found) return null
  if (found.most !== null) return words.called(found.cases, found.most)
  return check.state === 'running' && found.cases === 0 ? null : words.missed(found.cases)
}

// why there is no verdict, or that the verdict is about an earlier system
export function noteOf(check: LabCheck | null): string | null {
  if (check?.stopped) return words.stopped[check.stopped]
  return check?.outdated ? words.outdated : null
}
