import { describe, expect, it } from 'vitest';

import { blankDraft, caseDraft, parameters, parsedCases, pendingCases, resultsShow, testRunView } from './testrun';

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
    expect(view.summary).toBe('1 of 3 passed · 1 crashed · 1 not checked');
    expect(view.passed).toBe('1 of 3 passed');
    expect(view.cases.map((each) => [each.label, each.word, each.expected, each.returned, each.note !== null])).toEqual([
      ['Case 3', 'crashed', '4', null, false],
      ['Case 2', 'not checked', null, '-2', true],
      ['Case 1', 'passed', '2', '2', false],
    ]);
  });

  it('names each argument and folds a row to one line', () => {
    const one = { case_id: 'c', args: [[4, 6], 2], expected: 3, reference: null, elapsed_ms: 3 };
    const view = testRunView(
      [
        { ...one, outcome: 'wrong', returned: 2, error: null },
        { ...one, outcome: 'crashed', returned: null, error: 'Traceback:\n  line 3\nValueError: max() arg is an empty sequence\n' },
        { ...one, outcome: 'passed', returned: 3, error: null },
      ],
      ['readings', 'k'],
    );
    expect(view.cases.map((each) => each.brief)).toEqual([
      'expected 3, returned 2',
      'ValueError: max() arg is an empty sequence',
      '3 ms',
    ]);
    expect(view.cases[0].args).toBe('readings = [4,6], k = 2');
  });
});

describe('the Results tab mid-run', () => {
  it('shows its explanation only before any run, with nothing running', () => {
    /** A running first run replaces the explanation with a pending row per case. */
    expect(resultsShow(null, false)).toBe('empty');
    expect(resultsShow(3, false)).toBe('pending');
  });

  it('keeps the last run, dimmed, while the next one runs', () => {
    /** The previous results stay readable until the new ones replace them. */
    expect(resultsShow(3, true)).toBe('stale');
    expect(resultsShow(null, true)).toBe('run');
  });

  it('labels a pending row per case, as the results label them', () => {
    /** Each row is replaced in place by its case's result. */
    expect(pendingCases(3)).toEqual(['Case 1', 'Case 2', 'Case 3']);
  });
});
