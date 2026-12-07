import { describe, expect, it } from 'vitest';

import {
  beforeRun,
  caseRows,
  compareLines,
  differingLines,
  linesDiffer,
  practiceLine,
  recallConsequence,
  recallPlace,
  recallSummary,
  recallVerdict,
} from './recallscreen';

const result = (outcome: 'passed' | 'wrong' | 'timeout' | 'crashed', extra = {}) => ({
  case_id: '0',
  outcome,
  ...extra,
});

describe('the recall screen', () => {
  it('names the form by its place, and withholds the place on a drawn recall', () => {
    const prompt = { template_slug: 'b', templates: [{ slug: 'a' }, { slug: 'b' }, { slug: 'c' }] } as never;
    expect(recallPlace(prompt, false)).toBe('Recall · Form 2 of 3');
    expect(recallPlace(prompt, true)).toBe('Recall');
  });

  it('counts the cases a run checks against', () => {
    expect(beforeRun(4)).toBe('From memory. Running checks it against 4 cases.');
    expect(beforeRun(1)).toBe('From memory. Running checks it against 1 case.');
  });

  it('reads a run as recalled only when every case passed', () => {
    expect(recallVerdict([result('passed'), result('wrong')])).toEqual({
      passed: false,
      text: 'Not recalled: 1 of 2 cases',
    });
    expect(recallVerdict([result('passed'), result('passed')]).text).toBe('Recalled: 2 of 2 cases');
  });

  it('says the failures and the hints in words', () => {
    expect(
      recallSummary([result('crashed'), result('timeout'), result('wrong'), result('passed')], ['notes']),
    ).toBe('1 of 4 passed · 1 wrong answer · 1 timed out · 1 crashed · with the notes');
    expect(recallSummary([result('passed')], [])).toBe('1 of 1 passed · no hint taken');
  });

  it('says what the recall did to the spaced check', () => {
    const at = '2026-11-24T12:00:00Z';
    expect(recallConsequence({ created_at: at, cold: true }, '2026-11-27T12:00:00Z')).toBe(
      'The check moves to 27 Nov or later.',
    );
    expect(recallConsequence({ created_at: at, cold: true }, '2026-11-20T12:00:00Z')).toBe(
      'This recall passes the spaced check.',
    );
    expect(recallConsequence({ created_at: at, cold: false }, '2026-11-20T12:00:00Z')).toBe(
      'The check moves to 27 Nov or later.',
    );
    expect(recallConsequence({ created_at: at, cold: true }, null)).toBe('It counts as a review of this form.');
  });

  it("joins each result to the prompt's case by its position", () => {
    const rows = caseRows(
      [result('passed'), { ...result('wrong', { returned: '2' }), case_id: '1' }],
      [
        { args: [[1, 2], 2], expected: 1 },
        { args: [[3]], expected: 0 },
      ],
    );
    expect(rows[0]).toEqual({
      label: 'Case 2',
      outcome: 'wrong',
      word: 'wrong answer',
      brief: 'expected 0, returned 2',
      args: '[3]',
      expected: '0',
      returned: '2',
      error: null,
      note: null,
    });
  });

  it("writes the returned value in the expected value's form, not the server's spacing", () => {
    const [row] = caseRows([{ ...result('wrong', { returned: '[1, 2]' }), case_id: '0' }], [{ args: [[1]], expected: [2, 1] }]);
    expect([row.expected, row.returned]).toEqual(['[2,1]', '[1,2]']);
    expect(caseRows([{ ...result('wrong', { returned: 'NaN' }), case_id: '0' }], [])[0].returned).toBe('NaN');
  });

  it('lists the failures first, each outcome in the summary order', () => {
    const rows = caseRows(
      [result('crashed'), result('passed'), result('wrong'), result('timeout')].map((one, i) => ({
        ...one,
        case_id: String(i),
      })),
      [],
    );
    expect(rows.map((row) => row.label)).toEqual(['Case 3', 'Case 4', 'Case 1', 'Case 2']);
  });
});

describe('compareLines', () => {
  it('counts the lines that differ in a near copy of the form', () => {
    const form = 'def f(xs):\n    best = 0\n    for x in xs:\n        best = max(best, x)\n    return best\n';
    const yours = form.replace('max(best, x)', 'best + x');
    const seen = compareLines(yours, form);
    expect(seen.similar).toBe(true);
    expect(seen.differing).toBe(1);
    expect(linesDiffer(seen.differing)).toBe('1 line differs from the form.');
  });

  it('reads a different approach as not similar', () => {
    const seen = compareLines('def f(xs):\n    return sorted(xs)[-1]\n', 'def f(xs):\n    best = 0\n    for x in xs:\n        best = max(best, x)\n    return best\n');
    expect(seen.similar).toBe(false);
  });

  it('ignores blank lines and trailing space', () => {
    expect(compareLines('a\n\nb  \n', 'a\nb\n').differing).toBe(0);
  });
});

describe('practiceLine', () => {
  it('says a practice run leaves the graded result standing', () => {
    expect(practiceLine(null)).toBe('Practice: a run here never changes the graded result or the spaced check.');
    expect(practiceLine([result('passed'), result('wrong')])).toBe(
      'Practice: 1 of 2 cases passed · the graded result stands',
    );
  });
});

describe('differingLines', () => {
  it('names the lines outside the shared run by their numbers in the code', () => {
    expect(differingLines('a\n\nx\nc\n', 'a\nb\nc\n')).toEqual({ yours: [3], form: [2] });
  });
});
