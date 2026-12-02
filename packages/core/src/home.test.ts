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
  delayedPlan,
  focusView,
  learnerCatalog,
  foundationsProgress,
  loadSnapshot,
  moduleRows,
  continueAct,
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
  (only: string | null, include?: string | null) =>
    Board.build(cat, attempts, only, include ?? null);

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
  const scope = { course: 'a', topic: null, sub: null };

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
      /** Global, module-selected and module-focused Continue all use the core. */
      const board = boardOf(withOptional({ core: false, lesson: true }), attempts);
      const scopes = [[null, null], [scope, null], [{ ...scope, strict: true }, null], [null, 'a']] as const;
      for (const [focus, course] of scopes) {
        const { b, queue } = continuePlan(board, focus, course, 10)!;
        expect(queue.pick(b, NOW)).toBeNull();
        expect(b.nextUp(b.courses[0])).toBeNull();
        expect(knowledgeHome(b, [], [], NOW).toRead).toBeNull();
      }
    },
  );

  it('serves optional questions and lessons in a focus aimed at their scope', () => {
    /** Topic focus admits the optional lesson, and subtopic focus admits its own review. */
    const board = boardOf(withOptional({ core: false, lesson: true }), [{ t: T, course: 'a', id: 'extra2', ok: false }]);
    const focus = { ...scope, topic: 'extra' };
    const { b, queue } = continuePlan(board, focus, null, 10)!;
    expect(focusView(b, focus, queue, [], NOW)).toMatchObject({ total: 2, due: 1, next: 's4 · Foundation · 0/1' });
    expect(queue.pick(b, NOW)).toMatchObject({ id: 'extra2' });
    const sub = continuePlan(board, { ...focus, sub: 's3', strict: true }, null, 10)!;
    expect(sub.queue.pick(sub.b, NOW)).toMatchObject({ kind: 'lesson', lesson: { slug: 'extra' } });
    const fresh = continuePlan(boardOf(withOptional({ core: false })), { ...focus, sub: 's4' }, null, 10)!;
    expect(fresh.queue.pick(fresh.b, NOW)).toMatchObject({ id: 'extra2' });
  });

  it('requires core prerequisites before serving a new question in an optional focus', () => {
    /** Focusing an optional subtopic leaves its needs graph in effect. */
    const catalog = withOptional({ needs: { s4: ['s2'] } });
    const focus = { ...scope, topic: 'extra', sub: 's4', strict: true };
    const locked = continuePlan(boardOf(catalog), focus, null, 10)!;
    expect(locked.queue.pick(locked.b, NOW)).toBeNull();

    const attempts = [{ t: T, course: 'a', id: 'a3', ok: true }];
    const open = continuePlan(boardOf(catalog, attempts), focus, null, 10)!;
    expect(open.queue.pick(open.b, NOW)).toMatchObject({ id: 'extra2' });
  });

  it('skips a due optional delayed test until Continue is aimed at its topic', () => {
    /** A stored baseline attempt does not bring its optional topic into the module's queue. */
    const catalog = withOptional({ core: false });
    const t = new Date(0).toISOString();
    const attempts = [{ t, course: 'a', id: 'extra2', ok: true, measure: 'baseline' as const }];
    const sessions = [{ t, mode: 'baseline', course: 'a', topic: 'extra', level: 0, score: 1, n: 1 }];
    const board = boardOf(catalog, attempts);
    const src = { catalog, attempts, sessions };
    const broad = continuePlan(board, null, 'a', 10)!;
    expect(new QueueRun(broad.queue, 'next', broad.course, broad.include, src).current).toBeNull();
    const aimed = continuePlan(board, { ...scope, topic: 'extra' }, null, 10)!;
    expect(new QueueRun(aimed.queue, 'next', aimed.course, aimed.include, src).current).toMatchObject({
      delayed: { topic: 'extra' },
    });
  });
});

describe("the learner's catalog", () => {
  it('hides an archived module, and lists it for restoring', () => {
    const { catalog, archived } = learnerCatalog(snapshot, {
      ...none,
      statuses: [{ t: T, course: 'b', status: 'archived' }],
    });
    expect(catalog.courses.map((c) => c.slug)).toEqual(['a']);
    expect(archived.map((c) => c.slug)).toEqual(['b']);
  });
});

