import { describe, expect, it } from 'vitest';

import { Board, foundationsCatalog, loadSnapshot, reviewWhen, studyHero, studyNext, type StudyNext } from './index';
import type { AttemptRecord, SessionRecord } from './types';

const mk = (id: string, sub: string) => ({
  id,
  topic: 't',
  sub,
  level: 0,
  kind: 'k',
  prompt: id,
  format: 'choice' as const,
  choices: ['a', 'b', 'c'],
  answer: ['A'],
});
const lesson = {
  graph: {
    format: 2,
    lesson: { names: { title: 'Names', file: 'lessons/names.md', teaches: ['s1@0'], needs: [], pretest: 0 } },
  },
  lesson_bodies: { names: 'word '.repeat(600) },
};
const catalog = (extra: object = {}) =>
  loadSnapshot({
    format: 6,
    courses: [
      {
        slug: 'c',
        definition: {
          title: 'Python',
          pass_ratio: 1,
          kinds: ['k'],
          topic: [{ slug: 't', optional: false, title: 'Basics', subs: ['s1', 's2'], sub_titles: { s1: 'Lists', s2: 'Strings' } }],
        },
        questions: [mk('a', 's1'), mk('b', 's1'), mk('c', 's2')],
        ...extra,
      },
    ],
  } as never);

const NOW = Date.UTC(2026, 10, 10, 12);
const iso = (ms: number) => new Date(ms).toISOString();
const DAY = 86_400_000;
// the placement and the baseline test already skipped, so a new question comes first
const SKIPPED: SessionRecord[] = [
  { t: iso(NOW - 2 * DAY), mode: 'placement', score: 0, n: 0, course: 'c', topic: 't' },
  { t: iso(NOW - 2 * DAY), mode: 'baseline', score: 0, n: 0, course: 'c', topic: 't', level: 0 },
];

interface PickOf {
  extra?: object;
  attempts?: AttemptRecord[];
  sessions?: SessionRecord[];
  limit?: number;
  now?: number;
  released?: boolean;
}

function pick(o: PickOf) {
  const cat = o.released ? foundationsCatalog(catalog(o.extra)) : catalog(o.extra);
  const attempts = o.attempts ?? [];
  return studyNext({
    board: () => Board.build(cat, attempts),
    limit: o.limit ?? 10,
    src: { catalog: cat, attempts, sessions: o.sessions ?? SKIPPED },
    now: o.now ?? NOW,
  })!;
}
const hero = (p: StudyNext, acted = true) => studyHero(p, { acted, perDay: 10, now: NOW });
const answer = (id: string, at: number, ok = true): AttemptRecord => ({ t: iso(at), course: 'c', id, ok });

