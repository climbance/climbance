import { describe, expect, it } from 'vitest';

import { blankDraft, caseDraft, parameters, parsedCases, testRunView } from './testrun';

describe('the testcase drafts', () => {
  it('reads the parameters from the signature, nested types and defaults included', () => {
    expect(parameters('def solve(nums: list[int], k: dict[str, int] = {}) -> int:')).toEqual(['nums', 'k']);
    expect(parameters('def solve() -> int:')).toEqual([]);
    expect(parameters('def solve(*args):')).toBeNull();
    expect(parameters(null)).toBeNull();
  });

  it('edits a field per parameter, and the whole list where the names are unknown', () => {
    expect(caseDraft([[2, 7], 9], ['nums', 'target'])).toEqual(['[2,7]', '9']);
    expect(caseDraft([[2, 7], 9], null)).toEqual(['[[2,7],9]']);
    expect(parsedCases([['[2,7]', '9'], ['[[1],2]']], ['nums', 'target'])).toEqual({
      ok: true,
      cases: [
        [[2, 7], 9],
        [[1], 2],
      ],
    });
  });

  it('names the first field that does not parse', () => {
    const parsed = parsedCases([['[1]', '2'], blankDraft(['nums', 'target'])], ['nums', 'target']);
    expect(parsed).toEqual({ ok: false, error: 'Case 2: nums is not a JSON value.', at: [1, 0] });
    expect(parsedCases([], null).ok).toBe(false);
  });
});

describe('a test run', () => {
  it('shows every case whole, and leaves a case the reference did not answer unchecked', () => {
    const one = { case_id: null, args: [1], elapsed_ms: 1, error: null };
    const view = testRunView([
      { ...one, case_id: 'c', expected: 2, reference: null, outcome: 'passed', returned: 2 },
      { ...one, expected: null, reference: 'crashed', outcome: null, returned: -2 },
      { ...one, expected: 4, reference: 'returned', outcome: 'crashed', returned: null, error: 'IndexError' },
    ]);
    expect(view.summary).toBe('1 of 3 cases passed, 1 not checked');
    expect(view.overall).toBe('crashed');
    expect(view.cases.map((each) => [each.outcomeLabel, each.expectedText, each.returnedText, each.note !== null])).toEqual([
      ['passed', '2', '2', false],
      ['not checked', null, '-2', true],
      ['crashed', '4', null, false],
    ]);
  });
});
