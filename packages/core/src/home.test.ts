import { describe, expect, it } from 'vitest';

import {
  Board,
  QueueRun,
  certId,
  certQuestions,
  certScope,
  certStates,
  continueCounts,
  continueLabel,
  continueOffered,
  continuePlan,
  learnerCatalog,
  foundationsProgress,
  loadSnapshot,
  moduleRows,
  knowledgeHome,
  queueStart,
  type AttemptRecord,
  type Catalog,
  type SessionRecord,
} from './index';

const mk = (id: string, sub: string) => ({
  id,
  topic: 't',
  sub,
  level: 0,
  kind: 'concept',
  prompt: id,
  format: 'choice' as const,
  choices: ['a', 'b', 'c'],
  answer: ['A'],
});
const module = (slug: string) => ({
  slug,
  definition: {
    title: slug.toUpperCase(),
    pass_ratio: 1,
    kinds: ['concept'],
    topic: [{ slug: 't', optional: false, title: 'Types', subs: ['s1', 's2'], sub_titles: { s1: 'Ints' } }],
  },
  questions: [mk(`${slug}1`, 's1'), mk(`${slug}2`, 's1'), mk(`${slug}3`, 's2')],
});
const snapshot = loadSnapshot({ format: 6, courses: [module('a'), module('b')] } as never);
const T = '2026-11-10T08:00:00.000Z';
const NOW = Date.parse('2026-11-10T12:00:00.000Z');
const none = { statuses: [], lessons: [], certs: [] };
const boardOf =
  (cat: Catalog, attempts: AttemptRecord[] = []) =>
  (only: string | null) =>
    Board.build(cat, attempts, only);

function withOptional({ core = true, lesson = false, needs = {} } = {}): Catalog {
  const m = module('a');
  return loadSnapshot({
    format: 6,
    courses: [
      {
        ...m,
        definition: {
          ...m.definition,
          topic: [...m.definition.topic, { slug: 'extra', title: 'Extra', subs: ['s3', 's4'], optional: true }],
        },
        questions: [
          ...(core ? m.questions : []),
          { ...mk('extra1', 's3'), topic: 'extra' },
          { ...mk('extra2', 's4'), topic: 'extra' },
        ],
        graph: {
          format: 2,
          needs,
          lesson: lesson
            ? { extra: { title: 'Extra', file: 'lessons/extra.md', teaches: ['s3@0'], needs: [], pretest: 0 } }
            : {},
        },
        lesson_bodies: lesson ? { extra: '# Extra' } : {},
        certs: { defaults: { require_exam: false, retention: { share: 0 } } },
      },
    ],
  });
}

describe('optional topics', () => {

  it('keeps module progress and the frontier unchanged while counting an optional topic in its own scope', () => {
    /** An optional pass and an optional review leave the core totals and frontier alone. */
    const attempts = [
      { t: T, course: 'a', id: 'a1', ok: true },
      { t: T, course: 'a', id: 'extra1', ok: true },
      { t: T, course: 'a', id: 'extra2', ok: false },
    ];
    const base = Board.build(snapshot, attempts, 'a');
    const b = Board.build(withOptional(), attempts, 'a');
    const [c] = b.courses;
    const [{ total, passed, toReview, view }] = moduleRows(b, NOW);
    const [{ total: baseTotal, passed: basePassed, toReview: baseReview, view: baseView }] = moduleRows(base, NOW);
    expect({ total, passed, toReview, view }).toEqual({
      total: baseTotal,
      passed: basePassed,
      toReview: baseReview,
      view: baseView,
    });
    expect(b.frontier(c)).toEqual(base.frontier(base.courses[0]));
    expect(foundationsProgress(b, c)).toEqual(foundationsProgress(base, base.courses[0]));
    expect(foundationsProgress(b, c, 'extra')).toMatchObject({ passed: 1, total: 2 });
  });

  it('keeps optional questions, exams and prerequisites out of the module certification', () => {
    /** An untouched optional topic leaves the completed core certification earned. */
    const b = Board.build(withOptional(), ['a1', 'a2', 'a3'].map((id) => ({ t: T, course: 'a', id, ok: true })));
    const [c] = b.courses;
    const all = c.certs!.get(certId('a', 'all', 0))!;
    const extra = c.certs!.get(certId('a', 'extra', 0))!;
    const states = certStates(b, c, []);
    expect(states.get(all.id)).toMatchObject({ state: 'earned', questions: 3, coverage: 1, short: [], pool: 3 });
    expect(states.get(extra.id)).toMatchObject({ questions: 2, coverage: 0 });
    expect(certScope(c, all)).toEqual(new Set(['s1@0', 's2@0']));
    expect(certQuestions(b, c, all).map((q) => q.id)).toEqual(['a1', 'a2', 'a3']);
  });

  it.each([
    { history: 'no optional answers', attempts: [] },
    { history: 'an optional miss', attempts: [{ t: T, course: 'a', id: 'extra2', ok: false }] },
  ])(
    'keeps optional questions and lessons out of broad Continue with $history',
    ({ attempts }) => {
      const board = boardOf(withOptional({ core: false, lesson: true }), attempts);
      for (const course of [null, 'a']) {
        const { b, queue } = continuePlan(board, course, 10)!;
        expect(queue.pick(b, NOW)).toBeNull();
        expect(b.nextUp(b.courses[0])).toBeNull();
        expect(knowledgeHome(b, [], NOW).toRead).toBeNull();
      }
    },
  );

  it('skips a due optional delayed test in the ordinary queue', () => {
    /** A stored baseline attempt does not bring its optional topic into the module's queue. */
    const catalog = withOptional({ core: false });
    const t = new Date(0).toISOString();
    const attempts = [{ t, course: 'a', id: 'extra2', ok: true, measure: 'baseline' as const }];
    const sessions = [{ t, mode: 'baseline', course: 'a', topic: 'extra', level: 0, score: 1, n: 1 }];
    const board = boardOf(catalog, attempts);
    const src = { catalog, attempts, sessions };
    const broad = continuePlan(board, 'a', 10)!;
    expect(new QueueRun(broad.queue, 'next', broad.course, src).current).toBeNull();
  });
});

