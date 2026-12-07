import { describe, expect, it } from 'vitest';
import type { components } from './api/schema';

import { boardEarned, rungEarned, solvedActs, solvedView } from './solved';

type Studied = components['schemas']['Studied'];

const made = (time: number | null) => ({ attempt: { time_to_solve_sec: time } }) as never;

const NOW = Date.parse('2026-12-07T12:00:00Z');

const rung = (id: string, required: boolean, solved: boolean) => ({ problem: { id }, required, solved });

const studied = (solved: boolean): Studied =>
  ({
    card: { title: 'Sliding window' },
    rungs: [rung('p1', true, true), rung('p2', true, true), rung('p3', true, solved), rung('p4', false, false)],
    status: solved
      ? { state: 'consolidating', checks: [{ kind: 'check', template_id: 't', opens: '2026-12-14T09:00:00Z' }], lapses: [], ladder: null, next: null, probe_left: false }
      : { state: 'acquiring', checks: [], lapses: [], ladder: { required: 3, required_solved: 2 }, next: null, probe_left: false },
  }) as unknown as Studied;

describe('solvedView', () => {
  it('says solved, with the time to solve where the timer ran', () => {
    expect(solvedView(made(null), ['x'])).toEqual({ heading: 'Solved', earned: ['x'] });
    expect(solvedView(made(725), []).heading).toBe('Solved in 12:05');
    expect(solvedView(null, []).heading).toBe('Solved');
  });
});

describe('what a solve earned', () => {
  it('names the rung, the required rungs, and the step the card moved to', () => {
    expect(rungEarned(studied(false), studied(true), 'p3', NOW)).toEqual([
      'Rung 3 of 4 done. Every required rung of Sliding window is solved.',
      'The card moves to Wait. Its first spaced check opens 14 Dec.',
    ]);
  });

  it('counts the required rungs while the card is still at Learn', () => {
    const half = { ...studied(false), rungs: [rung('p1', true, true), rung('p2', true, false)] } as unknown as Studied;
    expect(rungEarned(half, half, 'p1', NOW)).toEqual(['Rung 1 of 2 done. 1 of 2 required rungs solved.']);
  });

  it('says where the card is when the page never read it before the solve', () => {
    expect(rungEarned(null, studied(true), 'p3', NOW)[1]).toBe('The card is at Wait. Its spaced check opens 14 Dec.');
  });

  it('names the card a board solve practises, and whether it is started', () => {
    const card = { title: 'Sliding window', description: 'A window kept valid as it slides.', status: { state: 'not_started' } };
    expect(boardEarned(card as never, 'sliding-window')).toEqual([
      'This one practises Sliding window: a window kept valid as it slides.',
      'You haven’t started that card yet.',
    ]);
    expect(boardEarned(null, 'bfs')).toEqual(['This one practises bfs.']);
  });
});

describe('solvedActs', () => {
  it('offers the next rung first, then the way back to the card', () => {
    expect(solvedActs({ fromCard: true, rung: 'Ferry Loading Order', practises: null })).toEqual({
      next: { act: 'rung', label: 'Next rung: Ferry Loading Order' },
      other: { act: 'card', label: 'Back to the card' },
    });
    expect(solvedActs({ fromCard: true, rung: null, practises: null }).next.label).toBe('Back to the card');
  });

  it('offers the listing outside a card, then the card the problem practises', () => {
    expect(solvedActs({ fromCard: false, rung: null, practises: 'Sliding window' })).toEqual({
      next: { act: 'problems', label: 'Browse problems' },
      other: { act: 'card', label: 'Open the Sliding window card' },
    });
  });
});
