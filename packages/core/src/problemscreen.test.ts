import { describe, expect, it } from 'vitest';
import type { components } from './api/schema';
import { attemptNote, ordinal, problemContext, sessionAttempts } from './problemscreen';

type Row = components['schemas']['SubmissionRow'];

const row = (solved: boolean, current = true) => ({ solved, current }) as Row;

const rung = (id: string, required: boolean, solved: boolean) => ({
  problem: { id, title: id, difficulty: 'easy' },
  templates: [],
  required,
  solved,
});

const studied = (solved: boolean) =>
  ({
    card: { title: 'Sliding window' },
    rungs: [rung('p1', true, true), rung('p2', true, true), rung('p3', true, solved), rung('p4', false, false)],
  }) as unknown as components['schemas']['Studied'];

const card = { kind: 'card', slug: 'sliding-window', title: null } as const;

describe('the strip under the toolbar', () => {
  it('names the card, the rung and the required rungs solved', () => {
    expect(problemContext(card, studied(false), 'p3', { made: 0, solvedOn: null })).toEqual({
      title: 'Sliding window',
      card: 'sliding-window',
      rung: 'Rung 3 of 4',
      required: { solved: 2, total: 3, text: '2 of 3 required solved' },
      note: null,
      attempt: '1st try this session',
    });
    expect(problemContext(card, studied(true), 'p3', { made: 2, solvedOn: 2 }).required?.text).toBe(
      '3 of 3 required solved',
    );
  });

  it('names the card by its slug until it loads, and no rung off the ladder', () => {
    const shown = problemContext(card, null, 'p9', { made: 0, solvedOn: null });
    expect([shown.title, shown.rung, shown.required]).toEqual(['sliding-window', null, null]);
  });

  it('says the board hides the technique until the solve', () => {
    expect(problemContext({ kind: 'board' }, null, 'p1', { made: 1, solvedOn: null })).toMatchObject({
      title: 'From the overview',
      card: null,
      note: 'Practice outside a card. The technique shows after you solve.',
      attempt: '2nd try this session',
    });
    expect(problemContext({ kind: 'technique', technique: 'bfs' }, null, 'p1', { made: 0, solvedOn: null }).note).toBe(
      'Practice outside a card.',
    );
  });
});

describe("the session's attempts", () => {
  it("counts the current session's rows, oldest first, and the first that solved", () => {
    expect(sessionAttempts([row(true), row(true), row(false), row(true, false)])).toEqual({ made: 3, solvedOn: 2 });
    expect(sessionAttempts([row(false, false)])).toEqual({ made: 0, solvedOn: null });
  });

  it('says the try in words, since the meta under the title counts every attempt', () => {
    expect(attemptNote({ made: 2, solvedOn: null })).toBe('3rd try this session');
    expect(attemptNote({ made: 3, solvedOn: 1 })).toBe('Solved on the 1st try this session');
    expect([4, 11, 12, 13, 21, 22, 103, 111].map(ordinal)).toEqual(['4th', '11th', '12th', '13th', '21st', '22nd', '103rd', '111th']);
  });
});
