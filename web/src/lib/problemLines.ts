import { problemRecordLabel, techniquesLine } from '@climb/core'

import type { Candidate, Listed } from '@/api/client'
import type { ProblemLine } from '@/components/ProblemRow'

// a listed problem as a line: its techniques beside the title, and the
// user's record as the status mark. `query` names the page the pick came
// from, which the problem's way back returns to
export function listedLine(problem: Listed | Candidate, query: URLSearchParams): ProblemLine {
  return {
    key: problem.problem_id,
    to: `/algorithms/problems/${encodeURIComponent(problem.problem_id)}?${query.toString()}`,
    title: problem.title,
    difficulty: problem.difficulty,
    status: {
      mark: problem.solved_count > 0 ? 'solved' : problem.attempt_count > 0 ? 'attempted' : null,
      label: problemRecordLabel(problem),
    },
    note: techniquesLine(problem.techniques),
    mono: true,
  }
}
