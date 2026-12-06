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
  it('offers the next rung first, then the way back', () => {
    const acts = solvedActs('Ferry Loading Order', { kind: 'card', slug: 'greedy', title: null });
    expect(acts.next.act).toBe('rung');
    expect(acts.other).toEqual({ act: 'back', label: 'Back to the card' });
  });

  it('offers the listing beside the way back to the board', () => {
    expect(solvedActs(null, { kind: 'board' })).toEqual({
      next: { act: 'back', label: 'Back to the board' },
      other: { act: 'problems', label: 'Browse problems' },
    });
  });

  it('offers no second press where the way back is the listing', () => {
    expect(solvedActs(null, { kind: 'listing' }).other).toBeNull();
  });
});

