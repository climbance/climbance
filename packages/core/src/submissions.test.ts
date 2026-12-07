import { describe, expect, it } from 'vitest';

import { codeAgainstEditor, submissionRead, submissionRows, verdictTitle } from './submissions';

const NOW = new Date('2026-12-05T12:00:00Z').getTime();

describe('the submissions', () => {
  it('names a submission by its verdict, a failure by its first failing case', () => {
    expect(verdictTitle(true, null)).toBe('Solved');
    expect(verdictTitle(false, 'wrong')).toBe('Wrong answer');
    expect(verdictTitle(false, 'timeout')).toBe('Timed out');
  });

  it('marks the rows of the current sitting, a timed one and an assisted one', () => {
    const row = {
      attempt_id: 'a', finished_at: '2026-12-05T11:00:00Z', solved: false, passed: 1,
      cases: 3, outcome: 'wrong' as const, time_to_solve_sec: 75, timed: false, current: true, assistance: null, reviewed: false,
    };
    const [mine, other] = submissionRows(
      [row, { ...row, attempt_id: 'b', current: false, timed: true, assistance: 'assisted' as const }],
      NOW,
    );
    expect([mine.title, mine.cases, mine.time, mine.marks]).toEqual(['Wrong answer', '1 / 3 cases passed', '1:15', ['this session']]);
    expect(other.marks).toEqual(['timed', 'assisted']);
  });

  it('shows the failing case under the parameter names', () => {
    const view = submissionRead(
      {
        attempt: { id: 'a', user_id: 'u', problem_id: 'p', finished_at: '2026-12-05T11:00:00Z', solved: false, code: 'x', sitting_id: 's1' },
        verification: { results: [{ case_id: 'c1', outcome: 'passed' }, { case_id: 'c2', outcome: 'wrong' }] },
        failure: { case_id: 'c2', outcome: 'wrong', args: [[3, 2, 4], 6], expected: [1, 2], returned: [0, 0], error: null },
        current: false,
        reviewed: false,
      } as never,
      ['nums', 'target'],
    );
    expect(view.cases).toBe('1 of 2 cases passed');
    expect(view.failure?.title).toBe('Case 2: wrong answer');
    expect(view.failure?.inputs).toEqual([
      { name: 'nums', text: '[3,2,4]' },
      { name: 'target', text: '6' },
    ]);
    expect([view.failure?.returnedText, view.failure?.expectedText]).toEqual(['[0,0]', '[1,2]']);
  });

  it('names a timed solve by its time, and leaves the session mark to the strip', () => {
    const view = submissionRead(
      {
        attempt: { id: 'a', finished_at: '2026-12-05T11:00:00Z', solved: true, code: 'x', time_to_solve_sec: 1147 },
        verification: { results: [{ case_id: 'c1', outcome: 'passed' }] },
        failure: null,
        current: true,
        reviewed: false,
      } as never,
      null,
    );
    expect([view.title, view.cases, view.marks]).toEqual(['Solved in 19:07', '1 of 1 cases passed', []]);
  });

  it("opens the code where it differs from the editor's, or where a later submission stands", () => {
    expect(codeAgainstEditor('x = 1\n', 'x = 1', true)).toEqual({ open: false, note: 'same as the editor' });
    expect(codeAgainstEditor('x = 1', 'x = 2', true)).toEqual({ open: true, note: 'differs from the editor' });
    expect(codeAgainstEditor('x = 1', 'x = 1', false).open).toBe(true);
  });
});
