import { describe, expect, it } from 'vitest';

import { Board, learnerCatalog, loadSnapshot, overviewProgress, overviewRows, topicsCount, type StudyNext } from './index';
import type { AttemptRecord, StatusRecord } from './types';

const mk = (course: string, id: string, topic: string, sub: string) => ({
  id, topic, sub, level: 0, kind: 'k', prompt: id, format: 'choice' as const, choices: ['a', 'b'], answer: ['A'],
});
const course = (slug: string, title: string, topics: [string, string][], questions: ReturnType<typeof mk>[], summary?: string) => ({
  slug,
  definition: {
    title,
    ...(summary ? { summary } : {}),
    pass_ratio: 1,
    kinds: ['k'],
    topic: topics.map(([t, name]) => ({ slug: t, optional: false, title: name, subs: [`${t}1`], sub_titles: { [`${t}1`]: `${name} one` } })),
  },
  questions,
});
const raw = loadSnapshot({
  format: 6,
  courses: [
    course('a', 'Alpha', [['t', 'Basics'], ['u', 'Strings'], ['v', 'Lists'], ['w', 'Maps'], ['x', 'Sets']],
      [mk('a', 'a1', 't', 't1'), mk('a', 'a2', 't', 't1'), mk('a', 'a3', 'u', 'u1')]),
    course('b', 'Beta', [['t', 'Basics']], [mk('b', 'b1', 't', 't1')], 'The language itself.'),
  ],
} as never);

const NOW = Date.UTC(2026, 10, 10, 12);
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const answer = (c: string, id: string, at: number, ok = true): AttemptRecord => ({ t: iso(at), course: c, id, ok });
// three passes through the learning steps, so the question is not due again today
const graduated = (c: string, id: string) =>
  [0, 2, 15].map((m) => answer(c, id, NOW - 2 * HOUR + m * 60_000));
const boardOf = (attempts: AttemptRecord[], statuses: StatusRecord[] = []) => {
  const cat = learnerCatalog(raw, { statuses, lessons: [] });
  return (only: string | null) => Board.build(cat, attempts, only);
};
const done: StudyNext = { kind: 'done', next: null, reviewsToday: 2, newToday: 1, raise: false };

describe("the overview's module rows", () => {
  it("reads a module nobody started by its summary, or else by its count of topics", () => {
    /** The author's summary says what a fresh module covers; without one, the topics are counted. */
    const rows = overviewRows(boardOf([])(null)!, NOW);
    const alpha = rows.find((r) => r.c.slug === 'a')!;
    const beta = rows.find((r) => r.c.slug === 'b')!;
    expect(alpha).toMatchObject({ started: false, note: '5 topics', progress: null });
    expect(beta.note).toBe('The language itself.');
    expect(alpha.stats).toEqual([{ value: 3, label: 'questions' }]);
    expect(beta.stats).toEqual([{ value: 1, label: 'question' }]);
  });

  it('counts one topic in the singular', () => {
    /** A module of one topic and no summary reads "1 topic". */
    expect(topicsCount(1)).toBe('1 topic');
    expect(topicsCount(2)).toBe('2 topics');
  });

  it('puts a started module first, with its next subtopic, its passed share and no zero due', () => {
    /** A started row shows the bar and "due" only once something is due. */
    const rows = overviewRows(boardOf(graduated('b', 'b1'))(null)!, NOW);
    expect(rows.map((r) => r.c.slug)).toEqual(['b', 'a']);
    expect(rows[0]).toMatchObject({ started: true, progress: { value: 1, total: 1 } });
    expect(rows[0].stats).toEqual([{ value: '1 of 1', label: 'passed' }]);
    const a = overviewRows(boardOf([answer('a', 'a1', NOW - HOUR)])(null)!, NOW)[0];
    expect(a.note).toBe('Next: Basics one');
  });

  it('counts a weak question as due on its row', () => {
    /** A missed question is weak, and the row says one is due. */
    const a = overviewRows(boardOf([answer('a', 'a1', NOW - 2 * HOUR, false)])(null)!, NOW)[0];
    expect(a.stats).toContainEqual({ value: 1, label: 'due' });
  });
});

describe("the overview's progress panel", () => {
  it('counts only the modules included in daily study', () => {
    /** A paused module adds nothing to the overview's counts. */
    const paused: StatusRecord[] = [{ t: iso(NOW - HOUR), course: 'a', status: 'paused' }];
    const p = overviewProgress(boardOf(graduated('b', 'b1'), paused), 10, { kind: 'ahead', count: 0 }, NOW)!;
    expect(p).toMatchObject({ passed: 1, total: 1 });
    expect(p.rows).toEqual([
      { label: 'Due today', value: 0 },
      { label: 'New left today', value: 0 },
    ]);
  });

  it('never leaves more new questions than there are to get', () => {
    /** The daily limit is ten, but only the four open unseen questions count. */
    const p = overviewProgress(boardOf([]), 10, { kind: 'ahead', count: 0 }, NOW)!;
    expect(p.rows[1]).toEqual({ label: 'New left today', value: 4 });
  });

  it('reads what was answered and the next review once the day is done', () => {
    /** The done state swaps today's rows for what happened and what comes next. */
    expect(overviewProgress(boardOf([]), 10, done, NOW)!.rows).toEqual([
      { label: 'Answered today', value: 3 },
      { label: 'Next review', value: 'None' },
    ]);
    const later = overviewProgress(boardOf([]), 10, { ...done, next: NOW + 3 * HOUR }, NOW)!;
    expect(later.rows[1]).toEqual({ label: 'Next review', value: 'in 3 hours' });
  });
});
