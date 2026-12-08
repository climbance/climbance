import { describe, expect, it } from 'vitest';

import {
  answerResult,
  baselineStop,
  Board,
  examOutcome,
  canSubmit,
  ExamRun,
  flipped,
  foundationsCatalog,
  gradeResult,
  loadSnapshot,
  NEW_STEP,
  nextQueue,
  QueueRun,
  reviewQueue,
  skippedResult,
  togglePick,
  type AttemptRecord,
  type Question,
  type Result,
  type SessionRecord,
} from './index';

const mk = (id: string, format = 'choice') => ({
  id,
  topic: 't',
  sub: 's',
  level: 0,
  kind: 'k',
  prompt: id,
  format,
  choices: ['a', 'b', 'c'],
  answer: ['A'],
  accept: ['yes'],
  key: ['one', 'two'],
});
const catalog = loadSnapshot({
  format: 6,
  courses: [
    {
      slug: 'c',
      definition: { title: 'C', pass_ratio: 1, kinds: ['k'], topic: [{ slug: 't', optional: false, title: 'T', subs: ['s'] }] },
      questions: [mk('a'), mk('b'), mk('s', 'short'), mk('o', 'card')],
    },
  ],
} as never);
const q = (id: string): Question => catalog.questions.find((x) => x.id === id)!;
const reply = (o: Partial<{ text: string; picked: number[]; guessing: boolean }>) => ({
  text: '',
  picked: [],
  guessing: false,
  ...o,
});
const result = (x: Question, correct: boolean): Result => ({
  q: x,
  correct,
  guess: false,
  order: [0, 1, 2],
  picked: [],
  reply: '',
});

describe('one answer', () => {
  it('reads a short reply ending in ? as a guess, and matches the rest', () => {
    const r = answerResult(q('s'), [], reply({ text: 'yes?' }));
    expect(r).toMatchObject({ correct: true, guess: true, reply: 'yes' });
  });

  it('grades a choice by the displayed positions picked', () => {
    // displayed first is choice index 2, which is not the answer
    expect(answerResult(q('a'), [2, 0, 1], reply({ picked: [1] })).correct).toBe(true);
    expect(answerResult(q('a'), [2, 0, 1], reply({ picked: [0] })).correct).toBe(false);
  });

  it('grades an open question correct only on every point and nothing wrong', () => {
    expect(gradeResult(q('o'), [], new Set([0, 1]), new Set(), false)).toMatchObject({ correct: true, grade: 'k' });
    expect(gradeResult(q('o'), [], new Set([0, 1]), new Set(), true)).toMatchObject({ correct: false, grade: 'p' });
  });

  it('replaces the pick on a single answer, and toggles it on several', () => {
    expect(togglePick([0], 2, false)).toEqual([2]);
    expect(togglePick([0, 2], 2, true)).toEqual([0]);
    expect(togglePick([0], 2, true)).toEqual([0, 2]);
  });

  it('submits a short reply once it holds text, and a choice once something is picked', () => {
    expect(canSubmit(q('s'), reply({ text: '  ' }))).toBe(false);
    expect(canSubmit(q('s'), reply({ text: 'x' }))).toBe(true);
    expect(canSubmit(q('a'), reply({}))).toBe(false);
    expect(canSubmit(q('a'), reply({ picked: [1] }))).toBe(true);
  });

  it('flips one tick without touching the set it was given', () => {
    const s = new Set([1]);
    expect([...flipped(s, 0)].sort()).toEqual([0, 1]);
    expect([...flipped(s, 1)]).toEqual([]);
    expect([...s]).toEqual([1]);
  });
});

