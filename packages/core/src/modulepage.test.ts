import { describe, expect, it } from 'vitest';

import {
  Board, learnerCatalog, lessonLanding, loadSnapshot, pageLessons, subNeighbours, topicSections,
} from './index';
import type { AttemptRecord, LessonRecord } from './types';

const mk = (id: string, topic: string, sub: string) => ({
  id, topic, sub, level: 0, kind: 'k', prompt: id, format: 'choice' as const, choices: ['a', 'b'], answer: ['A'],
});
const lesson = (title: string, minutes: number, teaches: string[]) => ({
  title, file: `lessons/${title}.md`, minutes, teaches, needs: [], pretest: 0,
});
const raw = loadSnapshot({
  format: 6,
  courses: [{
    slug: 'c',
    definition: {
      title: 'Python',
      pass_ratio: 1,
      kinds: ['k'],
      topic: [
        { slug: 'x', optional: true, title: 'Extra', subs: ['opt'], sub_titles: { opt: 'Optional one' } },
        { slug: 't', optional: false, title: 'Basics', subs: ['one', 'two', 'none'], sub_titles: { one: 'One', two: 'Two', none: 'None' } },
        { slug: 'u', optional: false, title: 'More', subs: ['more'], sub_titles: { more: 'More one' } },
      ],
    },
    questions: [mk('a', 't', 'one'), mk('b', 't', 'two'), mk('c', 't', 'none'), mk('d', 'u', 'more'), mk('e', 'x', 'opt')],
    graph: {
      format: 2,
      lesson: {
        l1: lesson('One', 3, ['one@0']),
        l2: lesson('l2', 2, ['two@0']),
        l3: lesson('l3', 4, ['two@0']),
      },
    },
    lesson_bodies: { l1: 'body', l2: 'body', l3: 'body' },
  }],
} as never);

const NOW = Date.UTC(2026, 10, 10, 12);
const iso = (ms: number) => new Date(ms).toISOString();
const read = (slug: string): LessonRecord => ({ t: iso(NOW - 60_000), course: 'c', lesson: slug, status: 'done' });
const rows = (lessons: LessonRecord[] = [], attempts: AttemptRecord[] = []) => {
  const cat = learnerCatalog(raw, { statuses: [], lessons, certs: [] });
  const b = Board.build(cat, attempts);
  return topicSections(b, b.courses[0], NOW).flatMap((t) => t.rows);
};
const row = (sub: string, lessons?: LessonRecord[], attempts?: AttemptRecord[]) =>
  rows(lessons, attempts).find((r) => r.sub === sub)!;

describe("the module page's subtopic rows", () => {
  it('says what a subtopic with one lesson asks: its minutes, then read', () => {
    /** Line 2 reads "Lesson to read · 3 min" until the lesson is marked, then "Lesson read". */
    expect(row('one').lessons).toBe('Lesson to read · 3 min');
    expect(row('one', [read('l1')]).lessons).toBe('Lesson read');
  });

  it('counts the read lessons of a subtopic with two, never as zero', () => {
    /** No zero count outside the progress panels, so none read reads as lessons to read. */
    expect(row('two').lessons).toBe('2 lessons to read · 6 min');
    expect(row('two', [read('l2')]).lessons).toBe('1 of 2 lessons read');
    expect(row('two', [read('l2'), read('l3')]).lessons).toBe('Lessons read');
  });

  it('reads Questions only where no lesson teaches the subtopic', () => {
    /** A subtopic without a lesson still says what it holds. */
    expect(row('none').lessons).toBe('Questions only');
  });

  it('marks the subtopic Continue starts in, and a subtopic whose questions all passed', () => {
    /** The next tag follows `Board.nextUp`; the passed check needs every question passed. */
    expect(rows().filter((r) => r.next).map((r) => r.sub)).toEqual(['one']);
    const passed: AttemptRecord = { t: iso(NOW - 3 * 86_400_000), course: 'c', id: 'a', ok: true };
    expect(row('one', [], [passed])).toMatchObject({ passed: 1, total: 1, allPassed: true });
    expect(row('two')).toMatchObject({ passed: 0, allPassed: false, due: 0 });
  });

  it('counts a missed question as due on its subtopic', () => {
    /** A weak question is due for review, and its row says so. */
    const missed: AttemptRecord = { t: iso(NOW - 3_600_000), course: 'c', id: 'b', ok: false };
    expect(row('two', [], [missed]).due).toBe(1);
  });
});

describe('a subtopic page’s neighbours', () => {
  it('steps across topics in the page order, core topics before optional ones', () => {
    /** Previous and Next cross a topic's end, and the optional topic comes last. */
    const c = Board.build(raw, []).courses[0];
    expect(subNeighbours(c, 'none')).toEqual({ prev: 'two', next: 'more' });
    expect(subNeighbours(c, 'more')).toEqual({ prev: 'none', next: 'opt' });
    expect(subNeighbours(c, 'one')).toEqual({ prev: null, next: 'two' });
    expect(subNeighbours(c, 'opt')).toEqual({ prev: 'more', next: null });
  });
});

describe("a subtopic page's lessons", () => {
  const page = (sub: string, lessons: LessonRecord[] = []) => {
    const cat = learnerCatalog(raw, { statuses: [], lessons, certs: [] });
    const b = Board.build(cat, []);
    return pageLessons(b, b.courses[0], sub);
  };

  it('drops the heading of a lone lesson named as its subtopic is', () => {
    /** The page title already names the lesson, so only its reading time shows. */
    expect(page('one')).toMatchObject([{ slug: 'l1', heading: false, minutes: 3, read: false }]);
    expect(page('two').map((x) => [x.slug, x.heading])).toEqual([['l2', true], ['l3', true]]);
    expect(page('none')).toEqual([]);
  });

  it('reads a lesson as read once it is marked', () => {
    /** The page's Read mark follows the learner's lesson record. */
    expect(page('two', [read('l3')]).map((x) => x.read)).toEqual([false, true]);
  });

  it('lands an old lesson link on its subtopic, at the lesson or the section it names', () => {
    /** The lesson page is gone: `/lessons/<slug>` redirects here. */
    const c = Board.build(raw, []).courses[0];
    expect(lessonLanding(c, 'l3')).toEqual({ sub: 'two', hash: 'lesson-l3' });
    expect(lessonLanding(c, 'l3', 'a-part')).toEqual({ sub: 'two', hash: 'a-part' });
    expect(lessonLanding(c, 'gone')).toBeNull();
  });
});