describe("the learner's catalog", () => {
  it('keeps legacy archived modules visible as paused', () => {
    const catalog = learnerCatalog(snapshot, {
      ...none,
      statuses: [{ t: T, course: 'b', status: 'archived' }],
    });
    expect(catalog.courses.map(({ slug, paused }) => [slug, paused])).toEqual([['a', false], ['b', true]]);
  });
});

describe('what Continue opens', () => {
  const catalog = learnerCatalog(snapshot, none);

  it('serves an explicitly selected module', () => {
    expect(continuePlan(boardOf(catalog), 'b', 10)).toMatchObject({ queue: { kind: 'mix' }, course: 'b' });
  });

  it('counts the new questions the day allows', () => {
    const plan = continuePlan(boardOf(catalog), null, 2)!;
    expect(continueCounts(plan, NOW)).toMatchObject({ reviews: 0, newLeft: 2, empty: false, blocked: false });
  });

  it("says the day's limit alone empties it", () => {
    const plan = continuePlan(boardOf(catalog), null, 0)!;
    expect(continueCounts(plan, NOW)).toMatchObject({ newLeft: 0, empty: true, blocked: true });
  });

  it('counts due reviews across active modules', () => {
    const wrong = [
      { t: T, course: 'a', id: 'a1', ok: false },
      { t: T, course: 'b', id: 'b1', ok: false },
    ];
    const plan = continuePlan(boardOf(catalog, wrong), null, 10)!;
    expect(continueCounts(plan, NOW)).toMatchObject({ reviews: 2 });
  });

  it('can start with a due delayed test even when the new-question limit is zero', () => {
    const t = new Date(Date.now() - 29 * 86_400_000).toISOString();
    const attempts = [{ t, course: 'b', id: 'b1', ok: true, measure: 'baseline' as const }];
    const sessions: SessionRecord[] = [{ t, mode: 'baseline', course: 'b', topic: 't', level: 0, score: 1, n: 1 }];
    const plan = continuePlan(boardOf(catalog, attempts), null, 0)!;
    const src = { catalog, attempts, sessions };

    expect(continueCounts(plan, Date.now(), sessions)).toMatchObject({ empty: false, blocked: false });
    const run = new QueueRun(plan.queue, 'next', plan.course, src);
    expect(run.current).toMatchObject({ delayed: { topic: 't' } });
    expect(run.reading(src, Date.now()).raise).toBe(false);
    run.next(src);
    expect(run.reading(src, Date.now()).raise).toBe(true);
  });

});

describe("a queue's start by its mode", () => {
  const catalog = learnerCatalog(snapshot, none);
  const learner = { board: boardOf(catalog), newLimit: 10 };

  it('drills its scope, reviews every module, and otherwise opens what Continue would', () => {
    expect(queueStart('drill', { course: 'b' }, learner)).toMatchObject({
      queue: { kind: 'drill', want: null },
      course: 'b',
    });
    expect(queueStart('review', null, learner)).toMatchObject({
      queue: { kind: 'review', want: ['weak', 'due'] },
      course: null,
    });
    expect(queueStart('next', null, learner)).toMatchObject({ queue: { kind: 'mix' }, course: null });
  });

  it('starts no drill without a scope', () => {
    expect(queueStart('drill', null, learner)).toBeNull();
  });
});

describe('the home', () => {
  const catalog = learnerCatalog(snapshot, none);

  it('counts each module and what it owes', () => {
    const b = Board.build(catalog, [{ t: T, course: 'a', id: 'a1', ok: false }]);
    expect(moduleRows(b, NOW).map((r) => [r.c.slug, r.total, r.toReview, r.passed])).toEqual([
      ['a', 3, 1, 0],
      ['b', 3, 0, 0],
    ]);
  });

});

describe('when Continue is offered', () => {
  it('waits for the counts, and offers an empty plan so the press can say why', () => {
    expect(continueOffered(null)).toBe(false);
    expect(continueOffered(undefined)).toBe(false);
    const counts = { reviews: 0, learning: 0, newLeft: 0, empty: true, blocked: false };
    expect(continueOffered(counts)).toBe(true);
  });
});

describe("Continue's label", () => {
  it('reads Start until the log holds an answer or a lesson mark', () => {
    expect(continueLabel(false)).toBe('Start');
    expect(continueLabel(true)).toBe('Continue');
  });
});