describe('a queue run', () => {
  // the topic's baseline test already taken, so these runs serve questions
  const tested = [
    { t: '2026-11-01T12:00:00+00:00', mode: 'baseline', score: 0, n: 0, course: 'c', topic: 't', level: 0 },
  ];
  const held = (attempts: AttemptRecord[] = []) => ({ catalog, attempts, sessions: tested });
  const run = (limit: number) => new QueueRun(nextQueue(Board.build(catalog, []), limit), 'next', null, held());

  it('picks a question at the start, fresh where it was never answered', () => {
    const r = run(1);
    expect(r.done).toBe(false);
    expect(r.current && 'q' in r.current && r.current.fresh).toBe(true);
  });

  it('is done at the start where nothing is ready', () => {
    expect(run(0).done).toBe(true);
  });

  it('returns the attempt to store, and counts a new question introduced', () => {
    const r = run(1);
    const current = r.current as { q: Question };
    const rec = r.answer(result(current.q, true));
    expect(rec).toMatchObject({ course: 'c', id: current.q.id, ok: true });
    expect(r.introduced).toBe(1);
    expect(r.score).toBe(1);
  });

  it('reads its own answers before the copy holds them, and skips them once it does', () => {
    const r = run(1);
    const rec = r.answer(result((r.current as { q: Question }).q, true));
    expect(r.board(held())!.attempts((r.current as { q: Question }).q)).toHaveLength(1);
    expect(r.board(held([{ ...rec }]))!.attempts((r.current as { q: Question }).q)).toHaveLength(1);
  });

  it('ends when nothing is left, storing one stint', () => {
    // a miss days ago leaves `a` weak, and the review queue serves weak and due alone
    const old = [{ t: '2026-11-01T12:00:00+00:00', course: 'c', id: 'a', ok: false }];
    const r = new QueueRun(reviewQueue(Board.build(catalog, old), ['weak', 'due']), 'review', null, held(old));
    expect(r.current && 'q' in r.current && r.current.q.id).toBe('a');
    r.answer(result(q('a'), true));
    r.next(held(old));
    expect(r.done).toBe(true);
    expect(r.end()).toMatchObject({ mode: 'review', score: 1, n: 1 });
    expect(r.end()).toBeNull();
  });

  it('stores no stint where nothing was answered', () => {
    const r = run(1);
    r.stop();
    expect(r.done).toBe(true);
    expect(r.end()).toBeNull();
  });

  it('reopens a queue the limit ended on a raise, and returns the raise to store', () => {
    const r = run(0);
    expect(r.done).toBe(true);
    expect(r.reading(held(), Date.now()).raise).toBe(true);
    const shown = r.shown;
    expect(r.raise(held())).toMatchObject({ n: NEW_STEP });
    expect(r.done).toBe(false);
    expect(r.current && 'q' in r.current).toBe(true);
    expect(r.shown).toBeGreaterThan(shown);
    r.answer(result((r.current as { q: Question }).q, true));
    r.stop();
    expect(r.end()).toMatchObject({ n: 1 });
  });

  it('does not reopen a queue the user stopped', () => {
    const r = run(1);
    r.stop();
    r.raise(held());
    expect(r.done).toBe(true);
  });
});

describe('a baseline test in a queue run', () => {
  const fresh = (sessions: SessionRecord[] = []) => ({ catalog, attempts: [] as AttemptRecord[], sessions });
  const run = () => new QueueRun(nextQueue(Board.build(catalog, []), 10), 'next', null, fresh());

  it('comes before the first new question of a topic nobody answered in', () => {
    const r = run();
    expect(r.current && 'baseline' in r.current && r.current.baseline).toMatchObject({ topic: 't', level: 0 });
  });

  it('samples two choice or short questions per subtopic, open ones left out', () => {
    const plan = run().baselinePlan!;
    expect(plan.questions).toHaveLength(2);
    expect(plan.questions.every((x) => x.format !== 'card')).toBe(true);
    expect(plan.test).toMatchObject({ measure: 'baseline', topic: 't' });
  });

  it('names the module beside the topic, on its stop and its summary', () => {
    const r = run();
    const item = r.current && 'baseline' in r.current ? r.current.baseline : null;
    expect(baselineStop(item!, 2).title).toBe('C · T');
    const plan = r.baselinePlan!;
    const results = plan.questions.map((q) => ({ q, correct: true }) as Result);
    expect(examOutcome(plan, results, '', catalog.courses).byTopic.map((t) => t.title)).toEqual(['C · T']);
  });

  it('is skipped once, as a stint naming the topic, and the question follows', () => {
    const r = run();
    const skip = r.skipBaseline()!;
    expect(skip).toMatchObject({ mode: 'baseline', n: 0, course: 'c', topic: 't', level: 0 });
    r.next(fresh([skip]));
    expect(r.current && 'q' in r.current).toBe(true);
  });

  it('serves a question the test asked after the rest of its group', () => {
    // a day before now, so the delayed test never falls due
    const t = new Date(Date.now() - 86_400_000).toISOString();
    const stint = { t, mode: 'baseline', score: 1, n: 2, course: 'c', topic: 't', level: 0 } as SessionRecord;
    const measured = ['a', 'b'].map((id) => ({ t, course: 'c', id, ok: id === 'a', measure: 'baseline' as const }));
    const src = { catalog, attempts: measured, sessions: [stint] };
    const r = new QueueRun(nextQueue(Board.build(catalog, measured), 10), 'next', null, src);
    const served: string[] = [];
    for (; r.current && 'q' in r.current && served.length < 4; r.next(src)) {
      served.push(r.current.q.id);
      r.answer(result(r.current.q, true));
    }
    expect(served.slice(0, 2).sort()).toEqual(['o', 's']);
    expect(served.slice(2).sort()).toEqual(['a', 'b']);
  });

  it('is not offered on a topic already answered in', () => {
    const old = [{ t: '2026-11-01T12:00:00+00:00', course: 'c', id: 'a', ok: true }];
    const r = new QueueRun(nextQueue(Board.build(catalog, old), 10), 'next', null, { catalog, attempts: old });
    expect(r.current && 'q' in r.current).toBe(true);
  });
});

