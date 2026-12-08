import { describe, expect, it } from 'vitest';

import {
  Board,
  examLines,
  examOutcome,
  levelExam,
  sizeToSave,
  skippedResult,
  loadSnapshot,
  testResults,
  testSizeFrom,
  testSizes,
  type Result,
} from './index';

const mk = (id: string, topic: string, level: number, format = 'choice') => ({
  id,
  topic,
  sub: `${topic}1`,
  level,
  kind: 'concept',
  prompt: id,
  format,
  choices: ['a', 'b', 'c'],
  answer: ['A'],
  key: ['k'],
});
const catalog = loadSnapshot({
  format: 6,
  courses: [
    {
      slug: 'm',
      definition: {
        title: 'M',
        pass_ratio: 1,
        kinds: ['concept'],
        topic: [
          { slug: 't', optional: false, title: 'Types', subs: ['t1'] },
          { slug: 'u', optional: false, title: 'Units', subs: ['u1'] },
        ],
      },
      questions: [mk('a', 't', 0), mk('b', 't', 0), mk('c', 'u', 0), mk('d', 'u', 0, 'card')],
    },
    {
      slug: 'n',
      definition: {
        title: 'N',
        pass_ratio: 1,
        kinds: ['concept'],
        topic: [{ slug: 't', optional: false, title: 'Types', subs: ['t1'] }],
      },
      questions: [mk('other', 't', 0)],
    },
  ],
} as never);
const b = Board.build(catalog, [], 'm');
const result = (q: Result['q'], correct: boolean): Result => ({
  q,
  correct,
  guess: false,
  order: [0, 1, 2],
  picked: [],
  reply: '',
});

describe('a level exam', () => {
  it('samples every open group at its level, and leaves open questions out', () => {
    expect(
      levelExam(b, 0, 10)
        .questions.map((q) => q.id)
        .sort(),
    ).toEqual(['a', 'b', 'c']);
    expect(levelExam(Board.build(catalog, [], 'n'), 0, 10).questions.map((q) => q.id)).toEqual(['other']);
  });

  it('has no sample on a board that spans modules', () => {
    const all = Board.build(catalog, []);
    expect(levelExam(all, 0, 10).questions).toEqual([]);
  });
});

describe("a test's sizes", () => {
  it('offers only the presets the open questions fill, then all of them', () => {
    expect(testSizes(25).map((s) => s.label)).toEqual(['10', '20', 'All 25']);
    expect(testSizes(40).map((s) => s.label)).toEqual(['10', '20', 'All 40']);
    expect(testSizes(7).map((s) => s.label)).toEqual(['All 7']);
    expect(testSizes(0)).toEqual([]);
  });

  it('opens on the stored size where offered, else the nearest one under it', () => {
    const sizes = testSizes(60);
    expect(testSizeFrom(sizes, 20)).toBe(20);
    expect(testSizeFrom(sizes, 30)).toBe(20);
    expect(testSizeFrom(sizes, 100)).toBe(60);
    expect(testSizeFrom(sizes, 5)).toBe(10);
    expect(testSizeFrom([], 20)).toBeNull();
  });

  it('saves a valid size other than the standing one', () => {
    expect(sizeToSave(25, 40)).toBe(25);
    expect(sizeToSave(40, 40)).toBeNull();
    expect(sizeToSave(900, 40)).toBeNull();
  });
});

describe("an exam's records", () => {
  it('stores the answers, then the stint', () => {
    const session = { t: 'x', mode: 'exam-L0', score: 1, n: 1 } as never;
    const lines = examLines({ attempts: [{ id: 'a' } as never], session });
    expect(lines.map((l) => l.kind)).toEqual(['attempt', 'session']);
    expect(examLines(null)).toEqual([]);
  });
});

describe("a test's outcome", () => {
  const plan = levelExam(b, 0, 10, () => 0.5);
  const byId = (id: string) => catalog.questions.find((q) => q.id === id)!;
  const asked = plan.questions;
  const outcome = examOutcome(
    plan,
    [result(byId('a'), true), result(byId('b'), true), result(byId('c'), false)].sort(
      (x, y) => asked.indexOf(x.q) - asked.indexOf(y.q),
    ),
    '2026-11-10T10:00:00Z',
    catalog.courses,
  );

  it('scores it by topic, weakest first', () => {
    expect(outcome.byTopic.map((t) => [t.title, t.score, t.n])).toEqual([
      ['Units', 0, 1],
      ['Types', 2, 2],
    ]);
    expect([outcome.score, outcome.n, outcome.wrong, outcome.skipped]).toEqual([2, 3, 1, 0]);
  });

  it('keeps the missed answers for their review', () => {
    expect(outcome.missed.map((r) => r.q.id)).toEqual(['c']);
  });

  it('stores every answer at the one moment the test ended', () => {
    expect(new Set(outcome.attempts.map((a) => a.t))).toEqual(new Set(['2026-11-10T10:00:00Z']));
  });
});

describe("a test's results", () => {
  const plan = { mode: 'exam-L0', questions: ['a', 'b', 'c'].map((id) => catalog.questions.find((q) => q.id === id)!) };
  const [qa, qb] = plan.questions;

  it('states the score once, with the misses to review and what comes back', () => {
    const view = testResults(examOutcome(plan, [result(qa, true), skippedResult(qb, [0, 1, 2])], '', catalog.courses), plan);
    expect(view.title).toBe('1 of 3 correct');
    expect(view.note).toBe('Test of 3 questions, taken today.');
    expect(view.review).toBe('Review 2 missed');
    expect(view.comeBack).toBe("The 1 skipped question comes back in your reviews. The 1 unanswered question doesn't.");
    expect(view.counts).toEqual([
      { label: 'Correct', value: 1 },
      { label: 'Skipped', value: 1 },
      { label: 'Unanswered', value: 1 },
    ]);
  });

  it('keeps Correct at zero and leaves out every other zero row', () => {
    const view = testResults(examOutcome(plan, plan.questions.map((q) => result(q, false)), '', catalog.courses), plan);
    expect(view.counts).toEqual([
      { label: 'Correct', value: 0 },
      { label: 'Wrong', value: 3 },
    ]);
    expect(view.comeBack).toBe('The 3 wrong questions come back in your reviews.');
  });

  it('offers no review where nothing was missed', () => {
    const all = plan.questions.map((q) => result(q, true));
    const view = testResults(examOutcome(plan, all, '', catalog.courses), plan);
    expect([view.review, view.comeBack]).toEqual([null, '']);
  });

  it('promises no review from a baseline test, whose answers the schedule skips', () => {
    const baseline = { ...plan, test: { measure: 'baseline' as const, course: 'm', topic: 't', level: 0 } };
    const view = testResults(examOutcome(baseline, [result(qa, false)], '', catalog.courses), baseline);
    expect(view.note).toBe('Baseline test of 3 questions, taken today.');
    expect(view.comeBack).toBe('');
  });
});
