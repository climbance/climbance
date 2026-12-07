import { describe, expect, it } from 'vitest';
import { runSummary } from './caselist';

describe("a run's summary", () => {
  it('counts the passes, then each failure in the plural where there are several', () => {
    expect(runSummary(['wrong', 'passed', 'crashed', 'wrong'])).toBe('1 of 4 passed · 2 wrong answers · 1 crashed');
    expect(runSummary(['timeout', null])).toBe('0 of 2 passed · 1 timed out · 1 not checked');
  });
});
