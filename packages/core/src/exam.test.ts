import { describe, expect, it } from 'vitest';

import {
  Board,
  certById,
  examChoice,
  examLines,
  DEFAULT_RULES,
  examOpening,
  examModule,
  examOutcome,
  openLevel,
  examTitle,
  levelExam,
  levelExamLabel,
  sizeToSave,
  loadSnapshot,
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
    expect(examChoice(all, DEFAULT_RULES, 0, '10').count).toBe(0);
  });

  it('names how many it asks of how many the level holds', () => {
    expect(levelExamLabel(DEFAULT_RULES, 0, 3, 10)).toBe('Start (3 of 3)');
    expect(levelExamLabel(DEFAULT_RULES, 1, 0, 10)).toBe('No unlocked Associate questions');
  });
});

describe("a level exam's choice", () => {
  it('asks the size typed, capped by the pool, and nothing for a size out of range', () => {
    expect(examChoice(b, DEFAULT_RULES, 0, '2')).toEqual({ n: 2, pool: 3, count: 2, label: 'Start (2 of 3)' });
    expect(examChoice(b, DEFAULT_RULES, 0, '0').count).toBe(0);
    expect(examChoice(null, DEFAULT_RULES, 0, '5').pool).toBe(0);
  });

  it('saves a valid size other than the standing one', () => {
    expect(sizeToSave('25', 40)).toBe(25);
    expect(sizeToSave('40', 40)).toBeNull();
    expect(sizeToSave('x', 40)).toBeNull();
  });

  it('finds no certification where no module holds the id', () => {
    expect(certById(catalog, 'nope')).toBeNull();
    expect(certById(null, 'nope')).toBeNull();
  });
});

describe("an exam's records", () => {
  it('stores the answers, then the stint, then a certification', () => {
    const session = { t: 'x', mode: 'exam-L0', score: 1, n: 1 } as never;
    const lines = examLines({ attempts: [{ id: 'a' } as never], session, cert: { id: 'c' } as never });
    expect(lines.map((l) => l.kind)).toEqual(['attempt', 'session', 'cert']);
    expect(examLines(null)).toEqual([]);
  });
});

describe("an exam's outcome", () => {
  const plan = levelExam(b, 0, 10, () => 0.5);
  const [qa, qb, qc] = ['a', 'b', 'c'].map((id) => catalog.questions.find((q) => q.id === id)!);
  const outcome = examOutcome(
    plan,
    [result(qa, true), result(qb, false), result(qc, true)],
    '2026-11-10T10:00:00Z',
    catalog.courses,
  );

  it('scores it by topic, named by its title', () => {
    expect(outcome.byTopic).toEqual([
      { topic: 'm/t', title: 'Types', score: 1, n: 2, value: '1/2' },
      { topic: 'm/u', title: 'Units', score: 1, n: 1, value: '1/1' },
    ]);
    expect([outcome.score, outcome.n, outcome.percent]).toEqual([2, 3, 67]);
  });

  it('keeps the missed answers for their review', () => {
    expect(outcome.missed.map((r) => r.q.id)).toEqual(['b']);
  });

  it('stores every answer at the one moment the exam ended', () => {
    expect(new Set(outcome.attempts.map((a) => a.t))).toEqual(new Set(['2026-11-10T10:00:00Z']));
  });

  it('writes no certification record for a level exam', () => {
    expect(outcome.cert).toBeNull();
  });

  it("passes a certification's exam only where every question was answered", () => {
    const certPlan = { ...plan, cert: { course: 'm', id: 'm-t-foundation', passShare: 0.5 } };
    const stopped = examOutcome(
      certPlan,
      [result(qa, true), result(qb, true)],
      '2026-11-10T10:00:00Z',
      catalog.courses,
    );
    expect(stopped.cert).toMatchObject({ score: 2, n: 3, passed: false });
  });
});

describe("an exam's title", () => {
  it('counts the question asked, then the misses reviewed', () => {
    expect(examTitle('ask', 0, 20, 0, 0)).toBe('Exam · 1 / 20');
    expect(examTitle('review', 0, 20, 1, 4)).toBe('Missed 2 / 4');
  });
});

describe('the exam opening', () => {
  it('opens on the first active module without a focus', () => {
    const [m, n] = catalog.courses;
    const paused = { ...catalog, courses: [{ ...m, paused: true }, n] };
    expect(examOpening(catalog, null)).toEqual({ course: 'm', level: null });
    expect(examOpening(paused, null)).toEqual({ course: 'n', level: null });
    expect(examModule(paused, 'm')).toBe('m');
    expect(examModule({ ...paused, courses: [{ ...m, paused: true }] }, null)).toBeNull();
    expect(examModule({ ...paused, courses: [] }, null)).toBeNull();
  });

  it("opens on the focus's module", () => {
    expect(examOpening(catalog, { course: 'n', topic: 't', sub: null })).toEqual({ course: 'n', level: null });
  });

  it('opens a fresh user on Foundation, the one level holding open questions', () => {
    expect(openLevel(b, [0, 1, 2, 3])).toBe(0);
  });

  it('opens on the lowest level where none holds open questions, or no board is read yet', () => {
    expect(openLevel(b, [1, 2])).toBe(1);
    expect(openLevel(null, [0, 1])).toBe(0);
  });

  it("takes a certification focus's level", () => {
    const f = { course: 'n', topic: 't', sub: null, cert: 'n-t-professional' };
    expect(examOpening(catalog, f)).toEqual({ course: 'n', level: 2 });
  });
});
