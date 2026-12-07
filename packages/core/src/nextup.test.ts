import { describe, expect, it } from 'vitest';

import { Board, isLessonItem, loadSnapshot, nextQueue } from './index';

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
const course = (extra: object = {}) =>
  loadSnapshot({
    format: 6,
    courses: [
      {
        slug: 'c',
        definition: {
          title: 'C',
          pass_ratio: 1,
          kinds: ['k'],
          topic: [{ slug: 't', optional: false, title: 'T', subs: ['s1', 's2'] }],
        },
        questions: [mk('a', 's1'), mk('b', 's2')],
        ...extra,
      },
    ],
  } as never);
const T = new Date(Date.UTC(2026, 10, 10, 12)).toISOString();

const lessonOn = (teaches: string[], pretest = 0) => ({
  graph: {
    format: 2,
    lesson: { names: { title: 'Names', file: 'lessons/names.md', teaches, needs: [], pretest } },
  },
  lesson_bodies: { names: '# Names' },
});

// Continue's first pick with no review waiting: a lesson, or a new question's group
function continueFirst(b: Board, now: number) {
  const item = nextQueue(b, 10).pick(b, now);
  if (!item) return null;
  return isLessonItem(item) ? { sub: item.lesson.teaches[0][0], lesson: item.lesson.slug } : { sub: item.sub, lesson: null };
}
const nextUpOf = (b: Board) => {
  const up = b.nextUp(b.courses[0]);
  return up && { sub: up.group.sub, lesson: up.lesson?.slug ?? null };
};

describe('next up', () => {
  it('passes over a group whose questions are all seen but not passed', () => {
    /** `a` missed: s1 is still on the frontier, and it has nothing new to introduce. */
    const b = Board.build(course(), [{ t: T, course: 'c', id: 'a', ok: false }]);
    const [c] = b.courses;
    expect(b.frontier(c)[0].sub).toBe('s1');
    expect(b.nextUp(c)).toMatchObject({ group: { sub: 's2' }, lesson: null });
  });

  it('names a group a lesson holds back, with the lesson, before a later group', () => {
    /** Passing over a held group pointed Next up at a later subtopic while Continue offered the lesson. */
    const b = Board.build(course(lessonOn(['s1@0'])), []);
    expect(nextUpOf(b)).toEqual({ sub: 's1', lesson: 'names' });
  });

  it('names the group alone while its lesson waits on the pretest', () => {
    /** A lesson holds nothing back until its pretest is spent, so a question comes first. */
    const b = Board.build(course(lessonOn(['s1@0'], 1)), []);
    expect(nextUpOf(b)).toEqual({ sub: 's1', lesson: null });
  });

  it.each([
    ['nothing answered', {}, []],
    ['a missed question waiting on its step', {}, [{ t: T, course: 'c', id: 'a', ok: false }]],
    ['a lesson holding the first group', lessonOn(['s1@0']), []],
    ['a lesson holding both groups', lessonOn(['s1@0', 's2@0']), []],
    ['a lesson waiting on its pretest', lessonOn(['s1@0'], 1), []],
  ])('is where Continue starts: %s', (_, extra, records) => {
    /** The module's Next up and Continue's first new material read one rule. */
    const b = Board.build(course(extra), records);
    // half a minute after the miss, `a` waits on its step, so no review comes first
    expect(continueFirst(b, Date.parse(T) + 30_000)).toEqual(nextUpOf(b));
  });

  it('is nothing once every open group is done', () => {
    /** With nothing new left, the module names no next step. */
    const b = Board.build(course(), [
      { t: T, course: 'c', id: 'a', ok: true },
      { t: T, course: 'c', id: 'b', ok: true },
    ]);
    expect(b.nextUp(b.courses[0])).toBeNull();
  });
});
