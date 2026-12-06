import { CaseStrip } from 'climbance'

export const Mixed = () => (
  <CaseStrip
    results={[
      { case_id: 'c1', outcome: 'passed', elapsed_ms: 3 },
      { case_id: 'c2', outcome: 'passed', elapsed_ms: 4 },
      { case_id: 'c3', outcome: 'wrong', elapsed_ms: 5 },
      { case_id: 'c4', outcome: 'timeout' },
      { case_id: 'c5', outcome: 'crashed', error: "TypeError: 'int' object is not iterable" },
    ]}
  />
)

export const AllPassed = () => (
  <CaseStrip
    results={Array.from({ length: 8 }, (_, i) => ({
      case_id: `c${i + 1}`,
      outcome: 'passed' as const,
      elapsed_ms: 2 + (i % 3),
    }))}
  />
)

const OUTCOMES = ['passed', 'passed', 'passed', 'passed', 'wrong', 'passed', 'timeout'] as const

export const ManyCasesWrap = () => (
  <div className="max-w-64">
    <CaseStrip
      results={Array.from({ length: 42 }, (_, i) => ({
        case_id: `c${i + 1}`,
        outcome: OUTCOMES[i % OUTCOMES.length],
        elapsed_ms: 3,
      }))}
    />
  </div>
)

export const InARecallResult = () => (
  <div className="space-y-2">
    <p className="font-medium text-verdict-passed">Recalled: 6 of 6 cases passed</p>
    <CaseStrip
      results={Array.from({ length: 6 }, (_, i) => ({ case_id: `c${i + 1}`, outcome: 'passed' as const, elapsed_ms: 2 }))}
    />
    <p className="text-meta text-muted-foreground">No hint taken</p>
  </div>
)
