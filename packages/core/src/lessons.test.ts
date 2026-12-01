import { describe, expect, it } from 'vitest';

import {
  Board,
  inGraphOrder,
  lessonGroups,
  lessonParts,
  lessonPage,
  lessonSections,
  lessonStopKicker,
  lessonRow,
  lessonsAround,
  lessonStopNote,
  loadSnapshot,
  readyLesson,
  withLessons,
} from './index';

const mk = (id: string, sub: string, level: number) => ({
  id,
  topic: 't',
  sub,
  level,
  kind: 'concept',
  prompt: id,
  format: 'choice' as const,
  choices: ['a', 'b', 'c'],
  answer: ['A'],
});
const lesson = (title: string, teaches: string[], needs: string[] = [], pretest = 0) => ({
  title,
  file: `lessons/${title}.md`,
  teaches,
  needs,
  pretest,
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
        topic: [{ slug: 't', optional: false, title: 'T', subs: ['a', 'b'], sub_titles: { a: 'Ints' } }],
      },
      questions: [mk('q1', 'a', 0), mk('q2', 'b', 0)],
      graph: {
        format: 2,
        needs: { b: ['a'] },
        lesson: { first: lesson('first', ['a@0']), second: lesson('second', ['b@0'], ['lesson:first']) },
      },
      lesson_bodies: { first: 'word '.repeat(450), second: 'text' },
    },
  ],
} as never);
const [c] = catalog.courses;
const T = '2026-11-10T08:00:00.000Z';

describe('the lessons', () => {
  it('splits a module into lessons to read and lessons still locked', () => {
    const groups = lessonGroups(Board.build(catalog, []), c);
    expect(groups.map((g) => [g.key, g.lessons.map((x) => x.title)])).toEqual([
      ['toRead', ['first']],
      ['locked', ['second']],
    ]);
  });

  it("reads a lesson's page: its title, its note and whether it is read", () => {
    const read = withLessons(catalog, [{ t: T, course: 'm', lesson: 'first', status: 'done' }] as never);
    expect(lessonPage(read, 'm', 'first')).toMatchObject({ title: 'first', read: true, note: 'M · ~3 min · read' });
    expect(lessonPage(read, 'm', 'nope')).toMatchObject({ x: null, title: 'Lesson', note: null });
  });

  it("names a lesson stop's reading time, to decide before opening it", () => {
    expect(lessonStopKicker(c, c.graph!.lesson('first')!)).toBe('New lesson · ~3 min');
  });

  it('reads each group as a section, the module heading its first', () => {
    const sections = lessonSections([{ c, b: Board.build(catalog, []) }]);
    expect(sections.map((x) => [x.id, x.label, x.module, x.inModule])).toEqual([
      ['m-toRead', sections[0].title, 'M', 2],
      ['m-locked', sections[1].title, null, 2],
    ]);
  });

  it("names a lesson's minutes, what it teaches and what it waits for", () => {
    const b = Board.build(catalog, []);
    expect(lessonRow(b, c, c.graph!.lesson('first')!)).toMatchObject({
      state: 'available',
      minutes: 3,
      teaches: 'Teaches Ints · Foundation',
      status: 'Ready to read',
    });
    // the lesson waits for the lesson it needs, and for the group its own group needs done
    expect(lessonRow(b, c, c.graph!.lesson('second')!)).toMatchObject({
      status: 'Locked',
      needs: 'Needs first, Ints · Foundation',
    });
  });

  it('reads a lesson read once its mark says so', () => {
    const marked = withLessons(catalog, [{ t: T, course: 'm', lesson: 'first', status: 'done' }]);
    const b = Board.build(marked, []);
    expect(lessonRow(b, c, c.graph!.lesson('first')!).status).toBe('Read');
  });

  it('offers the lessons that need this one, after its text', () => {
    expect(lessonsAround(c, 'first').next.map((x) => x.title)).toEqual(['second']);
  });

  it('names the first lesson ready to read, with its minutes', () => {
    expect(readyLesson(Board.build(catalog, []), [])?.line).toBe('Ready to read: first · ~3 min');
  });

  it('says why a queue stops on a lesson', () => {
    expect(lessonStopNote(false)).toMatch(/^You have tried a few questions/);
    expect(lessonStopNote(true)).toMatch(/^Read\./);
  });
});

describe("a lesson's parts", () => {
  it('cuts at each `##` heading and keeps the text before the first', () => {
    const md = 'Intro.\n\n## Why it matters\n\nBody.\n\n### A detail\n\nMore.\n\n## How';
    expect(lessonParts(md)).toEqual([
      { title: null, anchor: null, text: 'Intro.' },
      { title: 'Why it matters', anchor: 'why-it-matters', text: 'Body.\n\n### A detail\n\nMore.' },
      { title: 'How', anchor: 'how', text: '' },
    ]);
  });

  it('titles a part without the backticks around its code', () => {
    expect(lessonParts('## `range` is lazy\n\nBody.')).toEqual([
      { title: 'range is lazy', anchor: 'range-is-lazy', text: 'Body.' },
    ]);
  });

  it('leaves a heading inside a code fence in its part', () => {
    expect(lessonParts('```\n## not a heading\n```')).toEqual([
      { title: null, anchor: null, text: '```\n## not a heading\n```' },
    ]);
  });
});

describe('the graph order', () => {
  it('places a lesson after a lesson it needs, at the same depth and level', () => {
    /** the store lists lessons by slug, so the needs decide between two equal ones */
    const both = loadSnapshot({
      format: 6,
      courses: [
        {
          slug: 'm',
          definition: {
            title: 'M',
            pass_ratio: 1,
            kinds: ['concept'],
            topic: [{ slug: 't', optional: false, title: 'T', subs: ['a'] }],
          },
          questions: [mk('q1', 'a', 0)],
          graph: {
            format: 2,
            needs: {},
            lesson: { alpha: lesson('alpha', ['a@0'], ['lesson:beta']), beta: lesson('beta', ['a@0']) },
          },
        },
      ],
    } as never).courses[0];
    expect(inGraphOrder(both, both.graph!.lessons).map((x) => x.slug)).toEqual(['beta', 'alpha']);
  });
});

describe("a lesson's pretest", () => {
  const pretested = loadSnapshot({
    format: 6,
    courses: [
      {
        slug: 'm',
        definition: {
          title: 'M',
          pass_ratio: 1,
          kinds: ['concept'],
          topic: [{ slug: 't', optional: false, title: 'T', subs: ['a'] }],
        },
        questions: [mk('q1', 'a', 0), mk('q2', 'a', 0), mk('q3', 'a', 0)],
        graph: { format: 2, needs: {}, lesson: { first: lesson('first', ['a@0'], [], 2) } },
        lesson_bodies: { first: 'text' },
      },
    ],
  } as never);
  const [m] = pretested.courses;
  const first = m.graph!.lesson('first')!;

  it('is spent by a baseline test taken on its topic, so the lesson comes first', () => {
    const b = Board.build(pretested, [{ t: T, course: 'm', id: 'q1', ok: false, measure: 'baseline' }]);
    expect(b.lessonReady(m, first)).toBe(true);
  });

  it('is not spent by a skipped test, which answered nothing', () => {
    expect(Board.build(pretested, []).lessonReady(m, first)).toBe(false);
  });
});