describe('a baseline test run', () => {
  it('stores answers carrying the measure, and a stint naming the topic', () => {
    const plan = {
      mode: 'baseline',
      questions: [q('a'), q('b')],
      test: { measure: 'baseline' as const, course: 'c', topic: 't', level: 0 },
    };
    const r = new ExamRun(plan, catalog.courses);
    r.answer(result(q('a'), false));
    const out = r.answer(result(q('b'), true))!;
    expect(out.attempts.every((a) => a.measure === 'baseline')).toBe(true);
    expect(out.session).toMatchObject({ mode: 'baseline', score: 1, n: 2, course: 'c', topic: 't', level: 0 });
  });

  it('leaves the schedule as it was: the topic stays unseen', () => {
    const answered = [
      { t: '2026-11-01T12:00:00+00:00', course: 'c', id: 'a', ok: false, measure: 'baseline' as const },
    ];
    const b = Board.build(catalog, answered);
    expect(b.attempts(q('a'))).toHaveLength(0);
  });
});

describe('a test run', () => {
  const plan = { mode: 'exam-L0', questions: [q('a'), q('b'), q('s')] };

  it('moves through every question, then stores its records together', () => {
    const r = new ExamRun(plan, catalog.courses);
    expect(r.answer(result(q('a'), true))).toBeNull();
    expect(r.answer(result(q('b'), false))).toBeNull();
    expect(r.last).toBe(true);
    const out = r.answer(result(q('s'), true));
    expect(r.phase).toBe('done');
    expect(out?.attempts).toHaveLength(3);
    expect(out?.session).toMatchObject({ mode: 'exam-L0', score: 2, n: 3 });
    expect(r.end()).toBeNull();
  });

  it('stores a skip as a wrong answer, and counts it skipped', () => {
    const r = new ExamRun(plan, catalog.courses);
    r.answer(skippedResult(q('a'), [0, 1]));
    r.answer(result(q('b'), true));
    const out = r.answer(result(q('s'), false));
    expect(out?.attempts.map((a) => a.ok)).toEqual([false, true, false]);
    expect(r.outcome).toMatchObject({ score: 1, n: 3, wrong: 1, skipped: 1, unanswered: 0 });
  });

  it('ended early, counts the unanswered apart from the skips and stores nothing for them', () => {
    const r = new ExamRun(plan, catalog.courses);
    r.answer(result(q('a'), true));
    expect(r.unanswered).toBe(2);
    const out = r.stop();
    expect(out?.attempts.map((a) => a.id)).toEqual(['a']);
    expect(out?.session).toMatchObject({ score: 1, n: 1 });
    expect(r.outcome).toMatchObject({ score: 1, n: 3, wrong: 0, skipped: 0, unanswered: 2 });
    expect(r.outcome.missed.map((m) => m.q.id)).toEqual(['b', 's']);
  });

  it('stores nothing when ended with nothing answered, and still reads its results', () => {
    const r = new ExamRun(plan, catalog.courses);
    expect(r.stop()).toBeNull();
    expect(r.phase).toBe('done');
    expect(r.outcome).toMatchObject({ score: 0, n: 3, skipped: 0, unanswered: 3 });
  });

  it('steps through the missed questions both ways, then returns to the results', () => {
    const r = new ExamRun(plan, catalog.courses);
    r.answer(result(q('a'), false));
    r.answer(result(q('b'), true));
    r.answer(result(q('s'), false));
    r.review();
    expect(r.phase).toBe('review');
    expect(r.reviewed?.q.id).toBe('a');
    r.nextMissed();
    expect(r.reviewed?.q.id).toBe('s');
    r.previousMissed();
    expect(r.reviewed?.q.id).toBe('a');
    r.nextMissed();
    r.nextMissed();
    expect(r.phase).toBe('done');
  });
});

describe('the baseline tests of two modules', () => {
  const course = (slug: string) => ({
    slug,
    definition: { title: slug, pass_ratio: 1, kinds: ['k'], topic: [{ slug: 't', optional: false, title: 'T', subs: ['s'] }] },
    questions: [mk('a'), mk('b')],
  });
  const two = loadSnapshot({ format: 6, courses: [course('c'), course('d')] } as never);
  const src = (sessions: SessionRecord[], attempts: AttemptRecord[] = []) => ({
    catalog: two,
    attempts,
    sessions,
  });

  it('offers one test per run, holding the other topic for the next run', () => {
    const r = new QueueRun(nextQueue(Board.build(two, []), 10), 'next', null, src([]));
    const first = r.current && 'baseline' in r.current ? r.current.baseline : null;
    const skip = r.skipBaseline()!;
    const served: string[] = [];
    for (r.next(src([skip])); r.current && !r.done; r.next(src([skip]))) {
      expect('baseline' in r.current).toBe(false);
      if ('q' in r.current) served.push(r.current.q.course);
      if ('q' in r.current) r.answer({ q: r.current.q, correct: true } as Result);
    }
    expect(new Set(served)).toEqual(new Set([first!.course.slug]));
    const later = new QueueRun(nextQueue(Board.build(two, []), 10), 'next', null, src([skip]));
    expect(later.current && 'baseline' in later.current && later.current.baseline.course.slug).not.toBe(
      first!.course.slug,
    );
  });
});
