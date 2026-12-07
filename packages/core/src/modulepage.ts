import { subsByDepth, subTitle } from './courses';
import { foundationsProgress } from './foundations';
import { lessonMinutes } from './lessons';
import { subtopicView } from './pairing';
import type { Board } from './schedule';
import type { Lesson } from './graph';
import type { Course, Topic } from './types';
import {
  LESSON_READ, LESSONS_READ, lessonsRead, lessonsToRead, lessonToRead, QUESTIONS_ONLY,
} from './words/module';

// the module page's topic sections and subtopic rows: `web-app/pages/knowledge/module/`

/** One subtopic's row: line 1 its title and passed share, line 2 its lessons and what is due. */
export interface SubRow {
  sub: string;
  title: string;
  next: boolean; // where Continue starts the module's new questions
  passed: number;
  total: number;
  allPassed: boolean;
  lessons: string;
  due: number;
}

export interface TopicSection {
  slug: string;
  title: string;
  optional: boolean;
  passed: number;
  total: number;
  rows: SubRow[];
}

/** The lessons teaching a subtopic, in the order the subtopic page shows them. */
export function subLessons(b: Board, c: Course, sub: string): Lesson[] {
  return subtopicView(b, c, sub)?.lessons ?? [];
}

/** A subtopic's lessons in one phrase: read, to read with the minutes, or how many of them are read. */
export function lessonsLine(b: Board, c: Course, sub: string): string {
  const lessons = subLessons(b, c, sub);
  if (!lessons.length) return QUESTIONS_ONLY;
  const unread = lessons.filter((x) => !b.lessonDone(c, x));
  const minutes = unread.reduce((n, x) => n + lessonMinutes(c, x), 0);
  if (lessons.length === 1) return unread.length ? lessonToRead(minutes) : LESSON_READ;
  if (!unread.length) return LESSONS_READ;
  // a zero count reads as the lessons to read instead
  if (unread.length === lessons.length) return lessonsToRead(lessons.length, minutes);
  return lessonsRead(lessons.length - unread.length, lessons.length);
}

/** The topics as the page lists them: core first, then optional, each in the module's order. */
export function topicsInOrder(c: Course): Topic[] {
  return [...c.topics.filter((t) => !t.optional), ...c.topics.filter((t) => t.optional)];
}

export function topicSections(b: Board, c: Course, now: number): TopicSection[] {
  const next = b.nextUp(c)?.group.sub ?? null;
  return topicsInOrder(c).map((t) => {
    const progress = foundationsProgress(b, c, t.slug);
    return {
      slug: t.slug,
      title: t.title,
      optional: !!t.optional,
      passed: progress.passed,
      total: progress.total,
      rows: subsByDepth(c, t).map((sub): SubRow => {
        const p = foundationsProgress(b, c, t.slug, sub);
        const due = b.questions().filter((q) => q.course === c.slug && q.sub === sub && b.toReview(q, now)).length;
        return {
          sub,
          title: subTitle(c, sub),
          next: sub === next,
          passed: p.passed,
          total: p.total,
          allPassed: p.total > 0 && p.passed === p.total,
          lessons: lessonsLine(b, c, sub),
          due,
        };
      }),
    };
  });
}

/** The subtopic before and after `sub`, across topics, in the order the module page lists them. */
export function subNeighbours(c: Course, sub: string): { prev: string | null; next: string | null } {
  const subs = topicsInOrder(c).flatMap((t) => subsByDepth(c, t));
  const at = subs.indexOf(sub);
  if (at < 0) return { prev: null, next: null };
  return { prev: subs[at - 1] ?? null, next: subs[at + 1] ?? null };
}

/** A lesson on its subtopic's page. `heading` is false for a subtopic's one lesson named as the subtopic is. */
export interface PageLesson {
  slug: string;
  title: string;
  minutes: number;
  read: boolean;
  body: string;
  heading: boolean;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function pageLessons(b: Board, c: Course, sub: string): PageLesson[] {
  const lessons = subLessons(b, c, sub);
  return lessons.map((x) => ({
    slug: x.slug,
    title: x.title,
    minutes: lessonMinutes(c, x),
    read: b.lessonDone(c, x),
    body: c.lessonBodies[x.slug] ?? '',
    heading: !(lessons.length === 1 && sameName(x.title, subTitle(c, sub))),
  }));
}

/** The id a lesson's place on its subtopic's page carries, which a lesson link scrolls to. */
export const lessonAnchor = (slug: string) => `lesson-${slug}`;

/** Where a lesson link lands: the first listed subtopic the lesson teaches, at the lesson or its section. */
export function lessonLanding(c: Course, slug: string, part = ''): { sub: string; hash: string } | null {
  const listed = new Set(c.topics.flatMap((t) => t.subs));
  const sub = c.graph?.lesson(slug)?.teaches.map(([s]) => s).find((s) => listed.has(s));
  return sub ? { sub, hash: part || lessonAnchor(slug) } : null;
}
