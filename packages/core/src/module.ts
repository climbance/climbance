import { subsByDepth, subTitle } from './courses';
import { foundationsProgress } from './foundations';
import type { Board } from './schedule';
import type { Course } from './types';

export function foundationsTopics(b: Board, c: Course) {
  return c.topics.map((t) => ({
    ...t,
    progress: foundationsProgress(b, c, t.slug),
    rows: subsByDepth(c, t).map((sub) => ({
      sub,
      title: subTitle(c, sub),
      progress: foundationsProgress(b, c, t.slug, sub),
    })),
  }));
}

/** The module's questions due for review now. */
export function dueCount(b: Board, now: number): number {
  return b.coreQuestions().filter((q) => b.toReview(q, now)).length;
}