describe('what Continue opens', () => {
  const { catalog } = learnerCatalog(snapshot, none);
  const focus = { course: 'a', topic: null, sub: null };

  it('aims at the focus, serving its module while paused', () => {
    expect(continuePlan(boardOf(catalog), focus, null, 10)).toMatchObject({ queue: { kind: 'focus' }, include: 'a' });
  });

  it('sets the focus aside where a module is picked', () => {
    expect(continuePlan(boardOf(catalog), focus, 'b', 10)).toMatchObject({ queue: { kind: 'mix' }, course: 'b' });
  });

  it('counts the new questions the day allows', () => {
    const plan = continuePlan(boardOf(catalog), null, null, 2)!;
    expect(continueCounts(plan, plan.b, NOW)).toMatchObject({ reviews: 0, newLeft: 2, empty: false, blocked: false });
  });

  it("says the day's limit alone empties it", () => {
    const plan = continuePlan(boardOf(catalog), null, null, 0)!;
    expect(continueCounts(plan, plan.b, NOW)).toMatchObject({ newLeft: 0, empty: true, blocked: true });
  });

  it('counts all reviews offered by the separate review action', () => {
    const wrong = [
      { t: T, course: 'a', id: 'a1', ok: false },
      { t: T, course: 'b', id: 'b1', ok: false },
    ];
    const strict = { ...focus, strict: true };
    const plan = continuePlan(boardOf(catalog, wrong), strict, null, 10)!;
    expect(continueCounts(plan, plan.b, NOW)).toMatchObject({ reviews: 1, reviewAll: 2 });
  });

  it('counts none outside a relaxed focus, which serves every review already', () => {
    const wrong = [{ t: T, course: 'b', id: 'b1', ok: false }];
    const plan = continuePlan(boardOf(catalog, wrong), focus, null, 10)!;
    expect(continueCounts(plan, plan.b, NOW).reviewAll).toBe(0);
  });
  it('can start with a due delayed test even when the new-question limit is zero', () => {
    const t = new Date(Date.now() - 29 * 86_400_000).toISOString();
    const attempts = [{ t, course: 'b', id: 'b1', ok: true, measure: 'baseline' as const }];
    const sessions: SessionRecord[] = [{ t, mode: 'baseline', course: 'b', topic: 't', level: 0, score: 1, n: 1 }];
    const plan = continuePlan(boardOf(catalog, attempts), null, null, 0)!;
    const src = { catalog, attempts, sessions };

    expect(continueCounts(plan, plan.b, Date.now(), sessions)).toMatchObject({ empty: false, blocked: false });
    const run = new QueueRun(plan.queue, 'next', plan.course, plan.include, src);
    expect(run.current).toMatchObject({ delayed: { topic: 't' } });
    expect(run.reading(src, Date.now()).raise).toBe(false);
    run.next(src);
    expect(run.reading(src, Date.now()).raise).toBe(true);
  });

  it('offers a whole delayed test separately if its sample crosses a strict focus', () => {
    const t = new Date(Date.now() - 29 * 86_400_000).toISOString();
    const attempts = ['a1', 'a3'].map((id) => ({ t, course: 'a', id, ok: true, measure: 'baseline' as const }));
    const sessions: SessionRecord[] = [{ t, mode: 'baseline', course: 'a', topic: 't', level: 0, score: 2, n: 2 }];
    const strict = { ...focus, sub: 's1', strict: true };
    const plan = continuePlan(boardOf(catalog, attempts), strict, null, 0)!;
    const src = { catalog, attempts, sessions };
    const counts = continueCounts(plan, plan.b, Date.now(), sessions);

    expect(counts).toMatchObject({ empty: true, blocked: true });
    expect(delayedPlan(counts.delayedOutside!).questions.map((q) => q.id).sort()).toEqual(['a1', 'a3']);
    expect(new QueueRun(plan.queue, 'next', plan.course, plan.include, src).current).toBeNull();
  });

  it('keeps the raise out of Home and the queue when the only unseen question is locked', () => {
    const locked = withOptional({ needs: { s4: ['s2'] } });
    const strict = { ...focus, topic: 'extra', sub: 's4', strict: true };
    const plan = continuePlan(boardOf(locked), strict, null, 0)!;
    const src = { catalog: locked, attempts: [] };

    expect(continueCounts(plan, plan.b, NOW)).toMatchObject({ empty: true, blocked: false });
    const run = new QueueRun(plan.queue, 'next', plan.course, plan.include, src);
    expect(run.current).toBeNull();
    expect(run.reading(src, NOW).raise).toBe(false);
  });

});

describe("a queue's start by its mode", () => {
  const { catalog } = learnerCatalog(snapshot, none);
  const learner = { board: boardOf(catalog), focus: null, newLimit: 10 };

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
  const { catalog } = learnerCatalog(snapshot, none);

  it('counts each module and what it owes', () => {
    const b = Board.build(catalog, [{ t: T, course: 'a', id: 'a1', ok: false }]);
    expect(moduleRows(b, NOW).map((r) => [r.c.slug, r.total, r.toReview, r.passed])).toEqual([
      ['a', 3, 1, 0],
      ['b', 3, 0, 0],
    ]);
  });

  it('reads the focus panel: its parts, the group next, and what is owed now', () => {
    const focus = { course: 'a', topic: 't', sub: null };
    const plan = continuePlan(boardOf(catalog, [{ t: T, course: 'a', id: 'a1', ok: false }]), focus, null, 10)!;
    const v = focusView(plan.b, focus, plan.queue, [], NOW);
    expect(v.summary).toBe('3 questions · 1 to review · 2 unseen');
    expect(v.next).toBe('Ints · Foundation · 0/2');
    // the answer this morning met a1 for the first time, so it spent one of today's ten
    expect([v.due, v.newLeft, v.cert]).toEqual([1, 9, null]);
  });
});

describe('the knowledge home', () => {
  it('lists the module rows in the saved order', () => {
    const { catalog } = learnerCatalog(snapshot, none);
    const home = knowledgeHome(boardOf(catalog)(null)!, ['b', 'a'], [], NOW);
    expect(home.rows.map((row) => row.c.slug)).toEqual(['b', 'a']);
  });

  it("raises the day's limit before it opens the queue, and clears a focus in place", () => {
    expect(continueAct('raise')).toEqual({ raise: true, clearFocus: false, open: 'queue' });
    expect(continueAct('review')).toEqual({ raise: false, clearFocus: false, open: 'review' });
    expect(continueAct('clear-focus')).toEqual({ raise: false, clearFocus: true, open: null });
  });
});

describe('when Continue is offered', () => {
  it('waits for the counts, and offers an empty plan so the press can say why', () => {
    expect(continueOffered(null)).toBe(false);
    expect(continueOffered(undefined)).toBe(false);
    const counts = { reviews: 0, learning: 0, newLeft: 0, reviewAll: 0, delayedOutside: null, empty: true, blocked: false };
    expect(continueOffered(counts)).toBe(true);
  });
});

describe("Continue's label", () => {
  it('reads Start until the log holds an answer or a lesson mark', () => {
    expect(continueLabel(false)).toBe('Start');
    expect(continueLabel(true)).toBe('Continue');
  });
});
