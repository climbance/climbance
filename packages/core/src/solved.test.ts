import { describe, expect, it } from 'vitest';

import { solvedActs, solvedView } from './solved';

const made = (outcomes: string[], time: number | null) =>
  ({
    attempt: { time_to_solve_sec: time },
    verification: { results: outcomes.map((outcome) => ({ outcome })) },
  }) as never;

describe('solvedView', () => {
  it('says solved, then names the problem and counts the cases passed', () => {
    expect(solvedView('Longest Calm Stretch', made(['passed', 'passed'], null))).toEqual({
      heading: 'Solved',
      name: 'Longest Calm Stretch',
      count: '2 of 2 cases passed',
    });
  });

  it('puts the time to solve in the heading on a timed sitting', () => {
    expect(solvedView('A', made(['passed'], 725)).heading).toBe('Solved in 12:05');
  });
});

describe('solvedActs', () => {
  it('offers the next rung first, then the listing', () => {
    expect(solvedActs('Ferry Loading Order')).toEqual({
      next: { act: 'rung', label: 'Next rung: Ferry Loading Order' },
      other: { act: 'problems', label: 'Browse problems' },
    });
  });

  it('offers the listing alone where no rung follows', () => {
    expect(solvedActs(null)).toEqual({ next: { act: 'problems', label: 'Browse problems' }, other: null });
  });
});