describe("the overview's hero", () => {
  it('offers the placement before a fresh module’s first new question', () => {
    /** The queue checks what a new learner knows before teaching, so the hero says so. */
    const p = pick({ sessions: [] });
    expect(p.kind).toBe('placement');
    expect(hero(p, false)).toMatchObject({
      label: 'Start here',
      title: 'Python: Basics',
      press: 'Start studying',
    });
  });

  it('offers no placement in the release, so a new learner starts with the baseline test', () => {
    /** The release decides placement in `placementNext` alone, and Continue follows it. */
    const p = pick({ sessions: [], released: true });
    expect(p).toMatchObject({ kind: 'baseline', questions: 3 });
    expect(hero(p, false)).toMatchObject({ label: 'Start here', title: 'Python: Basics', press: 'Start studying' });
  });

  it('offers the baseline test once the placement is skipped', () => {
    /** The topic's baseline test comes before its first new question. */
    const p = pick({ sessions: SKIPPED.slice(0, 1) });
    expect(p).toMatchObject({ kind: 'baseline', questions: 3 });
    expect(hero(p, false).note).toBe(
      'Starts with a 3-question test of what you already know, with the answers shown at the end. ' +
        'Then up to 3 new questions.',
    );
  });

  it('offers the delayed test four weeks after the baseline test', () => {
    /** The delayed test opens Continue before anything else, so the hero names it. */
    const t = NOW - 30 * DAY;
    const taken: SessionRecord = { t: iso(t), mode: 'baseline', score: 2, n: 3, course: 'c', topic: 't', level: 0 };
    const asked = ['a', 'b', 'c'].map((id): AttemptRecord => ({ ...answer(id, t), measure: 'baseline' }));
    const p = pick({ attempts: asked, sessions: [SKIPPED[0], taken] });
    expect(p).toMatchObject({ kind: 'delayed', questions: 3 });
    expect(hero(p)).toMatchObject({
      title: 'Delayed test: Basics',
      note: `The 3 questions of your baseline test on 11 Oct, asked again to show what you gained.`,
      press: 'Take the test',
    });
  });

  it('starts a new learner with the module, the topic and the daily limit', () => {
    /** Nothing answered anywhere: the hero names where the first questions come from. */
    expect(hero(pick({}), false)).toEqual({
      label: 'Start here',
      title: 'Python: Basics',
      note: 'Up to 10 new questions a day, starting with Lists.',
      press: 'Start studying',
      act: 'queue',
    });
  });

  it('names the subtopic and the new questions left once something is answered', () => {
    /** The count is capped by the unseen questions there are to get. */
    // passed through its steps an hour ago, so nothing is due yet
    const at = NOW - 60 * 60_000;
    const p = pick({ attempts: [0, 60_000, 11 * 60_000].map((d) => answer('c', at + d)) });
    expect(hero(p)).toMatchObject({ title: 'Lists', note: '2 new questions left today, in Python.', press: 'Continue studying' });
  });

  it('never promises more new questions than there are', () => {
    /** Ten a day, but three unseen: the hero says three. */
    expect(pick({})).toMatchObject({ kind: 'new', newLeft: 3 });
  });

  it('reads a lesson first, with its minutes', () => {
    /** A lesson with no pretest holds its group back, so Continue opens on it. */
    const p = pick({ extra: lesson });
    expect(hero(p)).toMatchObject({ title: 'Lists', note: 'Starts with a 3-minute lesson, then 3 new questions.' });
  });

  it('counts the reviews first, then names where new questions start', () => {
    /** Reviews always come before new material in Continue. */
    const p = pick({ attempts: [answer('a', NOW - 30 * DAY)] });
    expect(hero(p)).toEqual({
      label: 'Study next',
      title: 'Review 1 question',
      note: 'Questions you answered before that are due again. Then up to 2 new questions, starting with Lists in Python.',
      press: 'Start the review',
      act: 'queue',
    });
  });

  it('counts a step due within minutes when nothing else is ready', () => {
    /** Continue serves such a step early, so the hero offers it rather than saying done. */
    const p = pick({ attempts: [answer('a', NOW - 2 * 60_000, false)], limit: 0 });
    expect(hero(p)).toMatchObject({ title: 'Review 1 question', press: 'Start the review' });
  });

  it('is done for today once the day’s new questions are spent', () => {
    /** Nothing is ready, so the hero names the next review and offers a raise. */
    const at = NOW - 60 * 60_000;
    const p = pick({ attempts: [0, 60_000, 11 * 60_000].map((d) => answer('a', at + d)), limit: 1 });
    expect(p).toMatchObject({ kind: 'done', newToday: 1, reviewsToday: 0, raise: true });
    expect(hero(p)).toMatchObject({
      label: 'Done for today',
      note: "Today's 1 new question is done.",
      press: 'Add 5 new questions',
      act: 'raise',
    });
    expect(hero(p).title).toMatch(/^Next review (tomorrow|in \d+ (hours?|days))$/);
  });

  it('offers no raise when no unseen question is left', () => {
    /** A raise would make nothing ready. */
    const at = NOW - 60 * 60_000;
    const steps = [0, 60_000, 11 * 60_000];
    const p = pick({ attempts: ['a', 'b', 'c'].flatMap((id) => steps.map((d) => answer(id, at + d))), limit: 3 });
    expect(p).toMatchObject({ kind: 'done', raise: false });
    expect(hero(p).press).toBeNull();
  });
});

describe('the next review', () => {
  it('reads minutes or hours today, and days after', () => {
    /** A step returns within minutes, so a day alone would read "today" for a review in ten minutes. */
    expect(reviewWhen(NOW + 60_000, NOW)).toBe('in 1 minute');
    expect(reviewWhen(NOW + 10 * 60_000, NOW)).toBe('in 10 minutes');
    expect(reviewWhen(NOW + 3 * 3_600_000, NOW)).toBe('in 3 hours');
    expect(reviewWhen(NOW + DAY, NOW)).toBe('tomorrow');
    expect(reviewWhen(NOW + 3 * DAY, NOW)).toBe('in 3 days');
  });
});
