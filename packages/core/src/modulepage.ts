import { subsByDepth, subTitle } from './courses';
import { foundationsProgress } from './foundations';
import { lessonMinutes } from './lessons';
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

/** The lessons teaching a subtopic, in the module's lesson order. */
export function subLessons(b: Board, c: Course, sub: string): Lesson[] {
  return b.lessons(c).filter((x) => x.teaches.some(([s]) => s === sub));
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
