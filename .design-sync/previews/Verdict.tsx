import { Verdict } from 'climbance'

const ATTEMPT = {
  id: 'a-3f9a1c2e',
  user_id: 'u-4f9c2a',
  problem_id: 'p-8b21d0f4',
  finished_at: '2026-09-18T09:00:00Z',
  solved: false,
}

const SITTING = {
  id: 's-c04e7a93',
  user_id: 'u-4f9c2a',
  problem_id: 'p-8b21d0f4',
  started_at: '2026-09-18T08:40:00Z',
  cold: false,
}

const VERIFICATION = {
  id: 'v-51d6be08',
  attempt_id: 'a-3f9a1c2e',
  created_at: '2026-09-18T09:00:00Z',
  cap_ms: 2000,
  runner: 'container/cpython-3.14',
}

export const WrongAnswer = () => (
  <Verdict
    submitted={{
      attempt: ATTEMPT,
      sitting: SITTING,
      verification: {
        ...VERIFICATION,
        results: [
          { case_id: 'c1', outcome: 'passed', elapsed_ms: 3 },
          { case_id: 'c2', outcome: 'passed', elapsed_ms: 4 },
          { case_id: 'c3', outcome: 'wrong', elapsed_ms: 5 },
          { case_id: 'c4', outcome: 'timeout' },
          { case_id: 'c5', outcome: 'crashed', error: "TypeError: 'int' object is not iterable" },
        ],
      },
      failure: {
        case_id: 'c3',
        outcome: 'wrong',
        args: [[1, 4, 1, 1], 8],
        expected: 3,
        returned: 4,
        returned_kept: true,
        error: null,
      },
    }}
  />
)

export const Crashed = () => (
  <Verdict
    submitted={{
      attempt: ATTEMPT,
      sitting: SITTING,
      verification: {
        ...VERIFICATION,
        results: [
          { case_id: 'c1', outcome: 'passed', elapsed_ms: 2 },
          { case_id: 'c2', outcome: 'crashed', error: 'IndexError: list index out of range' },
          { case_id: 'c3', outcome: 'crashed', error: 'IndexError: list index out of range' },
        ],
      },
      failure: {
        case_id: 'c2',
        outcome: 'crashed',
        args: [[], 3],
        expected: -1,
        returned: null,
        returned_kept: false,
        error: [
          'Traceback (most recent call last):',
          '  File "solution.py", line 4, in solve',
          '    lo, hi = 0, xs[-1]',
          'IndexError: list index out of range',
        ].join('\n'),
      },
    }}
  />
)

export const TimedOut = () => (
  <Verdict
    submitted={{
      attempt: ATTEMPT,
      sitting: SITTING,
      verification: {
        ...VERIFICATION,
        results: [
          { case_id: 'c1', outcome: 'passed', elapsed_ms: 3 },
          { case_id: 'c2', outcome: 'passed', elapsed_ms: 2 },
          { case_id: 'c3', outcome: 'passed', elapsed_ms: 6 },
          { case_id: 'c4', outcome: 'timeout' },
        ],
      },
      failure: {
        case_id: 'c4',
        outcome: 'timeout',
        args: [[1000000000, 999999999, 1], 3],
        expected: 1000000000,
        returned: null,
        returned_kept: false,
        error: null,
      },
    }}
  />
)

export const Solved = () => (
  <Verdict
    submitted={{
      attempt: { ...ATTEMPT, solved: true },
      sitting: SITTING,
      verification: {
        ...VERIFICATION,
        results: Array.from({ length: 12 }, (_, i) => ({
          case_id: `c${i + 1}`,
          outcome: 'passed' as const,
          elapsed_ms: 2 + (i % 4),
        })),
      },
      failure: null,
    }}
  />
)
